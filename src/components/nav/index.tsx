import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Popconfirm, Select } from '@arco-design/web-react';
import { IconSettings } from '@arco-design/web-react/icon';
import {
  clearAccounts,
  getCurrentAccount,
  getCurrentAccountList,
  setCurrentAccount
} from '$dns/account';
import { getProviderDescriptor } from '$dns/registry';
import type { Account } from '$dns/account';
import { createMessageLoading } from '$utils/message';
import { delay } from '$utils/util';
import styles from './index.module.scss';

const Nav: React.FC = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentId, setCurrentId] = useState<string>('');

  useEffect(() => {
    (async () => {
      const [list, current] = await Promise.all([
        getCurrentAccountList(),
        getCurrentAccount()
      ]);
      setAccounts(list);
      setCurrentId(current?.localId ?? '');
    })();
  }, []);

  const onSwitchAccount = async (localId: string) => {
    const success = await setCurrentAccount(localId);
    if (success) {
      setCurrentId(localId);
      navigate('/', { replace: true });
      // 重新加载首页数据
      window.location.reload();
    }
  };

  const onClearAccounts = async () => {
    const msl = createMessageLoading(500);
    msl.loading('清除中');
    const isCleared = await clearAccounts();
    if (isCleared) {
      msl.success('清除成功！');
      await delay(200);
      navigate('/setting');
      return;
    }
    msl.error('清除失败！');
  };

  return (
    <header className={styles.appHeader}>
      <div className={styles.appHeaderContainer}>
        <div
          className={styles.appHeaderLogo}
          onClick={() => navigate('/')}
        >
          DNS Panel
        </div>
        <div className={styles.appHeaderRight}>
          {accounts.length > 1 && (
            <Select
              size='small'
              value={currentId}
              onChange={onSwitchAccount}
              className={styles.appHeaderAccounts}
            >
              {accounts.map((account) => (
                <Select.Option key={account.localId} value={account.localId}>
                  {`${account.label} · ${getProviderDescriptor(account.providerId)?.name ?? account.providerId}`}
                </Select.Option>
              ))}
            </Select>
          )}
          <div
            className={styles.appHeaderSetting}
            onClick={() => setVisible(true)}
          >
            <IconSettings style={{ fontSize: '24px' }} />
          </div>
        </div>
      </div>
      <Modal
        title='设置'
        visible={visible}
        className={styles.appHeaderModal}
        onOk={() => setVisible(false)}
        onCancel={() => setVisible(false)}
        okText='确认'
        cancelText='取消'
        autoFocus={false}
        focusLock={true}
      >
        <Popconfirm
          focusLock
          title='确认要清空所有本地保存的账户吗？'
          onOk={() => onClearAccounts()}
        >
          <Button type='default' status='danger'>
            清除所有账户
          </Button>
        </Popconfirm>
      </Modal>
    </header>
  );
};

export default Nav;
