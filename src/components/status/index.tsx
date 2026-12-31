import React, { useMemo } from 'react';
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
          'hsl(120, 38%, 60%)',
          <CircleCheckIcon key='running' />,
          'Running'
        ];
      case 'paused':
        return [
          'hsl(39, 38%, 60%)',
          <CirclePauseIcon key='pause' />,
          'Pause'
        ];
      case 'pending':
        return [
          'hsl(219, 38%, 60%)',
          <ClockIcon key='pending' />,
          'Pending'
        ];
      default:
        return [
          'hsl(0, 38%, 60%)',
          <CircleXIcon key='forbidden' />,
          'Unknown'
        ];
    }
  }, [status]);

  return (
    <div className={styles.status} style={{ borderColor: result[0] }}>
      <span className={styles.statusIcon} style={{ background: result[0] }}>
        {result[1]}
      </span>
      <span className={styles.statusText} style={{ color: result[0] }}>
        {result[2]}
      </span>
    </div>
  );
};

export default Index;
