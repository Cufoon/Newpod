import cx from 'classnames';
import styles from './switch.module.scss';

export interface SwitchProps {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

const Switch: React.FC<SwitchProps> = ({
  checked = false,
  onChange,
  disabled = false,
  className
}) => (
  <button
    type='button'
    role='switch'
    aria-checked={checked}
    disabled={disabled}
    className={cx(styles.switch, checked && styles.checked, className)}
    onClick={() => !disabled && onChange?.(!checked)}
  >
    <span className={styles.thumb} />
  </button>
);

export default Switch;
