import React, { useMemo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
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
          <FontAwesomeIcon key='running' icon={['fas', 'circle-check']} />,
          'Running'
        ];
      case 'paused':
        return [
          'hsl(39, 38%, 60%)',
          <FontAwesomeIcon key='pause' icon={['fas', 'circle-pause']} />,
          'Pause'
        ];
      case 'pending':
        return [
          'hsl(219, 38%, 60%)',
          <FontAwesomeIcon key='pending' icon={['fas', 'clock']} />,
          'Pending'
        ];
      default:
        return [
          'hsl(0, 38%, 60%)',
          <FontAwesomeIcon key='forbidden' icon={['fas', 'circle-xmark']} />,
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
