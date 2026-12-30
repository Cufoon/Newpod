import cx from 'classnames';
import styles from './radio-group.module.scss';

export interface RadioOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  value?: string;
  options: RadioOption[];
  onChange?: (value: string) => void;
  size?: 'default' | 'large';
  className?: string;
}

const RadioGroup: React.FC<RadioGroupProps> = ({
  value,
  options,
  onChange,
  size = 'default',
  className
}) => (
  <div
    role='radiogroup'
    className={cx(
      styles.group,
      size === 'large' && styles.large,
      className
    )}
  >
    {options.map((option) => {
      const active = option.value === value;
      return (
        <button
          key={option.value}
          type='button'
          role='radio'
          aria-checked={active}
          disabled={option.disabled}
          className={cx(styles.item, active && styles.selected)}
          onClick={() => !option.disabled && onChange?.(option.value)}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

export default RadioGroup;
