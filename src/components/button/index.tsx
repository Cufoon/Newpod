import type { MouseEventHandler, ReactNode } from 'react';
import { SpinnerIcon } from '$components/ui/icons';

import styles from './index.module.scss';

interface Props {
  color?: string;
  children?: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  loading?: boolean;
}

const Index: React.FC<Props> = ({
  color = 'rgb(22, 93, 255)',
  children,
  onClick,
  loading = false
}) => {
  const click: MouseEventHandler<HTMLButtonElement> = (event) => {
    if (loading) {
      return;
    }
    onClick?.(event);
  };

  return (
    <button
      type='button'
      onClick={click}
      className={styles.wrapper}
      style={{ color: color, borderColor: color }}
      disabled={loading}
      aria-busy={loading || undefined}
    >
      {loading && <SpinnerIcon className={styles.rotateIcon} />}
      {children}
    </button>
  );
};

export default Index;
