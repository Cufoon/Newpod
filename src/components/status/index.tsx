import React, { useMemo } from 'react';
import type { CSSProperties } from 'react';
import {
  CircleCheckIcon,
  CirclePauseIcon,
  CircleXIcon,
  ClockIcon
} from '$components/ui/icons';
import type { ZoneStatus } from '$dns/types';
import { normalizeZoneStatus } from '$utils/zone-status';
import styles from './index.module.scss';

interface Props {
  status: ZoneStatus | boolean | undefined;
}

const Index: React.FC<Props> = ({ status }) => {
  const result = useMemo<[string, React.JSX.Element, string]>(() => {
    switch (normalizeZoneStatus(status)) {
      case 'active':
        return [
          'hsl(142, 55%, 42%)',
          <CircleCheckIcon key='running' />,
          'Running'
        ];
      case 'paused':
        return [
          'hsl(34, 85%, 48%)',
          <CirclePauseIcon key='pause' />,
          'Pause'
        ];
      case 'pending':
        return [
          'hsl(215, 80%, 55%)',
          <ClockIcon key='pending' />,
          'Pending'
        ];
      default:
        return [
          'hsl(0, 70%, 56%)',
          <CircleXIcon key='forbidden' />,
          'Unknown'
        ];
    }
  }, [status]);

  return (
    <div
      className={styles.status}
      style={{ '--np-tone': result[0] } as CSSProperties}
    >
      <span className={styles.statusIcon}>{result[1]}</span>
      <span className={styles.statusText}>{result[2]}</span>
    </div>
  );
};

export default Index;
