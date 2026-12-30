import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Radio } from '@arco-design/web-react';
import { IconLoading, IconRefresh } from '@arco-design/web-react/icon';
import cx from 'classnames';
import ButtonMine from '$components/button';
import WaterFall from '$components/waterfall';
import { getCurrentProvider } from '$dns/account';
import type { DNSProvider } from '$dns/provider';
import type { CreateRecordInput, DNSRecord } from '$dns/types';
import { GlobalMessage } from '$utils/message';
import useKeepOrderSet from '$hooks/useKeepOrderSet';
import RecordLine from './record';
import RecordFormModal from './record-form';
import {
  buildSubDomainOptions,
  filterRecordsBySubDomain,
  recordListSorter
} from './util';
import styles from './index.module.scss';

const ManagePage: React.FC = () => {
  const navigate = useNavigate();
  const { zoneId: rawZoneId } = useParams();
  const zoneId = rawZoneId ? decodeURIComponent(rawZoneId) : '';
  const [searchQuery, setSearchQuery] = useSearchParams();
  const [subDomain, setSubDomain] = useState(searchQuery.get('subDomain') || '');
  const [provider, setProvider] = useState<DNSProvider | null>(null);
  const [zoneName, setZoneName] = useState(zoneId);
  const [defaultTTL, setDefaultTTL] = useState<number | undefined>();
  const [originRecords, setOriginRecords] = useState<DNSRecord[]>([]);
  const [init, setInit] = useState(false);

  const loadRecords = useCallback(async () => {
    if (!provider || !zoneId) return;
    const res = await provider.listRecords(zoneId);
    if (!res.ok) {
      GlobalMessage.error(`加载失败: ${res.error.message}`);
      return false;
    }
    setOriginRecords(res.data.sort(recordListSorter));
    setInit(true);
    return true;
  }, [provider, zoneId]);

  useEffect(() => {
    let living = true;
    (async () => {
      const p = await getCurrentProvider();
      if (!p) {
        navigate('/setting', { replace: true });
        return;
      }
      setProvider(p);
      const zoneRes = await p.listZones();
      if (!living) return;
      if (zoneRes.ok) {
        const zone = zoneRes.data.find((item) => item.id === zoneId);
        if (zone) {
          setZoneName(zone.name);
          setDefaultTTL(zone.defaultTTL);
        }
      }
      const recRes = await p.listRecords(zoneId);
      if (!living) return;
      if (!recRes.ok) {
        GlobalMessage.error(`加载失败: ${recRes.error.message}`);
        return;
      }
      setOriginRecords(recRes.data.sort(recordListSorter));
      setInit(true);
    })();
    return () => {
      living = false;
    };
  }, [zoneId, navigate]);

  const recordList = useMemo(
    () => filterRecordsBySubDomain(originRecords, zoneName, subDomain),
    [originRecords, zoneName, subDomain]
  );

  const subDomainList = useMemo(
    () => buildSubDomainOptions(originRecords, zoneName),
    [originRecords, zoneName]
  );

  const [inRefresh, setInRefresh] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRefresh = () => {
    if (timerRef.current !== null) return;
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

  const showError = (res: { ok: false; error: { message: string } }, action: string) =>
    GlobalMessage.error(`${action}失败: ${res.error.message}`);

  const setRecordEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      if (!provider) return;
      const res = await provider.updateRecord(zoneId, id, { enabled });
      if (!res.ok) {
        showError(res, enabled ? '继续解析' : '暂停解析');
        return;
      }
      await loadRecords();
      GlobalMessage.success('状态修改成功');
    },
    [provider, zoneId, loadRecords]
  );

  const setRecordProxied = useCallback(
    async (id: string, proxied: boolean) => {
      if (!provider) return;
      const res = await provider.updateRecord(zoneId, id, { proxied });
      if (!res.ok) {
        showError(res, proxied ? '开启代理' : '关闭代理');
        return;
      }
      await loadRecords();
      GlobalMessage.success('代理设置成功');
    },
    [provider, zoneId, loadRecords]
  );

  const deleteRecord = useCallback(
    async (id: string) => {
      if (!provider) return;
      const res = await provider.deleteRecord(zoneId, id);
      if (!res.ok) {
        showError(res, '删除');
        return;
      }
      await loadRecords();
      GlobalMessage.success('删除成功');
    },
    [provider, zoneId, loadRecords]
  );

  const [
    multiSelectedId,
    isMultiMode,
    { insert: multiAdd, delete: multiDelete, clear: clearMultiSelectedId }
  ] = useKeepOrderSet<string>();

  const [multiLoading, setMultiLoading] = useState<string>('');

  const runBatch = async (
    key: string,
    action: (id: string) => Promise<void>,
    successText: string
  ) => {
    setMultiLoading(key);
    for (const id of multiSelectedId) {
      await action(id);
    }
    clearMultiSelectedId();
    setMultiLoading('');
    await loadRecords();
    GlobalMessage.success(successText);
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
        showError(res, '添加');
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
        showError(res, '修改');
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
          capabilities={provider?.capabilities ?? {
            supportedRecordTypes: [],
            canToggleEnabled: false,
            canToggleProxied: false,
            supportsRecordLine: false,
            supportsZoneRemark: false
          }}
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
      provider,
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

  const capabilities = provider?.capabilities;
  const showBatchActions = isMultiMode && capabilities;

  return (
    <div className={styles.container}>
      <div className={styles.filterBar}>
        <div className={styles.filterLeft}>
          <Radio.Group
            className={styles.filterRadio}
            size='large'
            type='button'
            value={subDomain}
            onChange={changeSubdomain}
            options={subDomainList}
          />
        </div>
        <div className={styles.filterRight}>
          <Button
            type='primary'
            disabled={!provider}
            onClick={() => setAddModalVisible(true)}
          >
            添加解析记录
          </Button>
          <div className={styles.filterRefresh} onClick={onRefresh}>
            {(inRefresh && <IconLoading />) || <IconRefresh />}
          </div>
        </div>
      </div>
      {init ? renderWaterFall : null}
      <div
        className={cx(
          styles.multiWrapper,
          showBatchActions && styles.multiWrapperDisplay
        )}
      >
        <div className={cx(styles.multi, showBatchActions && styles.multiDisplay)}>
          <div className={styles.multiItem}>
            <ButtonMine
              loading={multiLoading === 'delete'}
              color={'hsl(0, 38%, 60%)'}
              onClick={() => runBatch('delete', deleteRecord, '批量删除成功')}
            >
              删除
            </ButtonMine>
          </div>
          {capabilities?.canToggleEnabled && (
            <>
              <div className={styles.multiItem}>
                <ButtonMine
                  loading={multiLoading === 'disable'}
                  color={'hsl(39, 38%, 60%)'}
                  onClick={() =>
                    runBatch(
                      'disable',
                      (id) => setRecordEnabled(id, false),
                      '批量暂停成功'
                    )
                  }
                >
                  暂停解析
                </ButtonMine>
              </div>
              <div className={styles.multiItem}>
                <ButtonMine
                  loading={multiLoading === 'enable'}
                  color={'hsl(120, 38%, 60%)'}
                  onClick={() =>
                    runBatch(
                      'enable',
                      (id) => setRecordEnabled(id, true),
                      '批量恢复成功'
                    )
                  }
                >
                  继续解析
                </ButtonMine>
              </div>
            </>
          )}
          {capabilities?.canToggleProxied && (
            <>
              <div className={styles.multiItem}>
                <ButtonMine
                  loading={multiLoading === 'unproxy'}
                  color={'hsl(39, 38%, 60%)'}
                  onClick={() =>
                    runBatch(
                      'unproxy',
                      (id) => setRecordProxied(id, false),
                      '批量关闭代理成功'
                    )
                  }
                >
                  关闭代理
                </ButtonMine>
              </div>
              <div className={styles.multiItem}>
                <ButtonMine
                  loading={multiLoading === 'proxy'}
                  color={'hsl(120, 38%, 60%)'}
                  onClick={() =>
                    runBatch(
                      'proxy',
                      (id) => setRecordProxied(id, true),
                      '批量开启代理成功'
                    )
                  }
                >
                  开启代理
                </ButtonMine>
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
            capabilities={provider.capabilities}
            initialHost={subDomain === '@' || subDomain === '' ? '@' : subDomain}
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
            capabilities={provider.capabilities}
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
