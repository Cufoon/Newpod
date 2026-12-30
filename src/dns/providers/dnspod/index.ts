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
import { DnspodClient } from './api';
import {
  isSystemNSRecord,
  mapDomain,
  mapRecord,
  toDnspodRecordPayload
} from './mapper';
import type {
  DescribeDomainListResponse,
  DescribeRecordListResponse,
  SimpleResponse
} from './types';

export const DNSPOD_ID: ProviderId = 'dnspod';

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
  'SVCB'
];

/** DNSPod 常见解析线路，UI 由 capabilities 渲染并允许自定义输入 */
const RECORD_LINES: readonly string[] = [
  '默认',
  '电信',
  '联通',
  '移动',
  '教育网',
  '百度',
  '谷歌',
  '境外',
  '海外',
  '阿里云',
  '腾讯云'
];

const PAGE_SIZE_DOMAINS = 100;
const PAGE_SIZE_RECORDS = 300;

const numericRecordId = (recordId: string): Result<number> => {
  const num = Number(recordId);
  return Number.isSafeInteger(num) && num > 0
    ? ok(num)
    : fail(DNSPOD_ID, `无效的记录 ID: ${recordId}`, { kind: 'validation' });
};

export class DnspodProvider implements DNSProvider {
  readonly id = DNSPOD_ID;
  readonly name = '腾讯云 DNSPod';
  readonly capabilities = {
    ...defaultCapabilities(),
    supportedRecordTypes: SUPPORTED_TYPES,
    canToggleEnabled: true,
    supportsRecordLine: true,
    supportsZoneRemark: true,
    recordLines: RECORD_LINES,
    ttlRange: { min: 1, max: 604800, allowAuto: false }
  };

  private readonly client: DnspodClient;
  private readonly cache = new RecordCache();

  constructor(
    secretId: string,
    secretKey: string,
    apiBase?: string
  ) {
    this.client = new DnspodClient(secretId, secretKey, apiBase);
  }

  async listZones(): Promise<Result<DNSZone[]>> {
    const zones: DNSZone[] = [];
    let offset = 0;
    for (;;) {
      const res = await this.client.call<
        { Offset: number; Limit: number },
        DescribeDomainListResponse
      >('DescribeDomainList', { Offset: offset, Limit: PAGE_SIZE_DOMAINS });
      if (!res.ok) return res;
      const page = res.data.DomainList ?? [];
      zones.push(...page.map(mapDomain));
      offset += page.length;
      if (page.length < PAGE_SIZE_DOMAINS || offset >= (res.data.TotalCount ?? 0)) {
        break;
      }
    }
    return ok(zones);
  }

  async listRecords(zoneId: string): Promise<Result<DNSRecord[]>> {
    const records: DNSRecord[] = [];
    let offset = 0;
    for (;;) {
      const res = await this.client.call<
        { Domain: string; Offset: number; Limit: number },
        DescribeRecordListResponse
      >('DescribeRecordList', {
        Domain: zoneId,
        Offset: offset,
        Limit: PAGE_SIZE_RECORDS
      });
      if (!res.ok) return res;
      const rawPage = res.data.RecordList ?? [];
      const page = rawPage.filter((item) => !isSystemNSRecord(item));
      records.push(...page.map((item) => mapRecord(item, zoneId)));
      offset += rawPage.length;
      if (
        rawPage.length < PAGE_SIZE_RECORDS ||
        offset >= (res.data.TotalCount ?? 0)
      ) {
        break;
      }
    }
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
    const res = await this.client.call<
      ReturnType<typeof toDnspodRecordPayload>,
      { RecordId?: number; RequestId?: string }
    >('CreateRecord', toDnspodRecordPayload(zoneId, input));
    if (!res.ok) return res;
    if (res.data.RecordId === undefined) {
      return fail(DNSPOD_ID, 'CreateRecord 未返回记录 ID', { kind: 'network' });
    }
    const created: DNSRecord = {
      id: String(res.data.RecordId),
      zoneId,
      name: input.name,
      type: input.type,
      ttl: input.ttl,
      enabled: true,
      data: input.data,
      line: input.line ?? '默认',
      proxied: undefined,
      remark: input.remark
    };
    this.cache.upsert(zoneId, created);
    return ok(created);
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    patch: UpdateRecordPatch
  ): Promise<Result<DNSRecord>> {
    const targetId = numericRecordId(recordId);
    if (!targetId.ok) return targetId;

    const originRes = await this.getRecord(zoneId, recordId);
    if (!originRes.ok) return originRes;
    const origin = originRes.data;
    if (!origin) {
      return fail(DNSPOD_ID, `未找到记录 ${recordId}`, { kind: 'not_found' });
    }

    const next: DNSRecord = {
      ...origin,
      ...patch,
      data: patch.data ?? origin.data
    };

    const checked = validateRecordInput(next, this.capabilities, this.id);
    if (!checked.ok) return checked;

    const statusChanged = patch.enabled !== undefined && patch.enabled !== origin.enabled;
    const contentChanged =
      patch.name !== undefined ||
      patch.type !== undefined ||
      patch.ttl !== undefined ||
      patch.data !== undefined ||
      patch.line !== undefined ||
      patch.remark !== undefined;

    if (statusChanged) {
      const statusRes = await this.client.call<
        { Domain: string; RecordId: number; Status: string },
        SimpleResponse
      >('ModifyRecordStatus', {
        Domain: zoneId,
        RecordId: targetId.data,
        Status: next.enabled ? 'ENABLE' : 'DISABLE'
      });
      if (!statusRes.ok) return statusRes;
    }

    if (contentChanged) {
      const payload = toDnspodRecordPayload(zoneId, {
        name: next.name,
        type: next.type,
        ttl: next.ttl,
        data: next.data,
        line: next.line,
        remark: next.remark
      });
      const modifyRes = await this.client.call<
        typeof payload & { RecordId: number },
        { RecordId?: number; RequestId?: string }
      >('ModifyRecord', { ...payload, RecordId: targetId.data });
      if (!modifyRes.ok) return modifyRes;
    }

    this.cache.upsert(zoneId, next);
    return ok(next);
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
    const targetId = numericRecordId(recordId);
    if (!targetId.ok) return targetId;
    const res = await this.client.call<
      { Domain: string; RecordId: number },
      SimpleResponse
    >('DeleteRecord', {
      Domain: zoneId,
      RecordId: targetId.data
    });
    if (!res.ok) return res;
    this.cache.remove(zoneId, recordId);
    return ok(undefined);
  }
}

export const dnspodProviderDescriptor: ProviderDescriptor = {
  id: DNSPOD_ID,
  name: '腾讯云 DNSPod',
  description: '使用腾讯云 DNSPod API（SecretId / SecretKey）管理解析',
  credentialFields: [
    {
      key: 'secretId',
      label: 'SecretId',
      placeholder: '腾讯云 API SecretId',
      required: true
    },
    {
      key: 'secretKey',
      label: 'SecretKey',
      placeholder: '腾讯云 API SecretKey',
      inputType: 'password',
      required: true
    }
  ],
  create: (credentials) =>
    new DnspodProvider(credentials.secretId ?? '', credentials.secretKey ?? '')
};
