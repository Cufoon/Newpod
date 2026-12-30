import { useState } from 'react';
import cx from 'classnames';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { CloseIcon, EyeIcon, EyeOffIcon } from './icons';
import styles from './input.module.scss';

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  size?: 'default' | 'large';
  prefix?: ReactNode;
  suffix?: ReactNode;
  allowClear?: boolean;
  invalid?: boolean;
  onValueChange?: (value: string) => void;
}

export const Input: React.FC<InputProps> = ({
  size = 'default',
  prefix,
  suffix,
  allowClear = false,
  invalid = false,
  type = 'text',
  value,
  className,
  disabled,
  onValueChange,
  ...rest
}) => {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const text = value === undefined || value === null ? '' : String(value);

  return (
    <div
      className={cx(
        styles.wrapper,
        size === 'large' ? styles.large : styles.defaultSize,
        invalid && styles.invalid,
        disabled && styles.disabled,
        className
      )}
    >
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <input
        {...rest}
        type={isPassword && revealed ? 'text' : type}
        value={text}
        disabled={disabled}
        className={styles.input}
        onChange={(event) => onValueChange?.(event.target.value)}
      />
      {allowClear && text !== '' && !disabled && (
        <button
          type='button'
          tabIndex={-1}
          aria-label='清空'
          className={styles.action}
          onClick={() => onValueChange?.('')}
        >
          <CloseIcon />
        </button>
      )}
      {isPassword && (
        <button
          type='button'
          tabIndex={-1}
          aria-label={revealed ? '隐藏密码' : '显示密码'}
          className={styles.action}
          onClick={() => setRevealed((prev) => !prev)}
        >
          {revealed ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      )}
      {suffix && <span className={styles.suffix}>{suffix}</span>}
    </div>
  );
};

export interface InputNumberProps
  extends Omit<InputProps, 'type' | 'value' | 'onValueChange'> {
  value?: number | null;
  min?: number;
  max?: number;
  onValueChange?: (value: number | null) => void;
}

export const InputNumber: React.FC<InputNumberProps> = ({
  value,
  min,
  max,
  onValueChange,
  onBlur,
  ...rest
}) => {
  const clamp = (input: number): number => {
    let next = Math.trunc(input);
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    return next;
  };

  return (
    <Input
      {...rest}
      type='number'
      inputMode='numeric'
      className={cx(styles.number, rest.className)}
      value={value === null || value === undefined ? '' : String(value)}
      onValueChange={(raw) => {
        if (raw === '') {
          onValueChange?.(null);
          return;
        }
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        onValueChange?.(Math.trunc(parsed));
      }}
      onBlur={(event) => {
        if (value !== null && value !== undefined) {
          const clamped = clamp(value);
          if (clamped !== value) onValueChange?.(clamped);
        }
        onBlur?.(event);
      }}
    />
  );
};

export default Input;
