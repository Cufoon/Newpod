import { describe, expect, it, vi } from 'vitest';
import {
  AggregateProvider,
  decodeAggregateZoneId,
  encodeAggregateZoneId,
  type AggregateProviderSource
} from '$dns/aggregate';
import { defaultCapabilities } from '$dns/capabilities';
import type { DNSProvider } from '$dns/provider';
import { fail, ok, type Result } from '$dns/result';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  RecordType,
  UpdateRecordPatch
} from '$dns/types';

interface FakeOptions {
  id?: string;
  zones?: DNSZone[];
  capabilities?: Partial<DNSProvider['capabilities']>;
  failZones?: boolean;
}

const createFakeProvider = (options: FakeOptions = {}) => {
  const id = options.id ?? 'fake';
  const zones = options.zones ?? [
    { id: 'zone-1', name: 'example.com', status: 'active' as const }
  ];
  const records = new Map<string, DNSRecord[]>();
  const calls: string[] = [];

  const makeRecord = (
    zoneId: string,
    recordId: string,
    input?: CreateRecordInput
  ): DNSRecord => ({
    id: recordId,
    zoneId,
    name: input?.name ?? 'www.example.com',
    type: input?.type ?? 'A',
    ttl: input?.ttl ?? 600,
    enabled: true,
    data: input?.data ?? { kind: 'single', value: '1.1.1.1' }
  });

  const provider: DNSProvider = {
    id,
    name: `Fake ${id}`,
    capabilities: {
      ...defaultCapabilities(),
      supportedRecordTypes: ['A', 'AAAA', 'TXT'] as readonly RecordType[],
      ...options.capabilities
    },
    async listZones(): Promise<Result<DNSZone[]>> {
      calls.push('listZones');
      if (options.failZones) {
        return fail(id, `${id} 认证失败`, { kind: 'auth' });
      }
      return ok(zones);
    },
    async listRecords(zoneId: string): Promise<Result<DNSRecord[]>> {
      calls.push(`listRecords:${zoneId}`);
      return ok(records.get(zoneId) ?? []);
    },
    async createRecord(
      zoneId: string,
      input: CreateRecordInput
    ): Promise<Result<DNSRecord>> {
      calls.push(`createRecord:${zoneId}`);
      return ok(makeRecord(zoneId, 'created', input));
    },
    async updateRecord(
      zoneId: string,
      recordId: string,
      patch: UpdateRecordPatch
    ): Promise<Result<DNSRecord>> {
      calls.push(`updateRecord:${zoneId}:${recordId}`);
      return ok({ ...makeRecord(zoneId, recordId), ...patch });
    },
    async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
      calls.push(`deleteRecord:${zoneId}:${recordId}`);
      return ok(undefined);
    }
  };
  return { provider, records, calls };
};

const makeSource = (
  accountId: string,
  provider: DNSProvider,
  providerId = 'fake'
): AggregateProviderSource => ({
  accountId,
  accountLabel: `账户 ${accountId}`,
  providerId,
  providerName: provider.name,
  provider
});

describe('aggregate zone id 编解码', () => {
  it('可以安全往返包含特殊字符的 id', () => {
    const encoded = encodeAggregateZoneId('acc-1', 'a:b/c?d=1');
    expect(decodeAggregateZoneId(encoded)).toEqual({
      accountId: 'acc-1',
      zoneId: 'a:b/c?d=1'
    });
  });

  it('无法解析的 id 返回 null', () => {
    expect(decodeAggregateZoneId('zone-1')).toBeNull();
    expect(decodeAggregateZoneId('aggregate:')).toBeNull();
    expect(decodeAggregateZoneId('aggregate:acc')).toBeNull();
  });
});

describe('AggregateProvider', () => {
  it('合并多账户域名并为同名 zone 生成唯一 id', async () => {
    const a = createFakeProvider({
      id: 'dnspod',
      zones: [{ id: 'example.com', name: 'example.com', status: 'active' }]
    });
    const b = createFakeProvider({
      id: 'cloudflare',
      zones: [{ id: 'example.com', name: 'example.com', status: 'active' }]
    });
    const aggregate = new AggregateProvider([
      makeSource('acc-a', a.provider, 'dnspod'),
      makeSource('acc-b', b.provider, 'cloudflare')
    ]);

    const res = await aggregate.listZones();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data).toHaveLength(2);
    expect(res.data[0].id).not.toBe(res.data[1].id);
    expect(decodeAggregateZoneId(res.data[0].id)?.accountId).toBe('acc-a');
    expect(decodeAggregateZoneId(res.data[1].id)?.accountId).toBe('acc-b');
  });

  it('按 zone 路由记录操作到所属账户', async () => {
    const a = createFakeProvider({
      id: 'a',
      capabilities: { canToggleEnabled: true }
    });
    const zoneId = encodeAggregateZoneId('acc-a', 'zone-a');
    const aggregate = new AggregateProvider([makeSource('acc-a', a.provider)]);
    a.records.set('zone-a', [
      {
        id: 'r1',
        zoneId: 'zone-a',
        name: 'www.example.com',
        type: 'A',
        ttl: 600,
        enabled: true,
        data: { kind: 'single', value: '1.1.1.1' }
      }
    ]);

    const listRes = await aggregate.listRecords(zoneId);
    expect(listRes.ok).toBe(true);
    if (listRes.ok) {
      expect(listRes.data[0].zoneId).toBe(zoneId);
    }

    const createRes = await aggregate.createRecord(zoneId, {
      name: 'api.example.com',
      type: 'A',
      ttl: 300,
      data: { kind: 'single', value: '2.2.2.2' }
    });
    expect(createRes.ok).toBe(true);
    if (createRes.ok) expect(createRes.data.zoneId).toBe(zoneId);

    const updateRes = await aggregate.updateRecord(zoneId, 'r1', {
      ttl: 120
    });
    expect(updateRes.ok).toBe(true);

    const deleteRes = await aggregate.deleteRecord(zoneId, 'r1');
    expect(deleteRes.ok).toBe(true);

    expect(a.calls).toEqual([
      'listRecords:zone-a',
      'createRecord:zone-a',
      'updateRecord:zone-a:r1',
      'deleteRecord:zone-a:r1'
    ]);
    expect(aggregate.capabilitiesFor(zoneId).canToggleEnabled).toBe(true);
  });

  it('未知 zone 返回 not_found，不触发任何上游调用', async () => {
    const a = createFakeProvider();
    const aggregate = new AggregateProvider([makeSource('acc-a', a.provider)]);
    const res = await aggregate.listRecords('raw-zone-id');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('not_found');
    expect(a.calls).toEqual([]);
  });

  it('部分账户失败时保留其余结果并返回失败列表', async () => {
    const good = createFakeProvider({ id: 'good' });
    const bad = createFakeProvider({ id: 'bad', failZones: true });
    const aggregate = new AggregateProvider([
      makeSource('acc-good', good.provider),
      makeSource('acc-bad', bad.provider)
    ]);

    const listing = await aggregate.listZoneListing();
    expect(listing.entries).toHaveLength(1);
    expect(listing.failures).toHaveLength(1);
    expect(listing.failures[0].accountId).toBe('acc-bad');

    const res = await aggregate.listZones();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toHaveLength(1);
  });

  it('全部账户失败时 listZones 返回错误', async () => {
    const bad = createFakeProvider({ id: 'bad', failZones: true });
    const aggregate = new AggregateProvider([makeSource('acc-bad', bad.provider)]);
    const res = await aggregate.listZones();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('auth');
  });

  it('聚合能力取各账户并集，capabilitiesFor 返回具体账户能力', async () => {
    const a = createFakeProvider({
      id: 'a',
      capabilities: {
        canToggleEnabled: true,
        supportsRecordLine: true,
        recordLines: ['默认', '电信']
      }
    });
    const b = createFakeProvider({
      id: 'b',
      capabilities: {
        canToggleProxied: true,
        proxiableTypes: ['A'],
        ttlRange: { min: 60, max: 86400, allowAuto: true }
      }
    });
    const aggregate = new AggregateProvider([
      makeSource('acc-a', a.provider),
      makeSource('acc-b', b.provider)
    ]);
    expect(aggregate.capabilities.canToggleEnabled).toBe(true);
    expect(aggregate.capabilities.canToggleProxied).toBe(true);
    expect(aggregate.capabilities.recordLines).toEqual(['默认', '电信']);
    expect(aggregate.capabilities.ttlRange).toEqual({
      min: 60,
      max: 86400,
      allowAuto: true
    });

    const zoneB = encodeAggregateZoneId('acc-b', 'zone-1');
    expect(aggregate.capabilitiesFor(zoneB).canToggleEnabled).toBe(false);
    expect(aggregate.capabilitiesFor(zoneB).canToggleProxied).toBe(true);
  });

  it('listZones 并发调用各账户', async () => {
    const spy = vi.fn();
    const a = createFakeProvider();
    const original = a.provider.listZones;
    a.provider.listZones = async () => {
      spy();
      return original();
    };
    const aggregate = new AggregateProvider([
      makeSource('acc-a', a.provider),
      makeSource('acc-b', a.provider)
    ]);
    await aggregate.listZones();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
