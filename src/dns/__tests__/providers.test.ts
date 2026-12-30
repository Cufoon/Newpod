import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DnspodProvider } from '../providers/dnspod';
import { CloudflareProvider } from '../providers/cloudflare';

vi.mock('axios');

const post = vi.mocked(axios.post);
const get = vi.mocked(axios.get);
const request = vi.mocked(axios.request);

const dnspodCalls: string[] = [];
const cloudflareCalls: string[] = [];

const dnspodRecord = (id: number, overrides: Record<string, unknown> = {}) => ({
  RecordId: id,
  Name: 'www.example.com',
  Type: 'A',
  Value: '1.2.3.4',
  TTL: 600,
  Status: 'ENABLE',
  Line: '默认',
  ...overrides
});

const cloudflareRecord = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  zone_id: 'z1',
  name: 'www.example.com',
  type: 'A',
  content: '1.2.3.4',
  ttl: 300,
  proxied: false,
  ...overrides
});

beforeEach(() => {
  vi.clearAllMocks();
  dnspodCalls.length = 0;
  cloudflareCalls.length = 0;

  post.mockImplementation(async (_url, payload, config) => {
    const action = String(config?.headers?.['X-TC-Action'] ?? '');
    const body = payload as unknown as { Offset?: number; Limit?: number };
    dnspodCalls.push(action);
    if (action === 'DescribeDomainList') {
      const all = Array.from({ length: 101 }, (_, i) => ({
        Name: `d${i}.com`,
        Status: 'enable',
        TTL: 600
      }));
      const offset = body.Offset ?? 0;
      const limit = body.Limit ?? 100;
      return {
        data: {
          Response: {
            DomainList: all.slice(offset, offset + limit),
            TotalCount: all.length
          }
        }
      } as never;
    }
    if (action === 'DescribeRecordList') {
      const all = [
        dnspodRecord(101),
        dnspodRecord(102, { Name: '@', Type: 'NS', Value: 'ns1.dnspod.net' })
      ];
      const offset = body.Offset ?? 0;
      const limit = body.Limit ?? 300;
      return {
        data: {
          Response: {
            RecordList: all.slice(offset, offset + limit),
            TotalCount: all.length
          }
        }
      } as never;
    }
    if (action === 'CreateRecord') {
      return { data: { Response: { RecordId: 999 } } } as never;
    }
    return { data: { Response: {} } } as never;
  });

  get.mockImplementation(async (url) => {
    const u = String(url);
    cloudflareCalls.push(`GET ${u}`);
    if (u.includes('/zones?')) {
      return {
        data: {
          success: true,
          result: [
            { id: 'z1', name: 'example.com', status: 'active', paused: false }
          ],
          result_info: { total_pages: 1 }
        }
      } as never;
    }
    if (u.includes('/dns_records?')) {
      const page = Number(new URL(`http://x${u}`).searchParams.get('page') ?? 1);
      const all = Array.from({ length: 150 }, (_, i) =>
        cloudflareRecord(`r${i}`, { name: `h${i}.example.com` })
      );
      return {
        data: {
          success: true,
          result: page === 1 ? all.slice(0, 100) : all.slice(100),
          result_info: { total_pages: 2 }
        }
      } as never;
    }
    throw new Error(`未预期的 GET: ${u}`);
  });

  request.mockImplementation(async (config) => {
    const url = String(config?.url ?? '');
    const method = String(config?.method ?? '').toUpperCase();
    cloudflareCalls.push(`${method} ${url}`);
    if (method === 'PATCH') {
      return { data: { success: true, result: cloudflareRecord('r1') } } as never;
    }
    if (method === 'POST') {
      return { data: { success: true, result: cloudflareRecord('new1') } } as never;
    }
    return { data: { success: true, result: null } } as never;
  });
});

describe('DNSPod Provider 集成行为', () => {
  const provider = () => new DnspodProvider('sid', 'skey');

  it('listZones 自动翻页', async () => {
    const res = await provider().listZones();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toHaveLength(101);
    expect(dnspodCalls.filter((c) => c === 'DescribeDomainList')).toHaveLength(2);
  });

  it('listRecords 自动翻页并过滤系统 NS', async () => {
    const res = await provider().listRecords('example.com');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toHaveLength(1);
      expect(res.data[0].id).toBe('101');
    }
  });

  it('批量更新只拉取一次列表，后续操作命中索引缓存', async () => {
    const p = provider();
    const listed = await p.listRecords('example.com');
    expect(listed.ok).toBe(true);
    expect(dnspodCalls.filter((c) => c === 'DescribeRecordList')).toHaveLength(1);

    for (const enabled of [false, true, false]) {
      const res = await p.updateRecord('example.com', '101', { enabled });
      expect(res.ok).toBe(true);
    }
    expect(dnspodCalls.filter((c) => c === 'DescribeRecordList')).toHaveLength(1);
    expect(dnspodCalls.filter((c) => c === 'ModifyRecordStatus')).toHaveLength(3);
  });

  it('按业务错误码与网络异常归类 DNSError.kind', async () => {
    post.mockImplementationOnce(async () => {
      return {
        data: {
          Response: {
            Error: { Code: 'AuthFailure.SecretIdNotFound', Message: '密钥不存在' }
          }
        }
      } as never;
    });
    const authRes = await provider().listZones();
    expect(authRes.ok).toBe(false);
    if (!authRes.ok) {
      expect(authRes.error.kind).toBe('auth');
      expect(authRes.error.code).toBe('AuthFailure.SecretIdNotFound');
    }

    post.mockImplementationOnce(async () => {
      throw new Error('Network Error');
    });
    const netRes = await provider().listZones();
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) expect(netRes.error.kind).toBe('network');
  });

  it('在边界拒绝非法记录值与非法记录 ID', async () => {
    const invalid = await provider().createRecord('example.com', {
      name: 'www.example.com',
      type: 'A',
      ttl: 600,
      data: { kind: 'single', value: '999.1.1.1' }
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.kind).toBe('validation');
    expect(post).not.toHaveBeenCalled();

    const badId = await provider().deleteRecord('example.com', 'abc');
    expect(badId.ok).toBe(false);
    if (!badId.ok) expect(badId.error.kind).toBe('validation');
  });
});

describe('Cloudflare Provider 集成行为', () => {
  const provider = () => new CloudflareProvider('token');

  it('listRecords 翻页并把自动 TTL=1 映射为领域 0', async () => {
    const res = await provider().listRecords('z1');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toHaveLength(150);
      expect(res.data[0].ttl).toBe(300);
    }
    expect(cloudflareCalls.filter((c) => c.includes('/dns_records?'))).toHaveLength(2);
  });

  it('更新命中缓存并把自动 TTL=0 写回 1', async () => {
    get.mockImplementation(async (url) => {
      cloudflareCalls.push(`GET ${String(url)}`);
      return {
        data: {
          success: true,
          result: [cloudflareRecord('r1', { ttl: 1 })],
          result_info: { total_pages: 1 }
        }
      } as never;
    });
    const p = provider();
    const listed = await p.listRecords('z1');
    expect(listed.ok).toBe(true);
    if (listed.ok) expect(listed.data[0].ttl).toBe(0);

    const res = await p.updateRecord('z1', 'r1', { ttl: 0 });
    expect(res.ok).toBe(true);
    expect(cloudflareCalls.filter((c) => c.includes('/dns_records?'))).toHaveLength(1);
    const patchCall = request.mock.calls.find((c) => c[0]?.method === 'patch');
    expect(patchCall?.[0]?.data).toMatchObject({ ttl: 1 });
  });

  it('拒绝暂停单条解析且归类为 validation', async () => {
    const res = await provider().updateRecord('z1', 'r1', { enabled: false });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('validation');
  });

  it('按 HTTP 状态与业务错误码归类错误', async () => {
    get.mockImplementationOnce(async () => {
      const err = new Error('Unauthorized') as Error & {
        response: { status: number; data: unknown };
      };
      err.response = { status: 401, data: { errors: [{ code: 9109, message: 'Invalid token' }] } };
      throw err;
    });
    const authRes = await provider().listZones();
    expect(authRes.ok).toBe(false);
    if (!authRes.ok) expect(authRes.error.kind).toBe('auth');

    get.mockImplementationOnce(async () => {
      const err = new Error('Too Many Requests') as Error & {
        response: { status: number; data: unknown };
      };
      err.response = { status: 429, data: { errors: [{ code: 81044, message: 'Rate limited' }] } };
      throw err;
    });
    const rateRes = await provider().listZones();
    expect(rateRes.ok).toBe(false);
    if (!rateRes.ok) expect(rateRes.error.kind).toBe('rate_limit');

    get.mockImplementationOnce(async () => {
      return {
        data: {
          success: false,
          errors: [{ code: 9109, message: 'Invalid API Token' }]
        }
      } as never;
    });
    const bodyRes = await provider().listZones();
    expect(bodyRes.ok).toBe(false);
    if (!bodyRes.ok) expect(bodyRes.error.kind).toBe('auth');
  });

  it('DS / TLSA / SSHFP content 与结构化数据互转', async () => {
    get.mockImplementation(async (url) => {
      cloudflareCalls.push(`GET ${String(url)}`);
      return {
        data: {
          success: true,
          result: [
            cloudflareRecord('rds', {
              type: 'DS',
              content: '12345 8 2 ABCDEF0123456789',
              ttl: 300
            }),
            cloudflareRecord('rtlsa', {
              type: 'TLSA',
              content: '3 1 1 AABBCCDD',
              ttl: 300
            }),
            cloudflareRecord('rsshfp', {
              type: 'SSHFP',
              content: '4 2 1122334455',
              ttl: 300
            })
          ],
          result_info: { total_pages: 1 }
        }
      } as never;
    });
    const listed = await provider().listRecords('z1');
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.data.find((r) => r.id === 'rds')?.data).toEqual({
      kind: 'ds',
      keyTag: 12345,
      algorithm: 8,
      digestType: 2,
      digest: 'ABCDEF0123456789'
    });
    expect(listed.data.find((r) => r.id === 'rtlsa')?.data).toEqual({
      kind: 'tlsa',
      usage: 3,
      selector: 1,
      matchingType: 1,
      certificate: 'AABBCCDD'
    });
    expect(listed.data.find((r) => r.id === 'rsshfp')?.data).toEqual({
      kind: 'sshfp',
      algorithm: 4,
      fpType: 2,
      fingerprint: '1122334455'
    });

    const created = await provider().createRecord('z1', {
      name: 'example.com',
      type: 'DS',
      ttl: 300,
      data: {
        kind: 'ds',
        keyTag: 12345,
        algorithm: 8,
        digestType: 2,
        digest: 'ABCDEF0123456789'
      }
    });
    expect(created.ok).toBe(true);
    expect(request.mock.calls.find((c) => c[0]?.method === 'post')?.[0]?.data).toMatchObject({
      content: '12345 8 2 ABCDEF0123456789'
    });
  });
});
