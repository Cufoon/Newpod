import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  CloseIcon,
  DeleteIcon,
  GlobeIcon,
  Modal,
  PlusIcon,
  Popconfirm,
  SearchIcon,
  Select,
  SettingsIcon
} from '$components/ui';
import { EmptyState, Skeleton } from '$components/state';
import { ProviderDot } from '$components/provider-tag';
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
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryFromUrl = searchParams.get('q') ?? '';
  const [draftQuery, setDraftQuery] = useState('');
  const isHome = location.pathname === '/' || location.pathname === '/home';
  const searchText = isHome ? queryFromUrl : draftQuery;
  const [visible, setVisible] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentId, setCurrentId] = useState<string>('');
  const [accountsLoading, setAccountsLoading] = useState(true);

  const loadSeqRef = useRef(0);
  const refreshAccounts = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    await Promise.resolve();
    if (seq !== loadSeqRef.current) return;
    setAccountsLoading(true);
    const [list, selectionId] = await Promise.all([
      getCurrentAccountList(),
      getCurrentSelectionId()
    ]);
    if (seq !== loadSeqRef.current) return;
    setAccounts(list);
    setCurrentId(selectionId);
    setAccountsLoading(false);
  }, []);

  useEffect(() => {
    void refreshAccounts();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [refreshAccounts]);

  const onSearchChange = (value: string) => {
    if (!isHome) {
      setDraftQuery(value);
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || isHome) return;
    const next = searchText.trim();
    navigate(next ? `/?q=${encodeURIComponent(next)}` : '/');
  };

  const currentAccount = accounts.find((item) => item.localId === currentId);
  const aggregateDots = Array.from(
    new Set(accounts.map((item) => item.providerId))
  ).slice(0, 2);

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

  const accountOptions = [
    { label: '全部账户 · 聚合视图', value: AGGREGATE_ACCOUNT_ID },
    ...accounts.map((account) => ({
      label: `${account.label} · ${
        getProviderDescriptor(account.providerId)?.name ?? account.providerId
      }`,
      value: account.localId
    }))
  ];

  return (
    <header className={styles.appHeader}>
      <div className={styles.appHeaderContainer}>
        <div
          className={styles.appHeaderLogo}
          onClick={() => navigate('/')}
        >
          <span className={styles.appHeaderMark}>
            <GlobeIcon />
          </span>
          <span>DNS Panel</span>
        </div>
        <div className={styles.appHeaderRight}>
          <div className={styles.appHeaderSearch}>
            <SearchIcon />
            <input
              type='search'
              value={searchText}
              placeholder='搜索域名、账户或备注…'
              aria-label='搜索域名'
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={onSearchKeyDown}
            />
            {searchText && (
              <button
                type='button'
                className={styles.appHeaderSearchClear}
                aria-label='清空搜索'
                onClick={() => onSearchChange('')}
              >
                <CloseIcon />
              </button>
            )}
          </div>
          {accounts.length > 1 && (
            <div className={styles.appHeaderAccountPicker}>
              {currentId === AGGREGATE_ACCOUNT_ID ? (
                <span className={styles.appHeaderAccountDots}>
                  {aggregateDots.map((providerId) => (
                    <ProviderDot key={providerId} providerId={providerId} />
                  ))}
                </span>
              ) : (
                <ProviderDot providerId={currentAccount?.providerId ?? ''} />
              )}
              <Select
                size='small'
                value={currentId}
                options={accountOptions}
                onChange={onSwitchAccount}
                className={styles.appHeaderAccounts}
              />
            </div>
          )}
          {accounts.length === 1 && (
            <div className={styles.appHeaderAccountBadge} title='当前账户'>
              <ProviderDot providerId={accounts[0].providerId} />
              <span>{accounts[0].label}</span>
            </div>
          )}
          <button
            type='button'
            className={styles.appHeaderSetting}
            title='账户与设置'
            aria-label='账户与设置'
            onClick={onOpenSettings}
          >
            <SettingsIcon />
          </button>
        </div>
      </div>
      <Modal
        title='账户与设置'
        visible={visible}
        width={460}
        className={styles.appHeaderModal}
        onCancel={() => setVisible(false)}
        footer={
          <Button variant='primary' onClick={() => setVisible(false)}>
            完成
          </Button>
        }
      >
        <div className={styles.appHeaderModalSection}>
          <div className={styles.appHeaderModalSectionHeader}>
            <span>已保存账户</span>
            <Button
              size='small'
              variant='primary'
              icon={<PlusIcon />}
              onClick={() => navigate('/setting')}
            >
              添加账户
            </Button>
          </div>
          {accountsLoading ? (
            <div className={styles.appHeaderAccountList} aria-busy='true'>
              {[0, 1].map((row) => (
                <div className={styles.appHeaderAccountRow} key={row}>
                  <div className={styles.appHeaderAccountInfo}>
                    <Skeleton width='42%' height={14} />
                    <Skeleton width='22%' height={10} className={styles.appHeaderAccountMetaSkeleton} />
                  </div>
                </div>
              ))}
            </div>
          ) : accounts.length === 0 ? (
            <EmptyState
              compact
              title='暂无已保存账户'
              description='添加供应商凭证后，可以在这里切换账户或启用「全部账户」聚合视图。'
              action={
                <Button
                  size='small'
                  variant='primary'
                  onClick={() => {
                    setVisible(false);
                    navigate('/setting');
                  }}
                >
                  添加账户
                </Button>
              }
            />
          ) : (
            <div className={styles.appHeaderAccountList}>
              {accounts.length > 1 && (
                <div className={styles.appHeaderAccountRow}>
                  <div className={styles.appHeaderAccountInfo}>
                    <button
                      type='button'
                      className={styles.appHeaderAccountSwitch}
                      onClick={() =>
                        void onSwitchAccount(AGGREGATE_ACCOUNT_ID)
                      }
                    >
                      <span className={styles.appHeaderAccountDots}>
                        {aggregateDots.map((providerId) => (
                          <ProviderDot key={providerId} providerId={providerId} />
                        ))}
                      </span>
                      <span>全部账户 · 聚合视图</span>
                      {currentId === AGGREGATE_ACCOUNT_ID && (
                        <span className={styles.appHeaderAccountCurrent}>
                          当前
                        </span>
                      )}
                    </button>
                    <div className={styles.appHeaderAccountMeta}>
                      合并查看所有账户下的域名
                    </div>
                  </div>
                </div>
              )}
              {accounts.map((account) => {
                const providerName =
                  getProviderDescriptor(account.providerId)?.name ??
                  account.providerId;
                const isCurrent = currentId === account.localId;
                return (
                  <div className={styles.appHeaderAccountRow} key={account.localId}>
                    <div className={styles.appHeaderAccountInfo}>
                      <button
                        type='button'
                        className={styles.appHeaderAccountSwitch}
                        disabled={isCurrent}
                        onClick={() => void onSwitchAccount(account.localId)}
                      >
                        <ProviderDot providerId={account.providerId} />
                        <span>{account.label}</span>
                        {isCurrent && (
                          <span className={styles.appHeaderAccountCurrent}>
                            当前
                          </span>
                        )}
                      </button>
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
                        variant='text'
                        danger
                        aria-label='删除账户'
                        icon={<DeleteIcon />}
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
            title='确认要清空所有本地保存的账户吗？'
            onOk={() => onClearAccounts()}
          >
            <Button danger>清除所有账户</Button>
          </Popconfirm>
        </div>
      </Modal>
    </header>
  );
};

export default Nav;
