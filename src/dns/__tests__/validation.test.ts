import { describe, expect, it } from 'vitest';
import { defaultCapabilities } from '../capabilities';
import {
  isIPv4,
  isIPv6,
  isValidHostname,
  validateRecordInput
} from '../validation';
import type { CreateRecordInput } from '../types';

const capabilities = {
  ...defaultCapabilities(),
  supportedRecordTypes: ['A', 'AAAA', 'MX', 'CNAME', 'CAA', 'HTTPS'] as const,
  canToggleProxied: true,
  proxiableTypes: ['A', 'AAAA', 'CNAME'] as const,
  ttlRange: { min: 60, max: 86400, allowAuto: true }
};

const base: CreateRecordInput = {
  name: 'www.example.com',
  type: 'A',
  ttl: 600,
  data: { kind: 'single', value: '1.2.3.4' }
};

describe('领域输入校验', () => {
  it('识别 IPv4 / IPv6', () => {
    expect(isIPv4('1.2.3.4')).toBe(true);
    expect(isIPv4('256.1.1.1')).toBe(false);
    expect(isIPv4('1.2.3')).toBe(false);
    expect(isIPv6('2001:db8::1')).toBe(true);
    expect(isIPv6('::ffff:192.0.2.1')).toBe(true);
    expect(isIPv6('2001:db8:::1')).toBe(false);
    expect(isIPv6('1.2.3.4')).toBe(false);
  });

  it('校验主机名与通配符', () => {
    expect(isValidHostname('example.com')).toBe(true);
    expect(isValidHostname('_acme-challenge.example.com')).toBe(true);
    expect(isValidHostname('*.example.com')).toBe(true);
    expect(isValidHostname('-bad.example.com')).toBe(false);
    expect(isValidHostname('foo..example.com')).toBe(false);
    expect(isValidHostname('.', false, true)).toBe(true);
  });

  it('按记录类型校验结构化数据', () => {
    expect(
      validateRecordInput(
        { ...base, type: 'MX', data: { kind: 'mail', priority: 10, exchange: 'mail.example.com' } },
        capabilities,
        'test'
      ).ok
    ).toBe(true);
    const invalidMx = validateRecordInput(
      { ...base, type: 'MX', data: { kind: 'mail', priority: 70000, exchange: 'mail.example.com' } },
      capabilities,
      'test'
    );
    expect(invalidMx.ok).toBe(false);
    if (!invalidMx.ok) expect(invalidMx.error.kind).toBe('validation');

    const wrongKind = validateRecordInput(
      { ...base, type: 'MX', data: { kind: 'single', value: '10 mail.example.com' } },
      capabilities,
      'test'
    );
    expect(wrongKind.ok).toBe(false);
  });

  it('按能力约束 TTL 与代理', () => {
    expect(validateRecordInput({ ...base, ttl: 0 }, capabilities, 'test').ok).toBe(true);
    expect(validateRecordInput({ ...base, ttl: 30 }, capabilities, 'test').ok).toBe(false);
    expect(
      validateRecordInput(
        { ...base, type: 'TXT', data: { kind: 'single', value: 'v=spf1 -all' }, proxied: true },
        capabilities,
        'test'
      ).ok
    ).toBe(false);
    const dnspod = {
      ...capabilities,
      ttlRange: { min: 1, max: 604800, allowAuto: false }
    };
    expect(validateRecordInput({ ...base, ttl: 0 }, dnspod, 'test').ok).toBe(false);
  });
});
