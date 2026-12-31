import type { CSSProperties } from 'react';
import styles from './info-line.module.scss';

interface Props {
  icon: string | number | React.JSX.Element;
  content: string | number | React.JSX.Element;
  color: string;
}

const Index: React.FC<Props> = ({ icon, content, color }) => {
  return (
    <div
      className={styles.infoLine}
      style={{ '--np-tone': color } as CSSProperties}
    >
      <span className={styles.infoLineIcon}>{icon}</span>
      <span className={styles.infoLineText}>{content}</span>
    </div>
  );
};

export default Index;
