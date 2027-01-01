import cx from 'classnames';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { SpinnerIcon } from './icons';
import styles from './button.module.scss';

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: 'primary' | 'default' | 'text';
  size?: 'small' | 'default' | 'large';
  danger?: boolean;
  tone?: 'warning' | 'success';
  loading?: boolean;
  block?: boolean;
  icon?: ReactNode;
  htmlType?: 'button' | 'submit' | 'reset';
}

const Button: React.FC<ButtonProps> = ({
  variant = 'default',
  size = 'default',
  danger = false,
  tone,
  loading = false,
  block = false,
  icon,
  htmlType = 'button',
  className,
  children,
  disabled,
  ...rest
}) => {
  const sizeClass = {
    small: styles.small,
    default: styles.defaultSize,
    large: styles.large
  }[size];

  return (
    <button
      {...rest}
      type={htmlType}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        styles.btn,
        styles[variant],
        sizeClass,
        danger && styles.danger,
        tone === 'warning' && styles.warning,
        tone === 'success' && styles.success,
        block && styles.block,
        loading && styles.loading,
        className
      )}
    >
      {loading ? (
        <SpinnerIcon className='np-spin' width='1em' height='1em' />
      ) : (
        icon && <span className={styles.icon}>{icon}</span>
      )}
      {children !== undefined && children !== null && <span>{children}</span>}
    </button>
  );
};

export default Button;
