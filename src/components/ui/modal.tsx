import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import cx from 'classnames';
import Button from './button';
import styles from './modal.module.scss';

export interface ModalProps {
  visible: boolean;
  title?: ReactNode;
  children?: ReactNode;
  onCancel?: () => void;
  onOk?: () => void;
  okText?: string;
  cancelText?: string;
  confirmLoading?: boolean;
  footer?: ReactNode | null;
  width?: number | string;
  className?: string;
  bodyClassName?: string;
  maskClosable?: boolean;
}

const Modal: React.FC<ModalProps> = ({
  visible,
  title,
  children,
  onCancel,
  onOk,
  okText = '确定',
  cancelText = '取消',
  confirmLoading = false,
  footer,
  width,
  className,
  bodyClassName,
  maskClosable = true
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCancelRef = useRef(onCancel);
  const loadingRef = useRef(confirmLoading);
  const [rendered, setRendered] = useState(visible);
  const [prevVisible, setPrevVisible] = useState(visible);

  // 打开时立即挂载以播放入场动画；关闭时保留挂载直到退出动画结束
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) setRendered(true);
  }

  useEffect(() => {
    onCancelRef.current = onCancel;
    loadingRef.current = confirmLoading;
  });

  useEffect(() => {
    if (visible || !rendered) return;
    const timer = setTimeout(() => setRendered(false), 170);
    return () => clearTimeout(timer);
  }, [visible, rendered]);

  const closing = rendered && !visible;

  useEffect(() => {
    if (!rendered) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loadingRef.current && !closing) {
        onCancelRef.current?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [rendered, closing]);

  useEffect(() => {
    if (!rendered) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previous;
    };
  }, [rendered]);

  if (!rendered) return null;

  const defaultFooter = (
    <>
      <Button onClick={onCancel} disabled={confirmLoading}>
        {cancelText}
      </Button>
      <Button variant='primary' loading={confirmLoading} onClick={onOk}>
        {okText}
      </Button>
    </>
  );

  return createPortal(
    <div
      className={cx(styles.mask, closing && styles.maskClosing)}
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          maskClosable &&
          !confirmLoading &&
          !closing
        ) {
          onCancel?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        role='dialog'
        aria-modal='true'
        tabIndex={-1}
        className={cx(styles.modal, closing && styles.modalClosing, className)}
        style={width !== undefined ? { width } : undefined}
      >
        {title !== undefined && title !== null && (
          <div className={styles.header}>
            <div className={styles.title}>{title}</div>
          </div>
        )}
        <div className={cx(styles.body, bodyClassName)}>{children}</div>
        {footer !== null && (
          <div className={styles.footer}>
            {footer === undefined ? defaultFooter : footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
