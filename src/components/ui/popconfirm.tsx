import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import cx from 'classnames';
import type { ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Button from './button';
import styles from './popconfirm.module.scss';

export interface PopconfirmProps {
  title: ReactNode;
  content?: ReactNode;
  onOk?: () => void | Promise<void>;
  disabled?: boolean;
  okText?: string;
  cancelText?: string;
  children: ReactElement;
}

const Popconfirm: React.FC<PopconfirmProps> = ({
  title,
  content,
  onOk,
  disabled = false,
  okText = '确定',
  cancelText = '取消',
  children
}) => {
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setRendered(true);
  }

  useEffect(() => {
    if (open || !rendered) return;
    const timer = setTimeout(() => setRendered(false), 140);
    return () => clearTimeout(timer);
  }, [open, rendered]);

  const closing = rendered && !open;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popup = popupRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popupWidth = popup?.offsetWidth ?? 280;
    const popupHeight = popup?.offsetHeight ?? 140;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let left = rect.right - popupWidth;
    left = Math.min(Math.max(8, left), Math.max(8, viewportWidth - popupWidth - 8));
    let top = rect.bottom + 8;
    if (top + popupHeight > viewportHeight - 8 && rect.top - popupHeight - 8 > 8) {
      top = rect.top - popupHeight - 8;
    }
    setPosition({ left, top });
  }, []);

  useLayoutEffect(() => {
    if (!rendered) return;
    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(frame);
  }, [rendered, updatePosition]);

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
      if (event.key === 'Escape') setOpen(false);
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

  return (
    <>
      <span
        ref={triggerRef}
        className={styles.trigger}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
      >
        {children}
      </span>
      {rendered &&
        !disabled &&
        createPortal(
          <div
            ref={popupRef}
            className={cx(styles.popup, closing && styles.popupClosing)}
            style={{ left: position.left, top: position.top }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.title}>{title}</div>
            {content && <div className={styles.content}>{content}</div>}
            <div className={styles.actions}>
              <Button size='small' onClick={() => setOpen(false)}>
                {cancelText}
              </Button>
              <Button
                size='small'
                variant='primary'
                onClick={() => {
                  setOpen(false);
                  void onOk?.();
                }}
              >
                {okText}
              </Button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default Popconfirm;
