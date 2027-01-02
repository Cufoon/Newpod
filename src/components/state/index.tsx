import type { CSSProperties, ReactNode } from 'react';
import cx from 'classnames';
import {
  AlertIcon,
  GlobeIcon,
  InboxIcon,
  SearchIcon,
  SpinnerIcon
} from '$components/ui/icons';
import styles from './index.module.scss';

interface StatePanelProps {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  tone?: 'default' | 'error';
  className?: string;
}

export const StatePanel: React.FC<StatePanelProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  tone = 'default',
  className
}) => (
  <div
    className={cx(
      styles.panel,
      compact && styles.panelCompact,
      tone === 'error' && styles.panelError,
      className
    )}
  >
    <div className={styles.panelIcon}>{icon}</div>
    <div className={styles.panelTitle}>{title}</div>
    {description && <div className={styles.panelDescription}>{description}</div>}
    {action && <div className={styles.panelAction}>{action}</div>}
  </div>
);

interface EmptyStateProps {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  variant?: 'default' | 'domain' | 'search';
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = '暂无内容',
  description,
  action,
  variant = 'default',
  compact = false,
  className
}) => {
  const icon =
    variant === 'domain' ? (
      <GlobeIcon />
    ) : variant === 'search' ? (
      <SearchIcon />
    ) : (
      <InboxIcon />
    );
  return (
    <StatePanel
      icon={icon}
      title={title}
      description={description}
      action={action}
      compact={compact}
      className={className}
    />
  );
};

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryText?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = '加载失败',
  message,
  onRetry,
  retryText = '重新加载',
  action,
  compact = false,
  className
}) => (
  <StatePanel
    icon={<AlertIcon />}
    title={title}
    description={message || '请检查网络或凭证后重试'}
    action={
      action ??
      (onRetry && (
        <button type='button' className={styles.retryButton} onClick={onRetry}>
          {retryText}
        </button>
      ))
    }
    compact={compact}
    tone='error'
    className={className}
  />
);

interface LoadingStateProps {
  text?: string;
  fullscreen?: boolean;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  text = '加载中...',
  fullscreen = false,
  className
}) => (
  <div
    className={cx(
      styles.loading,
      fullscreen && styles.loadingFullscreen,
      className
    )}
    role='status'
    aria-live='polite'
    aria-busy='true'
  >
    <SpinnerIcon className={cx('np-spin', styles.loadingIcon)} />
    <span>{text}</span>
  </div>
);

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
  style?: CSSProperties;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width,
  height,
  radius,
  className,
  style: extraStyle
}) => {
  const style: CSSProperties = { ...extraStyle };
  if (width !== undefined) style.width = width;
  if (height !== undefined) style.height = height;
  if (radius !== undefined) style.borderRadius = radius;
  return <span className={cx(styles.skeleton, className)} style={style} />;
};

export const ZoneCardSkeleton: React.FC = () => (
  <div className={styles.zoneCard} aria-hidden='true'>
    <div className={styles.zoneCardTop}>
      <Skeleton width={34} height={34} radius='var(--np-radius-sm)' />
      <Skeleton width='48%' height={18} />
      <Skeleton width={46} height={22} radius={999} style={{ marginLeft: 'auto' }} />
    </div>
    <div className={styles.zoneCardMeta}>
      <Skeleton width={82} height={20} radius={5} />
      <Skeleton width={90} height={12} />
    </div>
    <div className={styles.zoneCardNote}>
      <Skeleton width='56%' height={12} />
    </div>
    <div className={styles.zoneCardFooter}>
      <Skeleton width='42%' height={12} />
      <Skeleton width={66} height={12} />
    </div>
  </div>
);

export const RecordTableSkeleton: React.FC<{ rows?: number }> = ({
  rows = 7
}) => (
  <div className={styles.recordTable} aria-hidden='true'>
    {Array.from({ length: rows }, (_, index) => (
      <div className={styles.recordTableRow} key={index}>
        <Skeleton width={15} height={15} radius={4} />
        <Skeleton width={12} height={14} />
        <Skeleton width={40} height={20} radius={5} />
        <Skeleton width={index % 3 === 0 ? '32%' : '24%'} height={13} />
        <Skeleton width={54} height={12} />
        <Skeleton width={58} height={22} radius={999} />
        <Skeleton width={96} height={22} radius={6} style={{ marginLeft: 'auto' }} />
      </div>
    ))}
  </div>
);

export const RecordCardSkeleton: React.FC = () => (
  <div className={styles.recordCard} aria-hidden='true'>
    <div className={styles.recordCardHeader}>
      <Skeleton width='55%' height={16} />
      <Skeleton width={32} height={18} radius={6} />
    </div>
    <div className={styles.recordCardValue}>
      <Skeleton width={56} height={12} />
      <Skeleton height={38} radius='var(--np-radius-sm)' />
    </div>
    <div className={styles.recordCardChips}>
      <Skeleton width={66} height={22} radius={999} />
      <Skeleton width={84} height={22} radius={999} />
      <Skeleton width={58} height={22} radius={999} />
    </div>
    <div className={styles.recordCardFooter}>
      <Skeleton width={22} height={22} radius={6} />
      <div className={styles.recordCardActions}>
        <Skeleton width={52} height={26} radius={6} />
        <Skeleton width={68} height={26} radius={6} />
      </div>
    </div>
  </div>
);
