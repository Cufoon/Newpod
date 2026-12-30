import { describe, expect, it } from 'vitest';
import { normalizeZoneStatus } from '$utils/zone-status';

describe('normalizeZoneStatus', () => {
  it('识别领域状态与 Cloudflare 状态', () => {
    expect(normalizeZoneStatus('active')).toBe('active');
    expect(normalizeZoneStatus('pending')).toBe('pending');
    expect(normalizeZoneStatus('paused')).toBe('paused');
    expect(normalizeZoneStatus('initializing')).toBe('pending');
  });

  it('兼容旧状态值', () => {
    expect(normalizeZoneStatus('enable')).toBe('active');
    expect(normalizeZoneStatus('ENABLED')).toBe('active');
    expect(normalizeZoneStatus('pause')).toBe('paused');
    expect(normalizeZoneStatus('disabled')).toBe('paused');
  });

  it('布尔状态与未知状态', () => {
    expect(normalizeZoneStatus(true)).toBe('active');
    expect(normalizeZoneStatus(false)).toBe('paused');
    expect(normalizeZoneStatus(undefined)).toBe('unknown');
    expect(normalizeZoneStatus('moved')).toBe('unknown');
  });
});
