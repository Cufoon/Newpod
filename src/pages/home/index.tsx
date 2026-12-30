import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image, List } from '@arco-design/web-react';
import { getCurrentAccount, getCurrentProvider } from '$dns/account';
import { getProviderDescriptor } from '$dns/registry';
import type { DNSZone } from '$dns/types';
import { createMessageLoading } from '$utils/message';
import Status from '$components/status';
import InfoLine from './info-line';
import styles from './index.module.scss';

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [zoneList, setZoneList] = useState<DNSZone[]>([]);
  const [providerName, setProviderName] = useState('');

  useEffect(() => {
    let living = true;
    (async () => {
      const msl = createMessageLoading();
      msl.loading('加载账户下域名...');
      const account = await getCurrentAccount();
      const provider = await getCurrentProvider();
      if (!account || !provider) {
        msl.error('请先登录');
        return;
      }
      const res = await provider.listZones();
      if (!living) return;
      if (!res.ok) {
        msl.error(`加载失败: ${res.error.message}`);
        return;
      }
      setZoneList(res.data);
      setProviderName(getProviderDescriptor(account.providerId)?.name ?? provider.name);
      msl.hide();
    })();
    return () => {
      living = false;
    };
  }, []);

  return (
    <div className={styles.homeContainer}>
      <List
        className={styles.homeList}
        throttleDelay={300}
        size='large'
        dataSource={zoneList}
        grid={{
          justify: 'center',
          align: 'center',
          xs: 24,
          sm: 12,
          md: 12,
          lg: 8,
          xl: 6,
          xxl: 4
        }}
        render={(item) => (
          <div
            key={item.id}
            className={styles.homeListItem}
            onClick={() =>
              navigate(`/manage/${encodeURIComponent(item.id)}/record`)
            }
          >
            <div className={styles.homeListItemContent}>
              <div className={styles.homeDomainNameLine}>
                <div className={styles.homeDomainName}>{item.name}</div>
                <Image
                  className={styles.homeDomainLogo}
                  width={32}
                  height={32}
                  src={`https://${item.name}/favicon.ico`}
                  error={
                    <img
                      style={{ background: '#000', borderRadius: '100%' }}
                      width={32}
                      height={32}
                      src='/favicon-32x32.png'
                      alt='favicon'
                    />
                  }
                />
              </div>
              <InfoLine title={'域名'} content={item.name} />
              <InfoLine title={'供应商'} content={providerName} />
              <InfoLine title={'备注'} content={item.remark || '你没有留备注'} />
              <InfoLine title={'创建时间'} content={item.createdAt || '-'} />
              <div className={styles.homeDomainStatusLine}>
                <Status status={item.status} />
              </div>
            </div>
          </div>
        )}
      />
    </div>
  );
};

export default HomePage;
