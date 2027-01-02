import React, { useEffect, useRef, useState } from 'react';
import cx from 'classnames';
import {
  Button,
  Popconfirm,
  ShieldIcon,
  SpinnerIcon
} from '$components/ui';
import Status from '$components/status';
import type { ProviderCapabilities } from '$dns/capabilities';
import { relativeRecordName, recordDataToText } from '$dns/record-data';
import type { DNSRecord, RecordType } from '$dns/types';
import styles from './record-table.module.scss';

const TYPE_CLASS: Partial<Record<RecordType, string>> = {
  A: styles.typeA,
  AAAA: styles.typeA,
  CNAME: styles.typeCname,
  MX: styles.typeMx,
  TXT: styles.typeTxt,
  NS: styles.typeNs,
  CAA: styles.typeCaa,
  SRV: styles.typeNs,
  HTTPS: styles.typeNs,
  SVCB: styles.typeNs
};

interface Props {
  data: DNSRecord;
  zoneName: string;
  capabilities: ProviderCapabilities;
  checked: boolean;
  onToggleCheck: () => void;
  setRecordEnabled: (id: string, enabled: boolean) => Promise<unknown>;
  setRecordProxied: (id: string, proxied: boolean) => Promise<unknown>;
  modifyRecord: (origin: DNSRecord) => Promise<unknown>;
  deleteRecord: (id: string) => Promise<unknown>;
  showDetail: (value: string) => void;
}

const RecordTableRow: React.FC<Props> = ({
  data,
  zoneName,
  capabilities,
  checked,
  onToggleCheck,
  setRecordEnabled,
  setRecordProxied,
  modifyRecord,
  deleteRecord,
  showDetail
}) => {
  const [statusLoading, setStatusLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    []
  );

  const runWithGuard = async (
    fn: () => Promise<unknown>,
    setLoading: (v: boolean) => void
  ) => {
    if (timerRef.current !== null) return;
    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try {
        await fn();
      } finally {
        timerRef.current = null;
        setLoading(false);
      }
    }, 20);
  };

  const valueText = recordDataToText(data.data);
  const hostLabel = relativeRecordName(data.name, zoneName);
  const busy = statusLoading || deleteLoading;

  return (
    <tr className={cx(styles.row, checked && styles.rowChecked, busy && styles.rowBusy)}>
        <td className={styles.checkCell}>
          <button
            type='button'
            className={cx(styles.check, checked && styles.checkOn)}
            aria-label={`${checked ? '取消选择' : '选择'} ${hostLabel} ${data.type}`}
            aria-pressed={checked}
            onClick={onToggleCheck}
          >
            {checked && <span className={styles.checkMark} />}
          </button>
        </td>
        <td className={styles.hostCell} title={data.name}>
          {hostLabel}
          {busy && <SpinnerIcon className={cx('np-spin', styles.spinner)} />}
        </td>
        <td>
          <span
            className={cx(styles.typeBadge, TYPE_CLASS[data.type] ?? styles.typeDefault)}
          >
            {data.type}
          </span>
        </td>
        <td className={styles.valueCell}>
          <button
            type='button'
            className={styles.valueButton}
            title={valueText}
            onClick={() => showDetail(valueText)}
          >
            {valueText}
          </button>
        </td>
        <td className={styles.ttlCell}>
          {data.ttl === 0 ? '自动' : `${data.ttl}秒`}
        </td>
        <td className={styles.statusCell}>
          <div className={styles.statusGroup}>
            <Status status={data.enabled} />
            {capabilities.canToggleProxied && data.proxied && (
              <span className={styles.proxyTag}>
                <ShieldIcon />
                已代理
              </span>
            )}
          </div>
        </td>
        <td className={styles.opsCell}>
          <div className={styles.ops}>
            <Popconfirm
              disabled={checked || busy}
              title='删除解析记录'
              content='确定要删除吗？'
              onOk={() =>
                runWithGuard(() => deleteRecord(data.id), setDeleteLoading)
              }
            >
              <Button size='small' danger loading={deleteLoading}>
                删除
              </Button>
            </Popconfirm>
            {capabilities.canToggleEnabled && (
              <Popconfirm
                disabled={checked || busy}
                title={data.enabled ? '暂停解析' : '继续解析'}
                content='确定要进行此操作吗？'
                onOk={() =>
                  runWithGuard(
                    () => setRecordEnabled(data.id, !data.enabled),
                    setStatusLoading
                  )
                }
              >
                <Button
                  size='small'
                  tone={data.enabled ? 'warning' : 'success'}
                  loading={statusLoading}
                >
                  {data.enabled ? '暂停' : '恢复'}
                </Button>
              </Popconfirm>
            )}
            {capabilities.canToggleProxied && (
              <Popconfirm
                disabled={checked || busy}
                title={data.proxied ? '关闭代理' : '开启代理'}
                content={
                  data.proxied
                    ? '关闭后流量将直接解析到源站，确定吗？'
                    : '开启后流量将经过 CDN 代理，确定吗？'
                }
                onOk={() =>
                  runWithGuard(
                    () => setRecordProxied(data.id, !data.proxied),
                    setStatusLoading
                  )
                }
              >
                <Button
                  size='small'
                  tone={data.proxied ? 'warning' : 'success'}
                  loading={statusLoading}
                >
                  {data.proxied ? '关代理' : '开代理'}
                </Button>
              </Popconfirm>
            )}
            <Button
              size='small'
              disabled={checked || busy}
              onClick={() => modifyRecord(data)}
            >
              修改
            </Button>
          </div>
        </td>
      </tr>
  );
};

export default RecordTableRow;
