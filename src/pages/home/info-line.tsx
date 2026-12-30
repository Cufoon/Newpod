import styles from './info-line.module.scss';

import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  content: ReactNode;
}

const Index: React.FC<Props> = ({ title, content }) => {
  return (
    <div className={styles.infoLine}>
      <span className={styles.infoLineTitle}>{title}</span>
      <span className={styles.infoLineContent}>{content}</span>
    </div>
  );
};

export default Index;
