import { describe, expect, it } from 'vitest';
import {
  mapRecord,
  mapZone,
  toCloudflarePatch,
  toCloudflareRecordInput
} from '../providers/cloudflare/mapper';
import type {
  CloudflareRecordDTO,
  CloudflareZoneDTO
} from '../providers/cloudflare/types';

const base: CloudflareRecordDTO = {
  id: 'cf-record-id',
  name: 'www.example.com',
  type: 'A',
  content: '1.2.3.4',
  ttl: 1,
  proxied: true
};

describe('Cloudflare mapper', () => {
  it('Zone paused 与 status 归一化', () => {
    const zone: CloudflareZoneDTO = {
      id: 'zone-1',
      name: 'example.com',
      status: 'active',
      paused: true,
      account: { id: 'acc-1', name: 'my account' }
    };
    expect(mapZone(zone)).toMatchObject({
      id: 'zone-1',
      status: 'paused',
      remark: 'my account'
    });
  });

  it('initializing 状态归为 pending', () => {
    expect(
      mapZone({
        id: 'zone-2',
        name: 'new.example.com',
        status: 'initializing',
        paused: false
      }).status
    ).toBe('pending');
  });

  it('proxied 与 enabled 分离，不互相污染', () => {
    const record = mapRecord({ ...base, zone_id: 'zone-1' });
    expect(record.enabled).toBe(true);
    expect(record.proxied).toBe(true);
    expect(record.id).toBe('cf-record-id');
    expect(record.zoneId).toBe('zone-1');
  });

  it('SRV / CAA / MX / HTTPS 结构化映射与回写', () => {
    const srv = mapRecord({
      ...base,
      type: 'SRV',
      content: 'sip.example.com',
      data: { priority: 10, weight: 20, port: 5060, target: 'sip.example.com' }
    });
    expect(srv.data).toEqual({
      kind: 'srv',
      priority: 10,
      weight: 20,
      port: 5060,
      target: 'sip.example.com'
    });
    expect(toCloudflareRecordInput('example.com', {
      name: '_sip._tcp.example.com',
      type: 'SRV',
      ttl: 600,
      data: srv.data
    })).toMatchObject({
      content: 'sip.example.com',
      priority: 10,
      data: { priority: 10, weight: 20, port: 5060, target: 'sip.example.com' }
    });

    const caa = mapRecord({
      ...base,
      type: 'CAA',
      content: '0 issue "letsencrypt.org"',
      data: { flags: 0, tag: 'issue', value: 'letsencrypt.org' }
    });
    expect(caa.data).toEqual({
      kind: 'caa',
      flag: 0,
      tag: 'issue',
      value: 'letsencrypt.org'
    });

    const mx = mapRecord({
      ...base,
      type: 'MX',
      content: 'mail.example.com',
      priority: 10
    });
    expect(mx.data).toEqual({
      kind: 'mail',
      priority: 10,
      exchange: 'mail.example.com'
    });

    const https = mapRecord({
      ...base,
      type: 'HTTPS',
      content: 'example.com',
      priority: 1,
      data: { target: 'example.com', alpn: 'h2' }
    });
    expect(https.data).toEqual({
      kind: 'svc',
      priority: 1,
      target: 'example.com',
      params: 'alpn="h2"'
    });
  });

  it('update patch 只生成传入的字段', () => {
    expect(toCloudflarePatch({ proxied: false })).toEqual({ proxied: false });
    expect(
      toCloudflarePatch({
        ttl: 300,
        data: { kind: 'single', value: '5.6.7.8' }
      })
    ).toEqual({ ttl: 300, content: '5.6.7.8' });
  });
});
