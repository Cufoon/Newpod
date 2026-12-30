import { describe, expect, it } from 'vitest';
import { RecordCache } from '../record-cache';
import type { DNSRecord } from '../types';

const makeRecord = (id: string): DNSRecord => ({
  id,
  zoneId: 'example.com',
  name: `${id}.example.com`,
  type: 'A',
  ttl: 600,
  enabled: true,
  data: { kind: 'single', value: '1.2.3.4' }
});

describe('RecordCache', () => {
  it('按 zone 建立索引并在加载后判定命中', () => {
    const cache = new RecordCache();
    expect(cache.isLoaded('example.com')).toBe(false);
    cache.setZone('example.com', [makeRecord('1'), makeRecord('2')]);
    expect(cache.isLoaded('example.com')).toBe(true);
    expect(cache.get('example.com', '2')?.id).toBe('2');
    expect(cache.get('example.com', '999')).toBeUndefined();
    expect(cache.get('other.com', '1')).toBeUndefined();
  });

  it('就地 upsert/remove 不把未加载 zone 标记为完整', () => {
    const cache = new RecordCache();
    cache.upsert('example.com', makeRecord('10'));
    expect(cache.get('example.com', '10')?.id).toBe('10');
    expect(cache.isLoaded('example.com')).toBe(false);
    cache.remove('example.com', '10');
    expect(cache.get('example.com', '10')).toBeUndefined();
  });

  it('invalidate 仅清理指定 zone', () => {
    const cache = new RecordCache();
    cache.setZone('a.com', [makeRecord('1')]);
    cache.setZone('b.com', [makeRecord('2')]);
    cache.invalidate('a.com');
    expect(cache.isLoaded('a.com')).toBe(false);
    expect(cache.get('a.com', '1')).toBeUndefined();
    expect(cache.get('b.com', '2')?.id).toBe('2');
    cache.invalidate();
    expect(cache.isLoaded('b.com')).toBe(false);
  });
});
