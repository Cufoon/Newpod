import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image, List } from '@arco-design/web-react';
import { getCurrentAccount, getDNSProvider } from '$service/account';
import type { DomainInfo } from '$service/dns-provider';
import { createMessageLoading } from '$utils/message';
import Status from '$components/status';
import InfoLine from './info-line';
import styles from './index.module.scss';

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [domainList, setDomainList] = useState<DomainInfo[]>([]);
  const [providerType, setProviderType] = useState<'dnspod' | 'cloudflare'>('dnspod');

  const getDomainList = async () => {
    const msl = createMessageLoading();
    msl.loading('加载账户下域名...');
    const account = await getCurrentAccount();
    if (!account) {
      msl.error('请先登录');
      return;
    }

    const provider = getDNSProvider(account);
    const [list, success] = await provider.getDomainList();
    if (!success) {
      msl.error('加载失败');
      return;
    }
    setDomainList(list);
    setProviderType(account.provider);
    msl.hide();
  };

  useEffect(() => {
    getDomainList();
  }, []);

  useEffect(() => {
    console.log('domainList', domainList);
  }, [domainList]);

  return (
    <div className={styles.homeContainer}>
      <List
        className={styles.homeList}
        throttleDelay={300}
        size='large'
        dataSource={domainList}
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
        render={(item, index) => {
          return (
            <div
              key={index}
              className={styles.homeListItem}
              onClick={() => {
                if (providerType === 'cloudflare') {
                  navigate(`/manage/${item.name}/cloudflare/record`);
                } else {
                  navigate(`/manage/${item.name}/record`);
                }
              }}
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
                <InfoLine title={'Punycode'} content={item.punycode || item.name} />
                <InfoLine title={'供应商'} content={providerType === 'cloudflare' ? 'Cloudflare' : 'DNSPod'} />
                <InfoLine title={'备注'} content={item.remark || '你没有留备注'} />
                <InfoLine title={'创建时间'} content={item.createdOn || '-'} />
                <div className={styles.homeDomainStatusLine}>
                  <Status status={item.status || 'enabled'} />
                </div>
              </div>
            </div>
          );
        }}
      />
    </div>
  );
};

export default HomePage;
