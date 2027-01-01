import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, RadioGroup, RefreshIcon, SpinnerIcon } from '$components/ui';
import cx from 'classnames';
import { EmptyState, ErrorState, RecordCardSkeleton } from '$components/state';
import WaterFall from '$components/waterfall';
import { getCurrentProvider } from '$dns/account';
import { defaultCapabilities } from '$dns/capabilities';
import type { DNSProvider } from '$dns/provider';
import { fail, type DNSError, type Result } from '$dns/result';
import type { CreateRecordInput, DNSRecord } from '$dns/types';
import { GlobalMessage } from '$utils/message';
import { reportProviderError } from '$utils/provider-error';
import useKeepOrderSet from '$hooks/useKeepOrderSet';
import RecordLine from './record';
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

interface BatchOutcome {
  id: string;
  error?: DNSError;
}

type LoadPhase = 'loading' | 'ready' | 'error';

const ManagePage: React.FC = () => {
  const navigate = useNavigate();
  const { zoneId: rawZoneId } = useParams();
  const zoneId = rawZoneId ? decodeURIComponent(rawZoneId) : '';
  const [searchQuery, setSearchQuery] = useSearchParams();
  const [subDomain, setSubDomain] = useState(searchQuery.get('subDomain') || '');
  const [
    multiSelectedId,
    isMultiMode,
    { insert: multiAdd, delete: multiDelete, clear: clearMultiSelectedId }
  ] = useKeepOrderSet<string>();
  const [provider, setProvider] = useState<DNSProvider | null>(null);
  const [zoneName, setZoneName] = useState(zoneId);
  const [defaultTTL, setDefaultTTL] = useState<number | undefined>();
  const [originRecords, setOriginRecords] = useState<DNSRecord[]>([]);
  const [phase, setPhase] = useState<LoadPhase>('loading');
  const [errorText, setErrorText] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [inRefresh, setInRefresh] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    []
  );

  const capabilities = useMemo(
    () =>
      provider
        ? (provider.capabilitiesFor?.(zoneId) ?? provider.capabilities)
        : undefined,
    [provider, zoneId]
  );

  const loadRecords = useCallback(async () => {
    if (!provider || !zoneId) return false;
    const res = await provider.listRecords(zoneId);
    if (!res.ok) {
      reportProviderError(res.error, '加载');
      return false;
    }
    setOriginRecords(
      res.data.sort((a, b) => recordListSorter(a, b, zoneName))
    );
    return true;
  }, [provider, zoneId, zoneName]);

  useEffect(() => {
    let living = true;

    (async () => {
      const p = await getCurrentProvider();
      if (!living) return;
      if (!p) {
        navigate('/setting', { replace: true });
        return;
      }
      setProvider(p);
      let resolvedZoneName = zoneId;
      const zoneRes = await p.listZones();
      if (!living) return;
      if (zoneRes.ok) {
        const zone = zoneRes.data.find((item) => item.id === zoneId);
        if (zone) {
          resolvedZoneName = zone.name;
          setZoneName(zone.name);
          setDefaultTTL(zone.defaultTTL);
        }
      }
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
      setPhase('ready');
    })();
    return () => {
      living = false;
    };
  }, [zoneId, navigate, reloadKey]);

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

  const onRefresh = () => {
    if (timerRef.current !== null || phase !== 'ready') return;
    setInRefresh(true);
    timerRef.current = setTimeout(async () => {
      try {
        await loadRecords();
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
  const [modalLoading, setModalLoading] = useState(false);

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

  const renderItem = useCallback(
    (item: DNSRecord) => (
      <div className={styles.listItem} key={item.id}>
        <RecordLine
          data={item}
          zoneName={zoneName}
          capabilities={capabilities ?? FALLBACK_CAPABILITIES}
          checked={multiSelectedId.includes(item.id)}
          multiAdd={multiAdd}
          multiDelete={multiDelete}
          setRecordEnabled={setRecordEnabled}
          setRecordProxied={setRecordProxied}
          modifyRecord={(origin) => {
            setRecordToEdit(origin);
            setModifyModalVisible(true);
            return Promise.resolve();
          }}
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
      deleteRecord
    ]
  );

  const renderWaterFall = useMemo(
    () => (
      <WaterFall<DNSRecord> dataSource={recordList} render={renderItem} />
    ),
    [recordList, renderItem]
  );

  const renderSkeleton = (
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
    <div className={styles.container}>
      <div className={styles.filterBar}>
        <div className={styles.filterLeft}>
          <RadioGroup
            className={styles.filterRadio}
            size='large'
            value={subDomain}
            onChange={changeSubdomain}
            options={subDomainList}
          />
        </div>
        <div className={styles.filterRight}>
          <Button
            variant='primary'
            disabled={!provider || phase !== 'ready'}
            onClick={() => setAddModalVisible(true)}
          >
            添加解析记录
          </Button>
          <button
            type='button'
            className={cx(
              styles.filterRefresh,
              phase !== 'ready' && styles.filterRefreshDisabled
            )}
            aria-label='刷新解析记录'
            disabled={phase !== 'ready' || inRefresh}
            onClick={onRefresh}
          >
            {inRefresh ? (
              <SpinnerIcon className='np-spin' />
            ) : (
              <RefreshIcon />
            )}
          </button>
        </div>
      </div>

      {inRefresh && (
        <div className={styles.refreshBar} role='status' aria-live='polite'>
          <SpinnerIcon className='np-spin' />
          <span>正在同步最新解析记录...</span>
        </div>
      )}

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
        <div className={cx(inRefresh && styles.listRefreshing)}>
          {originRecords.length === 0 ? (
            <EmptyState
              title='暂无解析记录'
              description='这个域名下还没有任何解析记录，添加第一条记录开始配置解析。'
              action={
                <Button
                  variant='primary'
                  onClick={() => setAddModalVisible(true)}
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
          ) : (
            renderWaterFall
          )}
        </div>
      )}

      <div
        className={cx(
          styles.multiWrapper,
          showBatchActions && styles.multiWrapperDisplay
        )}
      >
        <div className={cx(styles.multi, showBatchActions && styles.multiDisplay)}>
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
      {provider && (
        <>
          <RecordFormModal
            key={`add-${addModalVisible}`}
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
            key={`modify-${recordToEdit?.id ?? ''}-${modifyModalVisible}`}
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
