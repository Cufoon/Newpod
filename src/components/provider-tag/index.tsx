import React from 'react';
import cx from 'classnames';
import type { ProviderId } from '$dns/types';
import styles from './index.module.scss';

type Tone = 'cloudflare' | 'dnspod' | 'default';

const toneOf = (providerId: ProviderId, name?: string): Tone => {
  const key = `${providerId} ${name ?? ''}`.toLowerCase();
  if (key.includes('cloudflare')) return 'cloudflare';
  if (key.includes('dnspod')) return 'dnspod';
  return 'default';
};

const TONE_CLASS: Record<Tone, string> = {
  cloudflare: styles.toneCloudflare,
  dnspod: styles.toneDnspod,
  default: styles.toneDefault
};

interface ProviderDotProps {
  providerId: ProviderId;
  name?: string;
  className?: string;
}

export const ProviderDot: React.FC<ProviderDotProps> = ({
  providerId,
  name,
  className
}) => (
  <i
    className={cx(styles.dot, TONE_CLASS[toneOf(providerId, name)], className)}
    aria-hidden='true'
  />
);

interface ProviderTagProps extends ProviderDotProps {
  label: string;
}

export const ProviderTag: React.FC<ProviderTagProps> = ({
  providerId,
  name,
  label,
  className
}) => {
  const tone = toneOf(providerId, name);
  return (
    <span className={cx(styles.tag, TONE_CLASS[tone], className)}>
      <i className={cx(styles.dot, TONE_CLASS[tone])} aria-hidden='true' />
      {label}
    </span>
  );
};
