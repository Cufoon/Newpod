import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import cx from 'classnames';
import {
  Button,
  ChevronRightIcon,
  CloseIcon,
  GridViewIcon,
  ListViewIcon,
  Modal,
  PlusIcon,
  RefreshIcon,
  SearchIcon
} from '$components/ui';
import { ProviderTag } from '$components/provider-tag';
import {
  EmptyState,
  ErrorState,
  RecordCardSkeleton,
  RecordTableSkeleton
} from '$components/state';
import Status from '$components/status';
import WaterFall from '$components/waterfall';
import { getAccountSelection, getCurrentProvider } from '$dns/account';
import { defaultCapabilities } from '$dns/capabilities';
import { recordDataToText, relativeRecordName } from '$dns/record-data';
import type { DNSProvider } from '$dns/provider';
import { getProviderDescriptor } from '$dns/registry';
import { fail, type DNSError, type Result } from '$dns/result';
import type { CreateRecordInput, DNSRecord, ZoneStatus } from '$dns/types';
import { formatClock } from '$utils/format';
import { GlobalMessage } from '$utils/message';
import { reportProviderError } from '$utils/provider-error';
import useKeepOrderSet from '$hooks/useKeepOrderSet';
import RecordLine from './record';
import RecordTableRow from './record-table';
import RecordFormModal from './record-form';
import {
  buildSubDomainOptions,
  CERT_GROUP,
  filterRecordsBySubDomain,
  MAIL_GROUP,
  recordListSorter
} from './util';
import styles from './index.module.scss';

const BATCH_CONCURRENCY = 3;
const FALLBACK_CAPABILITIES = defaultCapabilities();
const SKELETON_KEYS = Array.from({ length: 6 }, (_, index) => index);
const NARROW_QUERY = '(max-width: 960px)';

interface BatchOutcome {
  id: string;
  error?: DNSError;
}

/** 首页跳转时携带的域名摘要，用于进入管理页后立即显示真实域名，避免 id → 域名的闪烁 */
interface ManageRouteState {
  zoneId?: string;
  zoneName?: string;
  zoneStatus?: ZoneStatus;
  defaultTTL?: number;
}

type LoadPhase = 'loading' | 'ready' | 'error';
type ViewMode = 'table' | 'card';

const ManagePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { zoneId: rawZoneId } = useParams();
  const zoneId = rawZoneId ? decodeURIComponent(rawZoneId) : '';
  const [searchQuery, setSearchQuery] = useSearchParams();
  const routeState = location.state as ManageRouteState | null;
  const prefilled =
    routeState && routeState.zoneId === zoneId ? routeState : null;
  const prefilledName = prefilled?.zoneName ?? '';
  const [subDomain, setSubDomain] = useState(searchQuery.get('subDomain') || '');
  const [
    multiSelectedId,
    isMultiMode,
    { insert: multiAdd, delete: multiDelete, clear: clearMultiSelectedId }
  ] = useKeepOrderSet<string>();
  const [provider, setProvider] = useState<DNSProvider | null>(null);
  const [providerInfo, setProviderInfo] = useState({ id: '', name: '' });
  const [zoneName, setZoneName] = useState(prefilledName || zoneId);
  const [zoneNameReady, setZoneNameReady] = useState(Boolean(prefilledName));
  const [zoneStatus, setZoneStatus] = useState<ZoneStatus>(
    prefilled?.zoneStatus ?? 'unknown'
  );
  const [defaultTTL, setDefaultTTL] = useState<number | undefined>(
    prefilled?.defaultTTL
  );
  const [originRecords, setOriginRecords] = useState<DNSRecord[]>([]);
  const [phase, setPhase] = useState<LoadPhase>('loading');
  const [errorText, setErrorText] = useState('');
  const [syncedAt, setSyncedAt] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [inRefresh, setInRefresh] = useState(false);
  const [recordQuery, setRecordQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches
  );
  const [detailText, setDetailText] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    []
  );

  useEffect(() => {
    const media = window.matchMedia(NARROW_QUERY);
    const onChange = (event: MediaQueryListEvent) => setIsNarrow(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const effectiveView: ViewMode = isNarrow ? 'card' : viewMode;

  const capabilities = useMemo(
    () =>
      provider
        ? (provider.capabilitiesFor?.(zoneId) ?? provider.capabilities)
        : undefined,
    [provider, zoneId]
  );

  const loadRecords = useCallback(
    async (options?: { silent?: boolean }): Promise<Result<number>> => {
      if (!provider || !zoneId) {
        return fail('panel', '未加载供应商', { kind: 'auth' });
      }
      const res = await provider.listRecords(zoneId);
      if (!res.ok) {
        if (!options?.silent) reportProviderError(res.error, '加载');
        return res;
      }
      const sorted = res.data.sort((a, b) =>
        recordListSorter(a, b, zoneName)
      );
      setOriginRecords(sorted);
      setSyncedAt(formatClock(new Date()));
      return { ok: true, data: sorted.length };
    },
    [provider, zoneId, zoneName]
  );

  useEffect(() => {
    let living = true;

    (async () => {
      const selection = await getAccountSelection();
      const p = await getCurrentProvider();
      if (!living) return;
      if (!p) {
        navigate('/setting', { replace: true });
        return;
      }
      setProvider(p);

      let resolvedProviderId = p.id;
      let resolvedProviderName = p.name;
      if (zoneId.startsWith('aggregate:')) {
        const accountId = zoneId.split(':')[1];
        const account = selection?.accounts.find(
          (item) => item.localId === accountId
        );
        if (account) {
          resolvedProviderId = account.providerId;
          resolvedProviderName =
            getProviderDescriptor(account.providerId)?.name ?? account.providerId;
        }
      }
      setProviderInfo({ id: resolvedProviderId, name: resolvedProviderName });

      let resolvedZoneName = prefilledName || zoneId;
      const zoneRes = await p.listZones();
      if (!living) return;
      if (zoneRes.ok) {
        const zone = zoneRes.data.find((item) => item.id === zoneId);
        if (zone) {
          resolvedZoneName = zone.name;
          setZoneName(zone.name);
          setZoneStatus(zone.status);
          setDefaultTTL(zone.defaultTTL);
        }
      }
      // 域名解析完成后再展示标题，避免先出现 zoneId 再跳变为真实域名
      setZoneNameReady(true);
      const recRes = await p.listRecords(zoneId);
      if (!living) return;
      if (!recRes.ok) {
        reportProviderError(recRes.error, '加载');
        setErrorText(recRes.error.message);
        setPhase('error');
        return;
      }
      setOriginRecords(
        recRes.data.sort((a, b) => recordListSorter(a, b, resolvedZoneName))
      );
      setSyncedAt(formatClock(new Date()));
      setPhase('ready');
    })();
    return () => {
      living = false;
    };
  }, [zoneId, navigate, reloadKey, prefilledName]);

  const reload = () => {
    setPhase('loading');
    setErrorText('');
    setOriginRecords([]);
    setInRefresh(false);
    clearMultiSelectedId();
    setReloadKey((key) => key + 1);
  };

  const recordList = useMemo(
    () => filterRecordsBySubDomain(originRecords, zoneName, subDomain),
    [originRecords, zoneName, subDomain]
  );

  const subDomainList = useMemo(
    () => buildSubDomainOptions(originRecords, zoneName),
    [originRecords, zoneName]
  );

  const tabCounts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const option of subDomainList) {
      result[option.value] = filterRecordsBySubDomain(
        originRecords,
        zoneName,
        option.value
      ).length;
    }
    return result;
  }, [subDomainList, originRecords, zoneName]);

  const visibleRecords = useMemo(() => {
    const keyword = recordQuery.trim().toLowerCase();
    if (!keyword) return recordList;
    return recordList.filter((item) =>
      [
        relativeRecordName(item.name, zoneName),
        item.type,
        recordDataToText(item.data),
        item.remark ?? ''
      ].some((text) => text.toLowerCase().includes(keyword))
    );
  }, [recordList, recordQuery, zoneName]);

  const onRefresh = () => {
    if (timerRef.current !== null || phase !== 'ready') return;
    setInRefresh(true);
    const toast = GlobalMessage.loading('正在同步最新解析记录…', 0);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await loadRecords({ silent: true });
        if (res.ok) {
          toast.success(`同步完成，共 ${res.data} 条记录`, 2200);
        } else {
          toast.error(`同步失败：${res.error.message}`, 3200);
        }
      } finally {
        timerRef.current = null;
        setInRefresh(false);
      }
    }, 20);
  };

  const changeSubdomain = useCallback(
    (value: string) => {
      setSubDomain(value);
      if (value === '') setSearchQuery('');
      else setSearchQuery({ subDomain: value });
    },
    [setSearchQuery]
  );

  const showError = (error: DNSError, action: string) =>
    reportProviderError(error, action);

  /** 单条操作的纯调用，供单条交互与批量任务复用 */
  const updateEnabled = useCallback(
    async (id: string, enabled: boolean): Promise<Result<unknown>> => {
      if (!provider) return fail('panel', '未加载供应商', { kind: 'auth' });
      return provider.updateRecord(zoneId, id, { enabled });
    },
    [provider, zoneId]
  );

  const updateProxied = useCallback(
    async (id: string, proxied: boolean): Promise<Result<unknown>> => {
      if (!provider) return fail('panel', '未加载供应商', { kind: 'auth' });
      return provider.updateRecord(zoneId, id, { proxied });
    },
    [provider, zoneId]
  );

  const removeRecord = useCallback(
    async (id: string): Promise<Result<unknown>> => {
      if (!provider) return fail('panel', '未加载供应商', { kind: 'auth' });
      return provider.deleteRecord(zoneId, id);
    },
    [provider, zoneId]
  );

  const setRecordEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      const res = await updateEnabled(id, enabled);
      if (!res.ok) {
        showError(res.error, enabled ? '继续解析' : '暂停解析');
        return;
      }
      await loadRecords();
      GlobalMessage.success('状态修改成功');
    },
    [updateEnabled, loadRecords]
  );

  const setRecordProxied = useCallback(
    async (id: string, proxied: boolean) => {
      const res = await updateProxied(id, proxied);
      if (!res.ok) {
        showError(res.error, proxied ? '开启代理' : '关闭代理');
        return;
      }
      await loadRecords();
      GlobalMessage.success('代理设置成功');
    },
    [updateProxied, loadRecords]
  );

  const deleteRecord = useCallback(
    async (id: string) => {
      const res = await removeRecord(id);
      if (!res.ok) {
        showError(res.error, '删除');
        return;
      }
      await loadRecords();
      GlobalMessage.success('删除成功');
    },
    [removeRecord, loadRecords]
  );

  const [multiLoading, setMultiLoading] = useState<string>('');

  const runBatch = async (
    key: string,
    action: (id: string) => Promise<Result<unknown>>,
    successText: string,
    failureLabel: string
  ) => {
    const ids = [...multiSelectedId];
    if (ids.length === 0) return;
    setMultiLoading(key);
    try {
      const outcomes: BatchOutcome[] = [];
      let cursor = 0;
      const worker = async () => {
        while (cursor < ids.length) {
          const id = ids[cursor++];
          const res = await action(id);
          outcomes.push(res.ok ? { id } : { id, error: res.error });
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(BATCH_CONCURRENCY, ids.length) }, worker)
      );

      const failures = outcomes.filter(
        (item): item is BatchOutcome & { error: DNSError } =>
          item.error !== undefined
      );
      const succeeded = outcomes.length - failures.length;
      clearMultiSelectedId();
      await loadRecords();

      if (failures.length === 0) {
        GlobalMessage.success(successText);
      } else if (succeeded === 0) {
        showError(failures[0].error, failureLabel);
        if (failures.length > 1) {
          GlobalMessage.error(`${failureLabel}失败 ${failures.length} 条`);
        }
      } else {
        GlobalMessage.warning(
          `${failureLabel}：成功 ${succeeded} 条，失败 ${failures.length} 条（首条原因：${failures[0].error.message}）`,
          4000
        );
      }
    } finally {
      setMultiLoading('');
    }
  };

  const [recordToEdit, setRecordToEdit] = useState<DNSRecord | undefined>();
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [modifyModalVisible, setModifyModalVisible] = useState(false);
  const [addSession, setAddSession] = useState(0);
  const [modifySession, setModifySession] = useState(0);
  const [modalLoading, setModalLoading] = useState(false);

  const openAddModal = () => {
    setAddSession((session) => session + 1);
    setAddModalVisible(true);
  };

  const onAddSubmit = async (input: CreateRecordInput) => {
    if (!provider) return;
    setModalLoading(true);
    try {
      const res = await provider.createRecord(zoneId, input);
      if (!res.ok) {
        showError(res.error, '添加');
        return;
      }
      await loadRecords();
      GlobalMessage.success('添加成功');
      setAddModalVisible(false);
    } finally {
      setModalLoading(false);
    }
  };

  const onModifySubmit = async (input: CreateRecordInput) => {
    if (!provider || !recordToEdit) return;
    setModalLoading(true);
    try {
      const res = await provider.updateRecord(zoneId, recordToEdit.id, input);
      if (!res.ok) {
        showError(res.error, '修改');
        return;
      }
      await loadRecords();
      GlobalMessage.success('修改成功');
      setModifyModalVisible(false);
    } finally {
      setModalLoading(false);
    }
  };

  const toggleCheck = useCallback(
    (id: string) => {
      if (multiSelectedId.includes(id)) multiDelete(id);
      else multiAdd(id);
    },
    [multiSelectedId, multiAdd, multiDelete]
  );

  const openModify = useCallback((origin: DNSRecord) => {
    setRecordToEdit(origin);
    setModifySession((session) => session + 1);
    setModifyModalVisible(true);
    return Promise.resolve();
  }, []);

  const renderItem = useCallback(
    (item: DNSRecord, index: number) => (
      <div
        className={styles.listItem}
        key={item.id}
        style={{ '--np-enter-index': Math.min(index, 8) } as CSSProperties}
      >
        <RecordLine
          data={item}
          zoneName={zoneName}
          capabilities={capabilities ?? FALLBACK_CAPABILITIES}
          checked={multiSelectedId.includes(item.id)}
          multiAdd={multiAdd}
          multiDelete={multiDelete}
          setRecordEnabled={setRecordEnabled}
          setRecordProxied={setRecordProxied}
          modifyRecord={openModify}
          deleteRecord={deleteRecord}
        />
      </div>
    ),
    [
      capabilities,
      zoneName,
      multiSelectedId,
      multiAdd,
      multiDelete,
      setRecordEnabled,
      setRecordProxied,
      openModify,
      deleteRecord
    ]
  );

  const renderTableRow = useCallback(
    (item: DNSRecord) => (
      <RecordTableRow
        key={item.id}
        data={item}
        zoneName={zoneName}
        capabilities={capabilities ?? FALLBACK_CAPABILITIES}
        checked={multiSelectedId.includes(item.id)}
        onToggleCheck={() => toggleCheck(item.id)}
        setRecordEnabled={setRecordEnabled}
        setRecordProxied={setRecordProxied}
        modifyRecord={openModify}
        deleteRecord={deleteRecord}
        showDetail={setDetailText}
      />
    ),
    [
      zoneName,
      capabilities,
      multiSelectedId,
      toggleCheck,
      setRecordEnabled,
      setRecordProxied,
      openModify,
      deleteRecord
    ]
  );

  const renderWaterFall = useMemo(
    () => <WaterFall<DNSRecord> dataSource={visibleRecords} render={renderItem} />,
    [visibleRecords, renderItem]
  );

  const renderTable = (
    <table className={styles.recordTable}>
      <thead>
        <tr>
          <th className={styles.checkHeader} aria-label='选择' />
          <th>主机</th>
          <th>类型</th>
          <th>记录值</th>
          <th>TTL</th>
          <th>状态</th>
          <th className={styles.opsHeader}>操作</th>
        </tr>
      </thead>
      <tbody>{visibleRecords.map(renderTableRow)}</tbody>
    </table>
  );

  const renderSkeleton =
    effectiveView === 'table' ? (
      <RecordTableSkeleton />
    ) : (
      <WaterFall<number>
        dataSource={SKELETON_KEYS}
        render={() => (
          <div className={styles.listItem}>
            <RecordCardSkeleton />
          </div>
        )}
      />
    );

  const showBatchActions = isMultiMode && Boolean(capabilities) && phase === 'ready';

  return (
    <div className={styles.pageRoot}>
      <div className={styles.pageHead}>
        <div>
          <div className={styles.breadcrumb}>
            域名
            <ChevronRightIcon />
            <span className={styles.crumbZone}>
              {zoneNameReady ? (
                <span key={zoneName} className={styles.zoneNameSwap}>
                  {zoneName}
                </span>
              ) : (
                <span
                  className={styles.crumbZoneSkeleton}
                  aria-hidden='true'
                />
              )}
            </span>
            <ChevronRightIcon />
            <span>解析记录</span>
          </div>
          <h1 className={styles.pageTitle} aria-busy={!zoneNameReady}>
            {zoneNameReady ? (
              <span key={zoneName} className={styles.zoneNameSwap}>
                {zoneName}
              </span>
            ) : (
              <span
                className={styles.titleSkeleton}
                aria-label='正在获取域名信息'
              />
            )}
          </h1>
        </div>
        <div className={styles.headActions}>
          <Button
            icon={<RefreshIcon className={inRefresh ? 'np-spin' : undefined} />}
            disabled={phase !== 'ready' || inRefresh}
            onClick={onRefresh}
          >
            同步
          </Button>
          <Button
            variant='primary'
            icon={<PlusIcon />}
            disabled={!provider || phase !== 'ready'}
            onClick={openAddModal}
          >
            添加解析记录
          </Button>
        </div>
      </div>

      <div className={styles.panel}>
        <div className={styles.panelHead}>
          <div className={styles.panelTitle}>
            <Status status={zoneStatus} />
            <ProviderTag
              providerId={providerInfo.id}
              name={providerInfo.name}
              label={providerInfo.name}
            />
            <span className={styles.panelMeta}>
              共 {originRecords.length} 条记录 · 最近同步 {syncedAt || '--'}
            </span>
          </div>
          <div className={styles.panelSearch}>
            <SearchIcon />
            <input
              type='search'
              value={recordQuery}
              placeholder='搜索主机或记录值…'
              aria-label='搜索解析记录'
              onChange={(event) => setRecordQuery(event.target.value)}
            />
            {recordQuery && (
              <button
                type='button'
                className={styles.panelSearchClear}
                aria-label='清空记录搜索'
                onClick={() => setRecordQuery('')}
              >
                <CloseIcon />
              </button>
            )}
          </div>
        </div>

        <div className={styles.filterBar}>
          <div className={styles.tabs}>
            {subDomainList.map((option) => (
              <button
                type='button'
                key={option.value}
                className={cx(styles.tab, subDomain === option.value && styles.tabActive)}
                onClick={() => changeSubdomain(option.value)}
                disabled={option.disabled}
              >
                {option.label}
                <span>{tabCounts[option.value] ?? 0}</span>
              </button>
            ))}
          </div>
          {!isNarrow && (
            <div className={styles.viewToggle} role='group' aria-label='视图切换'>
              <button
                type='button'
                className={cx(styles.viewButton, effectiveView === 'table' && styles.viewButtonActive)}
                aria-label='表格视图'
                aria-pressed={effectiveView === 'table'}
                onClick={() => setViewMode('table')}
              >
                <ListViewIcon />
              </button>
              <button
                type='button'
                className={cx(styles.viewButton, effectiveView === 'card' && styles.viewButtonActive)}
                aria-label='卡片视图'
                aria-pressed={effectiveView === 'card'}
                onClick={() => setViewMode('card')}
              >
                <GridViewIcon />
              </button>
            </div>
          )}
        </div>

        {phase === 'loading' && (
          <div aria-busy='true' aria-label='正在加载解析记录'>
            {renderSkeleton}
          </div>
        )}

        {phase === 'error' && (
          <ErrorState
            title='解析记录加载失败'
            message={errorText}
            onRetry={reload}
          />
        )}

        {phase === 'ready' && (
          <div
            className={cx(inRefresh && styles.listRefreshing)}
            key={effectiveView}
          >
            {originRecords.length === 0 ? (
              <EmptyState
                title='暂无解析记录'
                description='这个域名下还没有任何解析记录，添加第一条记录开始配置解析。'
                action={
                  <Button
                    variant='primary'
                    onClick={openAddModal}
                  >
                    添加解析记录
                  </Button>
                }
              />
            ) : recordList.length === 0 ? (
              <EmptyState
                variant='search'
                title='没有匹配的解析记录'
                description={`当前筛选的主机记录为「${subDomain}」，切换到其他主机记录或查看全部。`}
                action={
                  <Button onClick={() => changeSubdomain('')}>查看全部记录</Button>
                }
              />
            ) : visibleRecords.length === 0 ? (
              <EmptyState
                variant='search'
                title='没有匹配的解析记录'
                description={`没有找到与「${recordQuery.trim()}」相关的主机、类型或记录值。`}
                action={<Button onClick={() => setRecordQuery('')}>清空搜索</Button>}
              />
            ) : effectiveView === 'table' ? (
              renderTable
            ) : (
              renderWaterFall
            )}
          </div>
        )}
      </div>

      <div className={styles.multiWrapper}>
        <div className={cx(styles.multi, showBatchActions && styles.multiDisplay)}>
          <span className={styles.multiCount}>
            已选 <b>{multiSelectedId.length}</b> 条记录
          </span>
          <div className={styles.multiItem}>
            <Button
              size='small'
              danger
              loading={multiLoading === 'delete'}
              onClick={() =>
                runBatch('delete', removeRecord, '批量删除成功', '批量删除')
              }
            >
              删除
            </Button>
          </div>
          {capabilities?.canToggleEnabled && (
            <>
              <div className={styles.multiItem}>
                <Button
                  size='small'
                  tone='warning'
                  loading={multiLoading === 'disable'}
                  onClick={() =>
                    runBatch(
                      'disable',
                      (id) => updateEnabled(id, false),
                      '批量暂停成功',
                      '批量暂停'
                    )
                  }
                >
                  暂停解析
                </Button>
              </div>
              <div className={styles.multiItem}>
                <Button
                  size='small'
                  tone='success'
                  loading={multiLoading === 'enable'}
                  onClick={() =>
                    runBatch(
                      'enable',
                      (id) => updateEnabled(id, true),
                      '批量恢复成功',
                      '批量恢复'
                    )
                  }
                >
                  继续解析
                </Button>
              </div>
            </>
          )}
          {capabilities?.canToggleProxied && (
            <>
              <div className={styles.multiItem}>
                <Button
                  size='small'
                  tone='warning'
                  loading={multiLoading === 'unproxy'}
                  onClick={() =>
                    runBatch(
                      'unproxy',
                      (id) => updateProxied(id, false),
                      '批量关闭代理成功',
                      '批量关闭代理'
                    )
                  }
                >
                  关闭代理
                </Button>
              </div>
              <div className={styles.multiItem}>
                <Button
                  size='small'
                  tone='success'
                  loading={multiLoading === 'proxy'}
                  onClick={() =>
                    runBatch(
                      'proxy',
                      (id) => updateProxied(id, true),
                      '批量开启代理成功',
                      '批量开启代理'
                    )
                  }
                >
                  开启代理
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal
        visible={Boolean(detailText)}
        title='记录值详情'
        onCancel={() => setDetailText('')}
        footer={
          <Button variant='primary' onClick={() => setDetailText('')}>
            知道了
          </Button>
        }
      >
        <div className={styles.detailValue}>{detailText}</div>
      </Modal>

      {provider && (
        <>
          <RecordFormModal
            key={`add-${addSession}`}
            visible={addModalVisible}
            title='添加解析记录'
            loading={modalLoading}
            zoneName={zoneName}
            capabilities={capabilities ?? FALLBACK_CAPABILITIES}
            initialHost={
              subDomain === '' ||
              subDomain === '@' ||
              subDomain === MAIL_GROUP ||
              subDomain === CERT_GROUP
                ? '@'
                : subDomain
            }
            defaultTTL={defaultTTL}
            onCancel={() => setAddModalVisible(false)}
            onSubmit={onAddSubmit}
          />
          <RecordFormModal
            key={`modify-${modifySession}`}
            visible={modifyModalVisible}
            title='修改解析记录'
            loading={modalLoading}
            zoneName={zoneName}
            capabilities={capabilities ?? FALLBACK_CAPABILITIES}
            initialRecord={recordToEdit}
            onCancel={() => setModifyModalVisible(false)}
            onSubmit={onModifySubmit}
          />
        </>
      )}
    </div>
  );
};

export default ManagePage;
