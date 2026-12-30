import { defaultCapabilities } from '../../capabilities';
import { fail, ok, type Result } from '../../result';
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

const PAGE_SIZE_DOMAINS = 100;
const PAGE_SIZE_RECORDS = 300;

export class DnspodProvider implements DNSProvider {
  readonly id = DNSPOD_ID;
  readonly name = '腾讯云 DNSPod';
  readonly capabilities = {
    ...defaultCapabilities(),
    supportedRecordTypes: SUPPORTED_TYPES,
    canToggleEnabled: true,
    supportsRecordLine: true,
    supportsZoneRemark: true,
    ttlRange: { min: 1, max: 604800 }
  };

  private readonly client: DnspodClient;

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
      const page = (res.data.RecordList ?? []).filter(
        (item) => !isSystemNSRecord(item)
      );
      records.push(...page.map((item) => mapRecord(item, zoneId)));
      offset += (res.data.RecordList ?? []).length;
      if (
        (res.data.RecordList ?? []).length < PAGE_SIZE_RECORDS ||
        offset >= (res.data.TotalCount ?? 0)
      ) {
        break;
      }
    }
    return ok(records);
  }

  async createRecord(
    zoneId: string,
    input: CreateRecordInput
  ): Promise<Result<DNSRecord>> {
    const res = await this.client.call<
      ReturnType<typeof toDnspodRecordPayload>,
      { RecordId?: number; RequestId?: string }
    >('CreateRecord', toDnspodRecordPayload(zoneId, input));
    if (!res.ok) return res;
    if (res.data.RecordId === undefined) {
      return fail(DNSPOD_ID, 'CreateRecord 未返回记录 ID');
    }
    return ok({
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
    });
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    patch: UpdateRecordPatch
  ): Promise<Result<DNSRecord>> {
    const listRes = await this.listRecords(zoneId);
    if (!listRes.ok) return listRes;
    const origin = listRes.data.find((item) => item.id === recordId);
    if (!origin) return fail(DNSPOD_ID, `未找到记录 ${recordId}`);

    const next: DNSRecord = {
      ...origin,
      ...patch,
      data: patch.data ?? origin.data
    };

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
        RecordId: Number(recordId),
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
      >('ModifyRecord', { ...payload, RecordId: Number(recordId) });
      if (!modifyRes.ok) return modifyRes;
    }

    return ok(next);
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
    const res = await this.client.call<
      { Domain: string; RecordId: number },
      SimpleResponse
    >('DeleteRecord', {
      Domain: zoneId,
      RecordId: Number(recordId)
    });
    if (!res.ok) return res;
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
