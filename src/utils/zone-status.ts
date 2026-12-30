import type { ZoneStatus } from '$dns/types';

/**
 * 把各供应商/旧版本可能出现的状态值统一为领域状态。
 * 领域层自身使用 active/paused/pending/unknown，同时兼容旧版存储里的
 * enable/disable 等字符串与记录级的布尔状态。
 */
export const normalizeZoneStatus = (
  status: ZoneStatus | boolean | string | undefined
): ZoneStatus => {
  if (typeof status === 'boolean') return status ? 'active' : 'paused';
  if (!status) return 'unknown';
  const lower = status.toLowerCase();
  if (
    lower === 'active' ||
    lower === 'enable' ||
    lower === 'enabled' ||
    lower === 'running'
  ) {
    return 'active';
  }
  if (
    lower === 'pause' ||
    lower === 'paused' ||
    lower === 'disable' ||
    lower === 'disabled'
  ) {
    return 'paused';
  }
  if (lower === 'pending' || lower === 'initializing') return 'pending';
  return 'unknown';
};
