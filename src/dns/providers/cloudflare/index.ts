import { defaultCapabilities } from '../../capabilities';
import { fail, ok, type Result } from '../../result';
import { RecordCache } from '../../record-cache';
import { validateRecordInput } from '../../validation';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  ProviderId,
  RecordType,
  UpdateRecordPatch
} from '../../types';
import type { DNSProvider, ProviderDescriptor } from '../../provider';
import { CloudflareClient } from './api';
import { mapRecord, mapZone, toCloudflarePatch, toCloudflareRecordInput } from './mapper';

export const CLOUDFLARE_ID: ProviderId = 'cloudflare';

const SUPPORTED_TYPES: readonly RecordType[] = [
  'A',
  'AAAA',
  'CNAME',
  'TXT',
  'MX',
  'NS',
  'CAA',
  'SRV',
  'SPF',
  'HTTPS',
  'SVCB',
  'PTR',
  'DS',
  'TLSA',
  'SSHFP'
];

const PROXIABLE_TYPES: readonly RecordType[] = ['A', 'AAAA', 'CNAME'];

export class CloudflareProvider implements DNSProvider {
  readonly id = CLOUDFLARE_ID;
  readonly name = 'Cloudflare';
  readonly capabilities = {
    ...defaultCapabilities(),
    supportedRecordTypes: SUPPORTED_TYPES,
    canToggleEnabled: false,
    canToggleProxied: true,
    proxiableTypes: PROXIABLE_TYPES,
    // Cloudflare: 1 表示自动 TTL，可设范围 60~86400；领域层统一用 0 表示自动
    ttlRange: { min: 60, max: 86400, allowAuto: true }
  };

  private readonly client: CloudflareClient;
  private readonly cache = new RecordCache();

  constructor(
    token: string,
    accountId?: string,
    apiBase?: string
  ) {
    this.client = new CloudflareClient(token, accountId, apiBase);
  }

  async listZones(): Promise<Result<DNSZone[]>> {
    const res = await this.client.listZones();
    if (!res.ok) return res;
    return ok(res.data.map(mapZone));
  }

  async listRecords(zoneId: string): Promise<Result<DNSRecord[]>> {
    const res = await this.client.listRecords(zoneId);
    if (!res.ok) return res;
    const records = res.data.map((item) => ({ ...mapRecord(item), zoneId }));
    this.cache.setZone(zoneId, records);
    return ok(records);
  }

  async getRecord(
    zoneId: string,
    recordId: string
  ): Promise<Result<DNSRecord | undefined>> {
    const cached = this.cache.get(zoneId, recordId);
    if (cached) return ok(cached);
    if (this.cache.isLoaded(zoneId)) return ok(undefined);
    const listRes = await this.listRecords(zoneId);
    if (!listRes.ok) return listRes;
    return ok(this.cache.get(zoneId, recordId));
  }

  async createRecord(
    zoneId: string,
    input: CreateRecordInput
  ): Promise<Result<DNSRecord>> {
    const checked = validateRecordInput(input, this.capabilities, this.id);
    if (!checked.ok) return checked;
    const res = await this.client.createRecord(
      zoneId,
      toCloudflareRecordInput(zoneId, input)
    );
    if (!res.ok) return res;
    const created = { ...mapRecord(res.data), zoneId };
    this.cache.upsert(zoneId, created);
    return ok(created);
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    patch: UpdateRecordPatch
  ): Promise<Result<DNSRecord>> {
    const originRes = await this.getRecord(zoneId, recordId);
    if (!originRes.ok) return originRes;
    const origin = originRes.data;
    if (!origin) {
      return fail(CLOUDFLARE_ID, `未找到记录 ${recordId}`, { kind: 'not_found' });
    }

    const checked = validateRecordInput(
      { ...origin, ...patch, data: patch.data ?? origin.data },
      this.capabilities,
      this.id
    );
    if (!checked.ok) return checked;

    // Cloudflare 只支持代理开关，不支持单记录暂停/恢复
    if (patch.enabled !== undefined && patch.enabled !== origin.enabled) {
      return fail(CLOUDFLARE_ID, 'Cloudflare 不支持暂停单条解析记录', {
        kind: 'validation'
      });
    }

    const cloudflarePatch = toCloudflarePatch(patch);
    if (Object.keys(cloudflarePatch).length === 0) return ok(origin);

    const res = await this.client.updateRecord(zoneId, recordId, cloudflarePatch);
    if (!res.ok) return res;
    const updated = { ...mapRecord(res.data), zoneId };
    this.cache.upsert(zoneId, updated);
    return ok(updated);
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
    const res = await this.client.deleteRecord(zoneId, recordId);
    if (!res.ok) return res;
    this.cache.remove(zoneId, recordId);
    return ok(undefined);
  }
}

export const cloudflareProviderDescriptor: ProviderDescriptor = {
  id: CLOUDFLARE_ID,
  name: 'Cloudflare',
  description: '使用 Cloudflare API Token 管理 Zone 与 DNS 记录',
  credentialFields: [
    {
      key: 'token',
      label: 'API Token',
      placeholder: 'Cloudflare API Token（需 Zone.DNS 编辑权限）',
      inputType: 'password',
      required: true
    },
    {
      key: 'accountId',
      label: 'Account ID',
      placeholder: '可选，限定特定账户下的 Zone'
    }
  ],
  create: (credentials) =>
    new CloudflareProvider(credentials.token ?? '', credentials.accountId || undefined)
};
