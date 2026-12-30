import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import cx from 'classnames';
import { CheckIcon, ChevronDownIcon } from './icons';
import styles from './select.module.scss';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  value?: string;
  options: SelectOption[];
  onChange?: (value: string) => void;
  placeholder?: string;
  size?: 'small' | 'default';
  allowCreate?: boolean;
  disabled?: boolean;
  className?: string;
}

const Select: React.FC<SelectProps> = ({
  value,
  options,
  onChange,
  placeholder = '请选择',
  size = 'default',
  allowCreate = false,
  disabled = false,
  className
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState({ left: 0, top: 0, width: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = options.find((option) => option.value === value);
  const display = selected?.label ?? (value || '');

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popup = popupRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 160);
    const height = popup?.offsetHeight ?? 260;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, viewportWidth - width - 8)
    );
    let top = rect.bottom + 6;
    if (top + height > viewportHeight - 8 && rect.top - height - 6 > 8) {
      top = rect.top - height - 6;
    }
    setPosition({ left, top, width });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(frame);
  }, [open, updatePosition, query, options.length]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => updatePosition();
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || !allowCreate) return;
    const timer = setTimeout(() => searchRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [open, allowCreate]);

  const trimmed = query.trim();
  const filtered = trimmed
    ? options.filter((option) =>
        option.label.toLowerCase().includes(trimmed.toLowerCase())
      )
    : options;
  const canCreate =
    allowCreate &&
    trimmed !== '' &&
    !options.some((option) => option.value === trimmed);

  const choose = (next: string) => {
    setOpen(false);
    if (next !== value) onChange?.(next);
  };

  const popup =
    open && !disabled
      ? createPortal(
          <div
            ref={popupRef}
            className={styles.popup}
            style={{
              left: position.left,
              top: position.top,
              width: position.width
            }}
          >
            {allowCreate && (
              <input
                ref={searchRef}
                className={styles.search}
                value={query}
                placeholder='输入或选择'
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (canCreate) choose(trimmed);
                    else if (filtered[0]) choose(filtered[0].value);
                  }
                }}
              />
            )}
            <div className={styles.list} role='listbox'>
              {canCreate && (
                <div
                  role='option'
                  aria-selected={false}
                  className={cx(styles.option, styles.optionCreate)}
                  onClick={() => choose(trimmed)}
                >
                  <span>使用 “{trimmed}”</span>
                </div>
              )}
              {filtered.map((option) => {
                const active = option.value === value;
                return (
                  <div
                    key={option.value}
                    role='option'
                    aria-selected={active}
                    className={cx(
                      styles.option,
                      active && styles.optionSelected
                    )}
                    onClick={() => choose(option.value)}
                  >
                    <span>{option.label}</span>
                    {active && (
                      <CheckIcon className={styles.check} />
                    )}
                  </div>
                );
              })}
              {filtered.length === 0 && !canCreate && (
                <div className={styles.empty}>没有可选项</div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        type='button'
        disabled={disabled}
        aria-haspopup='listbox'
        aria-expanded={open}
        className={cx(
          styles.trigger,
          size === 'small' ? styles.small : styles.defaultSize,
          open && styles.open
        )}
        onClick={() => {
          if (disabled) return;
          if (!open && allowCreate) setQuery('');
          setOpen((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter') {
            event.preventDefault();
            if (!open) setOpen(true);
          }
        }}
      >
        <span className={cx(styles.value, !display && styles.placeholder)}>
          {display || placeholder}
        </span>
        <span className={cx(styles.arrow, open && styles.arrowOpen)}>
          <ChevronDownIcon />
        </span>
      </button>
      {popup}
    </div>
  );
};

export default Select;
