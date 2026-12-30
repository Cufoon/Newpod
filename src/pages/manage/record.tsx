import React, { useRef, useState } from 'react';
import cx from 'classnames';
import { Button as UiButton, Modal, Popconfirm } from '$components/ui';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Button from '$components/button';
import Status from '$components/status';
import InfoLine from './info-line';
import { relativeRecordName, recordDataToText } from '$dns/record-data';
import type { ProviderCapabilities } from '$dns/capabilities';
import type { DNSRecord } from '$dns/types';
import styles from './record.module.scss';

interface Props {
  data: DNSRecord;
  zoneName: string;
  capabilities: ProviderCapabilities;
  multiAdd: (id: string) => void;
  multiDelete: (id: string) => void;
  setRecordEnabled: (id: string, enabled: boolean) => Promise<unknown>;
  setRecordProxied: (id: string, proxied: boolean) => Promise<unknown>;
  modifyRecord: (origin: DNSRecord) => Promise<unknown>;
  deleteRecord: (id: string) => Promise<unknown>;
}

const RecordLine: React.FC<Props> = ({
  data,
  zoneName,
  capabilities,
  multiAdd,
  multiDelete,
  setRecordEnabled,
  setRecordProxied,
  modifyRecord,
  deleteRecord
}) => {
  const [checked, setChecked] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runWithGuard = async (fn: () => Promise<unknown>, setLoading: (v: boolean) => void) => {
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

  return (
    <>
    <div
      className={styles.record}
      style={{ borderColor: checked ? 'rgb(22, 93, 255)' : undefined }}
    >
      <div className={styles.recordHeader}>
        <span>{hostLabel}</span>
        <span>{data.type}</span>
      </div>
      <div className={styles.recordBody}>
        <div className={styles.recordBodyValue}>
          <div className={styles.recordBodyValueWrapper}>
            <div className={styles.recordBodyValueHeader}>记录值</div>
            <div className={styles.recordBodyValueBody}>{valueText}</div>
            <div className={styles.recordBodyValueLook}>
              <div
                className={styles.recordBodyValueLookButton}
                onClick={() => setDetailVisible(true)}
              >
                查看详情
              </div>
            </div>
          </div>
        </div>
        <div className={styles.recordBodyStatus}>
          {capabilities.canToggleEnabled && (
            <div className={styles.recordBodyStatusItem}>
              <Status status={data.enabled} />
            </div>
          )}
          {capabilities.canToggleProxied && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={
                  <FontAwesomeIcon
                    style={{ fontSize: '16px' }}
                    icon={
                      data.proxied
                        ? ['fas', 'shield']
                        : ['fas', 'shield-halved']
                    }
                  />
                }
                content={`Proxy ${data.proxied ? '已代理' : '未代理'}`}
                color={
                  data.proxied ? 'hsl(120,38%,65%)' : 'hsl(39,38%,65%)'
                }
              />
            </div>
          )}
          {data.data.kind === 'mail' && data.data.priority !== 0 && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'trophy']} />}
                content={`优先级 ${data.data.priority}`}
                color={'hsl(255,38%,65%)'}
              />
            </div>
          )}
          {data.data.kind === 'caa' && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'shield']} />}
                content={`CAA ${data.data.flag} ${data.data.tag}`}
                color={'hsl(200,38%,65%)'}
              />
            </div>
          )}
          {data.data.kind === 'srv' && (
            <>
              <div className={styles.recordBodyStatusItem}>
                <InfoLine
                  icon={<FontAwesomeIcon icon={['fas', 'scale-balanced']} />}
                  content={`权重 ${data.data.weight}`}
                  color={'hsl(200,38%,65%)'}
                />
              </div>
              <div className={styles.recordBodyStatusItem}>
                <InfoLine
                  icon={<FontAwesomeIcon icon={['fas', 'plug']} />}
                  content={`端口 ${data.data.port}`}
                  color={'hsl(150,38%,65%)'}
                />
              </div>
              <div className={styles.recordBodyStatusItem}>
                <InfoLine
                  icon={<FontAwesomeIcon icon={['fas', 'trophy']} />}
                  content={`优先级 ${data.data.priority}`}
                  color={'hsl(255,38%,65%)'}
                />
              </div>
            </>
          )}
          {data.data.kind === 'svc' && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'trophy']} />}
                content={`优先级 ${data.data.priority}`}
                color={'hsl(255,38%,65%)'}
              />
            </div>
          )}
          {data.data.kind === 'ds' && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'shield']} />}
                content={`DS ${data.data.keyTag} ${data.data.algorithm} ${data.data.digestType}`}
                color={'hsl(200,38%,65%)'}
              />
            </div>
          )}
          {data.data.kind === 'tlsa' && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'shield']} />}
                content={`TLSA ${data.data.usage} ${data.data.selector} ${data.data.matchingType}`}
                color={'hsl(200,38%,65%)'}
              />
            </div>
          )}
          {data.data.kind === 'sshfp' && (
            <div className={styles.recordBodyStatusItem}>
              <InfoLine
                icon={<FontAwesomeIcon icon={['fas', 'shield']} />}
                content={`SSHFP ${data.data.algorithm} ${data.data.fpType}`}
                color={'hsl(200,38%,65%)'}
              />
            </div>
          )}
          <div className={styles.recordBodyStatusItem}>
            <InfoLine
              icon={<FontAwesomeIcon icon={['fas', 'circle-arrow-down']} />}
              content={data.ttl === 0 ? 'TTL 自动' : `${data.ttl}秒`}
              color={'hsl(255,38%,65%)'}
            />
          </div>
          <div className={styles.recordBodyStatusItem}>
            <InfoLine
              icon={<FontAwesomeIcon icon={['fas', 'clock']} />}
              content={data.updatedAt ?? '-'}
              color={'hsl(219,38%,65%)'}
            />
          </div>
        </div>
      </div>
      <div className={styles.recordFooter}>
        <div className={styles.recordFooterLeft}>
          <div
            className={styles.recordFooterCheck}
            style={{ color: checked ? 'rgb(22, 93, 255)' : undefined }}
            onClick={() => {
              if (checked) multiDelete(data.id);
              else multiAdd(data.id);
              setChecked((prev) => !prev);
            }}
          >
            <FontAwesomeIcon
              icon={checked ? ['fas', 'square-check'] : ['far', 'square']}
            />
          </div>
        </div>
        <div
          className={cx(
            styles.recordFooterRight,
            checked && styles.recordFooterRightChecked
          )}
        >
          <div className={styles.recordFooterItem}>
            <Popconfirm
              disabled={checked}
              title='删除解析记录'
              content='确定要删除吗？'
              onOk={() =>
                runWithGuard(() => deleteRecord(data.id), setDeleteLoading)
              }
            >
              <Button loading={deleteLoading} color={'hsl(0, 38%, 60%)'}>
                删除
              </Button>
            </Popconfirm>
          </div>
          {capabilities.canToggleEnabled && (
            <div className={styles.recordFooterItem}>
              <Popconfirm
                disabled={checked}
                title={data.enabled ? '暂停解析' : '继续解析'}
                content={'确定要进行此操作吗？'}
                onOk={() =>
                  runWithGuard(
                    () => setRecordEnabled(data.id, !data.enabled),
                    setStatusLoading
                  )
                }
              >
                <Button
                  loading={statusLoading}
                  color={
                    data.enabled ? 'hsl(39, 38%, 60%)' : 'hsl(120, 38%, 60%)'
                  }
                >
                  {data.enabled ? '暂停解析' : '继续解析'}
                </Button>
              </Popconfirm>
            </div>
          )}
          {capabilities.canToggleProxied && (
            <div className={styles.recordFooterItem}>
              <Popconfirm
                disabled={checked}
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
                  loading={statusLoading}
                  color={
                    data.proxied ? 'hsl(39, 38%, 60%)' : 'hsl(120, 38%, 60%)'
                  }
                >
                  {data.proxied ? '关闭代理' : '开启代理'}
                </Button>
              </Popconfirm>
            </div>
          )}
          <div className={styles.recordFooterItem}>
            <Button onClick={() => !checked && modifyRecord(data)}>修改</Button>
          </div>
        </div>
      </div>
    </div>
    <Modal
      visible={detailVisible}
      title='记录值详情'
      onCancel={() => setDetailVisible(false)}
      footer={
        <UiButton
          variant='primary'
          onClick={() => setDetailVisible(false)}
        >
          知道了
        </UiButton>
      }
    >
      <div className={styles.recordBodyValueBody}>{valueText}</div>
    </Modal>
    </>
  );
};

export default RecordLine;
