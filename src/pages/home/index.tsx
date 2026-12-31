import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAccountSelection,
  getCurrentProvider
} from '$dns/account';
import { AggregateProvider } from '$dns/aggregate';
import { getProviderDescriptor } from '$dns/registry';
import type { DNSZone } from '$dns/types';
import { Button, AlertIcon } from '$components/ui';
import {
  EmptyState,
  ErrorState,
  ZoneCardSkeleton
} from '$components/state';
import Status from '$components/status';
import InfoLine from './info-line';
import styles from './index.module.scss';

interface ZoneCard {
  key: string;
  zoneId: string;
  zone: DNSZone;
  providerName: string;
  accountLabel: string;
}

type LoadPhase = 'loading' | 'ready' | 'error';

const ZoneFavicon: React.FC<{ domain: string }> = ({ domain }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <img
        className={styles.homeDomainLogo}
        width={36}
        height={36}
        style={{ background: '#0f172a', borderColor: '#0f172a', padding: 2 }}
        src={`${import.meta.env.BASE_URL}favicon-32x32.png`}
        alt='favicon'
      />
    );
  }
  return (
    <img
      className={styles.homeDomainLogo}
      width={36}
      height={36}
      src={`https://${domain}/favicon.ico`}
      alt=''
      onError={() => setFailed(true)}
      onLoad={(event) => {
        if (event.currentTarget.naturalWidth === 0) setFailed(true);
      }}
    />
  );
};

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [zoneList, setZoneList] = useState<ZoneCard[]>([]);
  const [showAccountLine, setShowAccountLine] = useState(false);
  const [phase, setPhase] = useState<LoadPhase>('loading');
  const [errorText, setErrorText] = useState('');
  const [needLogin, setNeedLogin] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let living = true;

    (async () => {
      const selection = await getAccountSelection();
      const provider = await getCurrentProvider();
      if (!living) return;
      if (!selection || !provider) {
        setNeedLogin(true);
        setErrorText('还没有添加账户，添加凭证后即可查看名下域名');
        setPhase('error');
        return;
      }

      let cards: ZoneCard[] = [];
      let nextWarnings: string[] = [];

      if (provider instanceof AggregateProvider) {
        const listing = await provider.listZoneListing();
        if (!living) return;
        cards = listing.entries.map((entry) => ({
          key: entry.aggregateZoneId,
          zoneId: entry.aggregateZoneId,
          zone: entry.zone,
          providerName: entry.providerName,
          accountLabel: entry.accountLabel
        }));
        nextWarnings = listing.failures.map(
          (failure) =>
            `${failure.accountLabel}（${failure.error.message}）`
        );
        if (cards.length === 0 && listing.failures.length > 0) {
          setErrorText(`加载失败: ${listing.failures[0].error.message}`);
          setPhase('error');
          return;
        }
      } else {
        const res = await provider.listZones();
        if (!living) return;
        if (!res.ok) {
          setErrorText(`加载失败: ${res.error.message}`);
          setPhase('error');
          return;
        }
        const account = selection.account;
        const providerName =
          (account && getProviderDescriptor(account.providerId)?.name) ??
          provider.name;
        cards = res.data.map((zone) => ({
          key: zone.id,
          zoneId: zone.id,
          zone,
          providerName,
          accountLabel: account?.label ?? ''
        }));
      }

      if (!living) return;
      setShowAccountLine(selection.accounts.length > 1);
      setZoneList(cards);
      setWarnings(nextWarnings);
      setPhase('ready');
    })();
    return () => {
      living = false;
    };
  }, [reloadKey]);

  const reload = () => {
    setPhase('loading');
    setNeedLogin(false);
    setWarnings([]);
    setReloadKey((key) => key + 1);
  };

  return (
    <div className={styles.homeContainer}>
      {phase === 'loading' && (
        <div className={styles.homeGrid} aria-busy='true' aria-label='正在加载域名'>
          {Array.from({ length: 6 }, (_, index) => (
            <ZoneCardSkeleton key={index} />
          ))}
        </div>
      )}

      {phase === 'error' && (
        <ErrorState
          title={needLogin ? '尚未登录' : '域名加载失败'}
          message={errorText}
          action={
            <>
              <Button variant='primary' onClick={() => navigate('/setting')}>
                {needLogin ? '添加账户' : '添加 / 切换账户'}
              </Button>
              {!needLogin && <Button onClick={reload}>重新加载</Button>}
            </>
          }
        />
      )}

      {phase === 'ready' && (
        <>
          {warnings.length > 0 && (
            <div className={styles.homeWarning} role='status'>
              <AlertIcon />
              <span>部分账户加载失败：{warnings.join('；')}</span>
            </div>
          )}
          {zoneList.length === 0 ? (
            <EmptyState
              variant='domain'
              title='当前没有域名'
              description='所选账户下还没有查询到域名。你可以重新同步，或添加其他供应商账户查看。'
              action={
                <>
                  <Button onClick={reload}>重新加载</Button>
                  <Button variant='primary' onClick={() => navigate('/setting')}>
                    添加账户
                  </Button>
                </>
              }
            />
          ) : (
            <div className={styles.homeGrid}>
              {zoneList.map((item) => (
                <div
                  key={item.key}
                  className={styles.homeListItem}
                  onClick={() =>
                    navigate(`/manage/${encodeURIComponent(item.zoneId)}/record`)
                  }
                >
                  <div className={styles.homeListItemContent}>
                    <div className={styles.homeDomainNameLine}>
                      <div className={styles.homeDomainName}>{item.zone.name}</div>
                      <ZoneFavicon domain={item.zone.name} />
                    </div>
                    <InfoLine title={'域名'} content={item.zone.name} />
                    <InfoLine title={'供应商'} content={item.providerName} />
                    {showAccountLine && (
                      <InfoLine title={'账户'} content={item.accountLabel || '-'} />
                    )}
                    <InfoLine
                      title={'备注'}
                      content={item.zone.remark || '你没有留备注'}
                    />
                    <InfoLine
                      title={'创建时间'}
                      content={item.zone.createdAt || '-'}
                    />
                    <div className={styles.homeDomainStatusLine}>
                      <Status status={item.zone.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default HomePage;
