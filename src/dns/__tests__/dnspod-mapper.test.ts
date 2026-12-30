import { describe, expect, it } from 'vitest';
import {
  isSystemNSRecord,
  mapDomain,
  mapRecord,
  toDnspodRecordPayload
} from '../providers/dnspod/mapper';
import type { RecordListItem } from '../providers/dnspod/types';

const base: RecordListItem = {
  RecordId: 123,
  Name: 'www.example.com',
  Type: 'A',
  Value: '1.2.3.4',
  TTL: 600,
  Status: 'ENABLE',
  Line: '默认'
};

describe('DNSPod mapper', () => {
  it('归一化域名状态与字段', () => {
    expect(mapDomain({ Name: 'example.com', Status: 'enable', TTL: 600 })).toMatchObject({
      id: 'example.com',
      name: 'example.com',
      status: 'active',
      defaultTTL: 600
    });
    expect(mapDomain({ Name: 'paused.com', Status: 'pause' }).status).toBe('paused');
  });

  it('过滤系统 NS 记录', () => {
    expect(isSystemNSRecord({ ...base, Type: 'NS', Name: '@' })).toBe(true);
    expect(isSystemNSRecord({ ...base, Type: 'NS', Name: 'sub.example.com' })).toBe(false);
  });

  it('A 记录映射并保持字符串 ID', () => {
    expect(mapRecord(base, 'example.com')).toEqual({
      id: '123',
      zoneId: 'example.com',
      name: 'www.example.com',
      type: 'A',
      ttl: 600,
      enabled: true,
      data: { kind: 'single', value: '1.2.3.4' },
      line: '默认',
      remark: undefined,
      updatedAt: undefined,
      providerMeta: { mx: undefined }
    });
  });

  it('MX 优先级来自独立 MX 字段而非 Value', () => {
    const record = mapRecord(
      { ...base, Name: 'example.com', Type: 'MX', Value: 'mail.example.com', MX: 10 },
      'example.com'
    );
    expect(record.data).toEqual({
      kind: 'mail',
      priority: 10,
      exchange: 'mail.example.com'
    });
    expect(
      toDnspodRecordPayload('example.com', {
        name: 'example.com',
        type: 'MX',
        ttl: 600,
        data: record.data
      })
    ).toMatchObject({ SubDomain: '@', Value: 'mail.example.com', MX: 10 });
  });

  it('SRV / CAA / HTTPS 与 DNSPod Value 格式互转', () => {
    const srv = mapRecord(
      { ...base, Type: 'SRV', Value: '10 20 5060 sip.example.com' },
      'example.com'
    );
    expect(srv.data).toEqual({
      kind: 'srv',
      priority: 10,
      weight: 20,
      port: 5060,
      target: 'sip.example.com'
    });
    expect(
      toDnspodRecordPayload('example.com', {
        name: srv.name,
        type: 'SRV',
        ttl: 600,
        data: srv.data
      }).Value
    ).toBe('10 20 5060 sip.example.com');

    const https = mapRecord(
      { ...base, Type: 'HTTPS', Value: 'example.com alpn="h2"', MX: 1 },
      'example.com'
    );
    expect(https.data).toEqual({
      kind: 'svc',
      priority: 1,
      target: 'example.com',
      params: 'alpn="h2"'
    });
    expect(
      toDnspodRecordPayload('example.com', {
        name: https.name,
        type: 'HTTPS',
        ttl: 600,
        data: https.data
      })
    ).toMatchObject({ Value: 'example.com alpn="h2"', MX: 1 });

    const caa = mapRecord(
      { ...base, Type: 'CAA', Value: '0 issue "letsencrypt.org"' },
      'example.com'
    );
    expect(caa.data).toEqual({
      kind: 'caa',
      flag: 0,
      tag: 'issue',
      value: 'letsencrypt.org'
    });
  });

  it('DISABLE 状态映射为 enabled=false', () => {
    expect(mapRecord({ ...base, Status: 'DISABLE' }, 'example.com').enabled).toBe(false);
  });
});
