import React from 'react';
import { createRoot, type Root } from 'react-dom/client';

type ToastType = 'info' | 'success' | 'error' | 'warning' | 'loading';

interface ToastItem {
  id: number;
  type: ToastType;
  content: React.ReactNode;
  closing?: boolean;
}

const ICONS: Record<ToastType, React.ReactNode> = {
  success: (
    <svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round'>
      <polyline points='4 12.5 9.5 18 20 6.5' />
    </svg>
  ),
  error: (
    <svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' strokeWidth='2.4' strokeLinecap='round'>
      <line x1='6' y1='6' x2='18' y2='18' />
      <line x1='18' y1='6' x2='6' y2='18' />
    </svg>
  ),
  warning: (
    <svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round'>
      <line x1='12' y1='4' x2='12' y2='14' />
      <circle cx='12' cy='19' r='1.2' fill='currentColor' stroke='none' />
    </svg>
  ),
  info: (
    <svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round'>
      <circle cx='12' cy='12' r='9' />
      <line x1='12' y1='11' x2='12' y2='16' />
      <circle cx='12' cy='7.6' r='1.2' fill='currentColor' stroke='none' />
    </svg>
  ),
  loading: <span className='np-toast-spinner' />
};

const ToastView: React.FC<{ list: ToastItem[] }> = ({ list }) => (
  <div className='np-toast-stack' role='status' aria-live='polite'>
    {list.map((item) => (
      <div
        key={item.id}
        className={[
          'np-toast',
          `np-toast-${item.type}`,
          item.closing ? 'np-toast-closing' : ''
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span key={item.type} className='np-toast-icon'>
          {ICONS[item.type]}
        </span>
        <span className='np-toast-content'>{item.content}</span>
      </div>
    ))}
  </div>
);

export interface ToastHandle {
  /** 手动关闭当前提示 */
  close: () => void;
  /** 原地更新提示类型与内容，不产生新的提示条 */
  update: (
    type: ToastType,
    content: React.ReactNode,
    duration?: number
  ) => void;
  success: (content: React.ReactNode, duration?: number) => void;
  error: (content: React.ReactNode, duration?: number) => void;
  warning: (content: React.ReactNode, duration?: number) => void;
  info: (content: React.ReactNode, duration?: number) => void;
}

let root: Root | null = null;
let items: ToastItem[] = [];
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const exitTimers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

const ensureRoot = (): Root => {
  if (root) return root;
  const host = document.createElement('div');
  host.className = 'np-toast-host';
  (document.getElementById('global-message') || document.body).appendChild(host);
  root = createRoot(host);
  return root;
};

const render = () => {
  ensureRoot().render(<ToastView list={items} />);
};

const clearCloseTimer = (id: number) => {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
};

const scheduleClose = (id: number, duration: number) => {
  clearCloseTimer(id);
  if (duration > 0) {
    timers.set(
      id,
      setTimeout(() => closeItem(id), duration)
    );
  }
};

function closeItem(id: number) {
  clearCloseTimer(id);
  if (exitTimers.has(id)) return;
  if (!items.some((item) => item.id === id)) return;
  items = items.map((item) =>
    item.id === id ? { ...item, closing: true } : item
  );
  render();
  exitTimers.set(
    id,
    setTimeout(() => {
      exitTimers.delete(id);
      items = items.filter((item) => item.id !== id);
      render();
    }, 170)
  );
}

const push = (
  type: ToastType,
  content: React.ReactNode,
  duration: number
): ToastHandle => {
  const id = nextId;
  nextId += 1;
  items = [...items, { id, type, content }];
  render();
  scheduleClose(id, duration);

  const update = (
    nextType: ToastType,
    nextContent: React.ReactNode,
    nextDuration = 2000
  ) => {
    const target = items.find((item) => item.id === id);
    if (!target || target.closing) return;
    items = items.map((item) =>
      item.id === id
        ? { ...item, type: nextType, content: nextContent }
        : item
    );
    render();
    scheduleClose(id, nextDuration);
  };

  return {
    close: () => closeItem(id),
    update,
    success: (nextContent, nextDuration = 2000) =>
      update('success', nextContent, nextDuration),
    error: (nextContent, nextDuration = 2000) =>
      update('error', nextContent, nextDuration),
    warning: (nextContent, nextDuration = 2000) =>
      update('warning', nextContent, nextDuration),
    info: (nextContent, nextDuration = 2000) =>
      update('info', nextContent, nextDuration)
  };
};

export const GlobalMessage = {
  success(content: React.ReactNode, duration = 2000) {
    return push('success', content, duration);
  },
  error(content: React.ReactNode, duration = 2000) {
    return push('error', content, duration);
  },
  info(content: React.ReactNode, duration = 2000) {
    return push('info', content, duration);
  },
  warning(content: React.ReactNode, duration = 2000) {
    return push('warning', content, duration);
  },
  loading(content: React.ReactNode, duration = 60000) {
    return push('loading', content, duration);
  }
};

class MessageLoading {
  private closer: (() => void) | undefined;
  private timerId: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly delay: number) {}

  private clearTimer() {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = undefined;
    }
  }

  private closeCloser() {
    this.closer?.();
    this.closer = undefined;
  }

  loading(content = '加载中') {
    this.clearTimer();
    this.closeCloser();
    this.timerId = setTimeout(() => {
      this.closer = GlobalMessage.loading(content, 60000).close;
    }, this.delay);
  }

  hide() {
    this.clearTimer();
    this.closeCloser();
  }

  success(content: string) {
    this.hide();
    GlobalMessage.success(content);
  }

  error(content: string) {
    this.hide();
    GlobalMessage.error(content);
  }

  info(content: string) {
    this.hide();
    GlobalMessage.info(content);
  }
}

export const createMessageLoading = (delay = 1000) => {
  const normalized = delay < 20 ? 20 : delay;
  return new MessageLoading(normalized);
};
