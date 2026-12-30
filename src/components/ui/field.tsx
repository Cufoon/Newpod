import type { ReactNode } from 'react';
import cx from 'classnames';
import styles from './field.module.scss';

export interface FieldProps {
  label?: ReactNode;
  required?: boolean;
  error?: string;
  help?: ReactNode;
  layout?: 'vertical' | 'horizontal';
  className?: string;
  children: ReactNode;
}

const Field: React.FC<FieldProps> = ({
  label,
  required = false,
  error,
  help,
  layout = 'vertical',
  className,
  children
}) => (
  <div className={cx(styles.field, styles[layout], className)}>
    {label !== undefined && label !== null && (
      <label className={cx(styles.label, required && styles.required)}>
        {label}
      </label>
    )}
    <div className={styles.control}>
      {children}
      {error ? (
        <div className={styles.error} role='alert'>
          {error}
        </div>
      ) : (
        help && <div className={styles.help}>{help}</div>
      )}
    </div>
  </div>
);

export default Field;
