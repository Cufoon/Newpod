import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAccountSelection,
  getCurrentProvider
} from '$dns/account';
import { AggregateProvider } from '$dns/aggregate';
import { getProviderDescriptor } from '$dns/registry';
import type { DNSZone } from '$dns/types';
import { GlobalMessage, createMessageLoading } from '$utils/message';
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

  useEffect(() => {
    let living = true;
    (async () => {
      const msl = createMessageLoading();
      msl.loading('加载账户下域名...');
      const selection = await getAccountSelection();
      const provider = await getCurrentProvider();
      if (!selection || !provider) {
        msl.error('请先登录');
        return;
      }

      let cards: ZoneCard[] = [];
      let warnings: string[] = [];

      if (provider instanceof AggregateProvider) {
        const listing = await provider.listZoneListing();
        cards = listing.entries.map((entry) => ({
          key: entry.aggregateZoneId,
          zoneId: entry.aggregateZoneId,
          zone: entry.zone,
          providerName: entry.providerName,
          accountLabel: entry.accountLabel
        }));
        warnings = listing.failures.map(
          (failure) =>
            `${failure.accountLabel}（${failure.error.message}）`
        );
        if (!living) return;
        if (cards.length === 0 && listing.failures.length > 0) {
          msl.error(`加载失败: ${listing.failures[0].error.message}`);
          return;
        }
      } else {
        const res = await provider.listZones();
        if (!living) return;
        if (!res.ok) {
          msl.error(`加载失败: ${res.error.message}`);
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
      msl.hide();
      if (warnings.length > 0) {
        GlobalMessage.warning(`部分账户加载失败：${warnings.join('；')}`, 4000);
      }
    })();
    return () => {
      living = false;
    };
  }, []);

  return (
    <div className={styles.homeContainer}>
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
    </div>
  );
};

export default HomePage;
