import React, { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  getAccountSelection,
  getCurrentProvider
} from '$dns/account';
import { AggregateProvider } from '$dns/aggregate';
import { getProviderDescriptor } from '$dns/registry';
import type { DNSZone, ProviderId } from '$dns/types';
import {
  AlertIcon,
  Button,
  ChevronRightIcon,
  PlusIcon,
  RefreshIcon
} from '$components/ui';
import { ProviderTag } from '$components/provider-tag';
import {
  EmptyState,
  ErrorState,
  ZoneCardSkeleton
} from '$components/state';
import Status from '$components/status';
import { formatClock } from '$utils/format';
import { normalizeZoneStatus } from '$utils/zone-status';
import styles from './index.module.scss';

interface ZoneCard {
  key: string;
  zoneId: string;
  zone: DNSZone;
  providerId: ProviderId;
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
        width={34}
        height={34}
        style={{ background: '#0f172a', borderColor: '#0f172a', padding: 2 }}
        src={`${import.meta.env.BASE_URL}favicon-32x32.png`}
        alt='favicon'
      />
    );
  }
  return (
    <img
      className={styles.homeDomainLogo}
      width={34}
      height={34}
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
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const [zoneList, setZoneList] = useState<ZoneCard[]>([]);
  const [viewLabel, setViewLabel] = useState('全部账户');
  const [accountCount, setAccountCount] = useState(1);
  const [syncedAt, setSyncedAt] = useState('');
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

      setViewLabel(
        selection.mode === 'aggregate'
          ? '全部账户'
          : (selection.account?.label ?? '当前账户')
      );
      setAccountCount(selection.accounts.length);

      let cards: ZoneCard[] = [];
      let nextWarnings: string[] = [];

      if (provider instanceof AggregateProvider) {
        const listing = await provider.listZoneListing();
        if (!living) return;
        cards = listing.entries.map((entry) => {
          const matched = selection.accounts.find(
            (account) => account.label === entry.accountLabel
          );
          return {
            key: entry.aggregateZoneId,
            zoneId: entry.aggregateZoneId,
            zone: entry.zone,
            providerId: matched?.providerId ?? '',
            providerName: entry.providerName,
            accountLabel: entry.accountLabel
          };
        });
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
        const providerId = account?.providerId ?? '';
        const providerName =
          (account && getProviderDescriptor(account.providerId)?.name) ??
          provider.name;
        cards = res.data.map((zone) => ({
          key: zone.id,
          zoneId: zone.id,
          zone,
          providerId,
          providerName,
          accountLabel: account?.label ?? ''
        }));
      }

      if (!living) return;
      setZoneList(cards);
      setWarnings(nextWarnings);
      setSyncedAt(formatClock(new Date()));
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

  const clearSearch = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const counts = useMemo(() => {
    const result = { active: 0, paused: 0, pending: 0 };
    for (const item of zoneList) {
      switch (normalizeZoneStatus(item.zone.status)) {
        case 'active':
          result.active += 1;
          break;
        case 'paused':
          result.paused += 1;
          break;
        case 'pending':
          result.pending += 1;
          break;
        default:
          break;
      }
    }
    return result;
  }, [zoneList]);

  const providerCount = useMemo(
    () => new Set(zoneList.map((item) => item.providerName)).size,
    [zoneList]
  );

  const filteredZones = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return zoneList;
    return zoneList.filter(({ zone, providerName, accountLabel }) =>
      [zone.name, providerName, accountLabel, zone.remark ?? ''].some((text) =>
        text.toLowerCase().includes(keyword)
      )
    );
  }, [zoneList, query]);

  return (
    <div className={styles.homeContainer}>
      <div className={styles.homePageHead}>
        <div>
          <div className={styles.homeBreadcrumb}>
            {viewLabel}
            <ChevronRightIcon />
            <span>域名</span>
          </div>
          <h1 className={styles.homeTitle}>我的域名</h1>
          <div className={styles.homeSubtitle}>
            来自 {accountCount} 个账户、{Math.max(providerCount, 1)} 家供应商的解析汇总
          </div>
        </div>
        <div className={styles.homeHeadActions}>
          <Button
            icon={<RefreshIcon className={phase === 'loading' ? 'np-spin' : undefined} />}
            disabled={phase === 'loading'}
            onClick={reload}
          >
            同步
          </Button>
          <Button
            variant='primary'
            icon={<PlusIcon />}
            onClick={() => navigate('/setting')}
          >
            添加账户
          </Button>
        </div>
      </div>

      <div className={styles.homeSummary}>
        <span className={styles.homeStat}>
          <i className={styles.homeDotOk} />
          正常 <b>{phase === 'loading' ? '-' : counts.active}</b>
        </span>
        <span className={styles.homeStat}>
          <i className={styles.homeDotPause} />
          已暂停 <b>{phase === 'loading' ? '-' : counts.paused}</b>
        </span>
        <span className={styles.homeStat}>
          <i className={styles.homeDotPending} />
          待生效 <b>{phase === 'loading' ? '-' : counts.pending}</b>
        </span>
        <span className={styles.homeStat}>
          供应商 <b>{phase === 'loading' ? '-' : Math.max(providerCount, 1)}</b>
          <span className={styles.homeStatSep}>·</span>
          账户 <b>{accountCount}</b>
        </span>
        <span className={styles.homeSynced}>
          {syncedAt ? `最近同步 ${syncedAt}` : '同步中...'}
        </span>
      </div>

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
          ) : filteredZones.length === 0 ? (
            <EmptyState
              variant='search'
              title='没有匹配的域名'
              description={`没有找到与「${query.trim()}」相关的域名、账户或备注。`}
              action={<Button onClick={clearSearch}>清空搜索</Button>}
            />
          ) : (
            <div className={styles.homeGrid} key={phase}>
              {filteredZones.map((item, index) => (
                <div
                  key={item.key}
                  className={styles.homeListItem}
                  style={
                    { '--np-enter-index': Math.min(index, 10) } as CSSProperties
                  }
                  onClick={() =>
                    navigate(`/manage/${encodeURIComponent(item.zoneId)}/record`, {
                      state: {
                        zoneId: item.zoneId,
                        zoneName: item.zone.name,
                        zoneStatus: item.zone.status,
                        defaultTTL: item.zone.defaultTTL
                      }
                    })
                  }
                >
                  <div className={styles.homeListItemContent}>
                    <div className={styles.homeDomainNameLine}>
                      <ZoneFavicon domain={item.zone.name} />
                      <div className={styles.homeDomainName}>{item.zone.name}</div>
                      <Status status={item.zone.status} />
                    </div>
                    <div className={styles.homeCardMeta}>
                      <ProviderTag
                        providerId={item.providerId}
                        name={item.providerName}
                        label={item.providerName}
                      />
                      <span className={styles.homeMetaSep}>·</span>
                      <span className={styles.homeAccountName}>
                        {item.accountLabel || '-'}
                      </span>
                    </div>
                    {item.zone.remark && (
                      <div className={styles.homeCardNote}>{item.zone.remark}</div>
                    )}
                    <div className={styles.homeCardFoot}>
                      <span>
                        {item.zone.createdAt
                          ? `创建于 ${item.zone.createdAt}`
                          : '点击查看解析记录'}
                      </span>
                      <span className={styles.homeCardLink}>
                        管理解析 <ChevronRightIcon />
                      </span>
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
