import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Popconfirm, Select } from '@arco-design/web-react';
import {
  IconDelete,
  IconPlus,
  IconSettings,
  IconUser
} from '@arco-design/web-react/icon';
import {
  AGGREGATE_ACCOUNT_ID,
  clearAccounts,
  deleteAccount,
  getCurrentAccountList,
  getCurrentSelectionId,
  setCurrentAccount
} from '$dns/account';
import { getProviderDescriptor } from '$dns/registry';
import type { Account } from '$dns/account';
import { GlobalMessage, createMessageLoading } from '$utils/message';
import { delay } from '$utils/util';
import styles from './index.module.scss';

const Nav: React.FC = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentId, setCurrentId] = useState<string>('');

  const refreshAccounts = async () => {
    const [list, selectionId] = await Promise.all([
      getCurrentAccountList(),
      getCurrentSelectionId()
    ]);
    setAccounts(list);
    setCurrentId(selectionId);
  };

  useEffect(() => {
    let living = true;
    (async () => {
      const [list, selectionId] = await Promise.all([
        getCurrentAccountList(),
        getCurrentSelectionId()
      ]);
      if (!living) return;
      setAccounts(list);
      setCurrentId(selectionId);
    })();
    return () => {
      living = false;
    };
  }, []);

  const reloadHome = () => {
    navigate('/', { replace: true });
    window.location.reload();
  };

  const onSwitchAccount = async (localId: string) => {
    if (!localId || localId === currentId) return;
    const success = await setCurrentAccount(localId);
    if (!success) {
      GlobalMessage.error('切换账户失败');
      return;
    }
    setCurrentId(localId);
    reloadHome();
  };

  const onDeleteAccount = async (account: Account) => {
    const success = await deleteAccount(account.localId);
    if (!success) {
      GlobalMessage.error('删除账户失败');
      return;
    }
    const list = await getCurrentAccountList();
    if (list.length === 0) {
      setAccounts([]);
      setVisible(false);
      GlobalMessage.success('账户已删除');
      navigate('/setting', { replace: true });
      return;
    }
    GlobalMessage.success('账户已删除');
    reloadHome();
  };

  const onClearAccounts = async () => {
    const msl = createMessageLoading(500);
    msl.loading('清除中');
    const isCleared = await clearAccounts();
    if (isCleared) {
      setAccounts([]);
      setCurrentId('');
      setVisible(false);
      msl.success('清除成功！');
      await delay(200);
      navigate('/setting');
      return;
    }
    msl.error('清除失败！');
  };

  const onOpenSettings = () => {
    refreshAccounts();
    setVisible(true);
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
              <Select.Option value={AGGREGATE_ACCOUNT_ID}>
                全部账户 · 聚合视图
              </Select.Option>
              {accounts.map((account) => (
                <Select.Option key={account.localId} value={account.localId}>
                  {`${account.label} · ${getProviderDescriptor(account.providerId)?.name ?? account.providerId}`}
                </Select.Option>
              ))}
            </Select>
          )}
          {accounts.length === 1 && (
            <div className={styles.appHeaderAccountBadge} title='当前账户'>
              <IconUser />
              <span>{accounts[0].label}</span>
            </div>
          )}
          <div
            className={styles.appHeaderSetting}
            onClick={onOpenSettings}
          >
            <IconSettings style={{ fontSize: '24px' }} />
          </div>
        </div>
      </div>
      <Modal
        title='账户与设置'
        visible={visible}
        className={styles.appHeaderModal}
        onOk={() => setVisible(false)}
        onCancel={() => setVisible(false)}
        okText='完成'
        cancelButtonProps={{ style: { display: 'none' } }}
        autoFocus={false}
        focusLock={true}
      >
        <div className={styles.appHeaderModalSection}>
          <div className={styles.appHeaderModalSectionHeader}>
            <span>已保存账户</span>
            <Button
              size='small'
              type='primary'
              icon={<IconPlus />}
              onClick={() => navigate('/setting')}
            >
              添加账户
            </Button>
          </div>
          {accounts.length === 0 ? (
            <div className={styles.appHeaderAccountEmpty}>暂无已保存账户</div>
          ) : (
            <div className={styles.appHeaderAccountList}>
              {accounts.map((account) => {
                const providerName =
                  getProviderDescriptor(account.providerId)?.name ??
                  account.providerId;
                const isCurrent = currentId === account.localId;
                return (
                  <div className={styles.appHeaderAccountRow} key={account.localId}>
                    <div className={styles.appHeaderAccountInfo}>
                      <div className={styles.appHeaderAccountLabel}>
                        <span>{account.label}</span>
                        {isCurrent && (
                          <span className={styles.appHeaderAccountCurrent}>
                            当前
                          </span>
                        )}
                      </div>
                      <div className={styles.appHeaderAccountMeta}>
                        {providerName}
                      </div>
                    </div>
                    <Popconfirm
                      title='删除这个账户？'
                      content='仅删除本地保存的凭证，不会影响远端解析记录'
                      onOk={() => onDeleteAccount(account)}
                    >
                      <Button
                        size='small'
                        type='text'
                        status='danger'
                        icon={<IconDelete />}
                      />
                    </Popconfirm>
                  </div>
                );
              })}
            </div>
          )}
          {currentId === AGGREGATE_ACCOUNT_ID && (
            <div className={styles.appHeaderAccountHint}>
              当前处于「全部账户」聚合视图，域名列表会合并所有账户
            </div>
          )}
        </div>
        <div className={styles.appHeaderModalSection}>
          <div className={styles.appHeaderModalSectionHeader}>
            <span>危险操作</span>
          </div>
          <Popconfirm
            focusLock
            title='确认要清空所有本地保存的账户吗？'
            onOk={() => onClearAccounts()}
          >
            <Button type='default' status='danger'>
              清除所有账户
            </Button>
          </Popconfirm>
        </div>
      </Modal>
    </header>
  );
};

export default Nav;
