import React, { useMemo } from 'react';
import type { CSSProperties } from 'react';
import type { ZoneStatus } from '$dns/types';
import { normalizeZoneStatus } from '$utils/zone-status';
import styles from './index.module.scss';

interface Props {
  status: ZoneStatus | boolean | undefined;
}

const STATUS_META: Record<ZoneStatus, [string, string]> = {
  active: ['var(--np-success)', '正常'],
  paused: ['var(--np-warning)', '已暂停'],
  pending: ['var(--np-text-muted)', '待生效'],
  unknown: ['var(--np-danger)', '未知']
};

const Index: React.FC<Props> = ({ status }) => {
  const [tone, text] = useMemo(() => {
    const key = normalizeZoneStatus(status);
    return STATUS_META[key] ?? STATUS_META.unknown;
  }, [status]);

  return (
    <span
      className={styles.status}
      style={{ '--np-tone': tone } as CSSProperties}
    >
      <i className={styles.statusDot} />
      {text}
    </span>
  );
};

export default Index;
