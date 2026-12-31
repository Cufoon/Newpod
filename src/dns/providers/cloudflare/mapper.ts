import { recordDataFromText, recordDataToText } from '../../record-data';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  RecordData,
  RecordType,
  UpdateRecordPatch,
  ZoneStatus
} from '../../types';
import type {
  CloudflareRecordDTO,
  CloudflareRecordDataDTO,
  CloudflareRecordInput,
  CloudflareZoneDTO
} from './types';

const mapZoneStatus = (zone: CloudflareZoneDTO): ZoneStatus => {
  if (zone.paused) return 'paused';
  switch (zone.status?.toLowerCase()) {
    case 'active':
      return 'active';
    case 'pending':
    case 'initializing':
      return 'pending';
    default:
      return 'unknown';
  }
};

export const mapZone = (zone: CloudflareZoneDTO): DNSZone => ({
  id: zone.id,
  name: zone.name,
  status: mapZoneStatus(zone),
  remark: zone.account?.name,
  createdAt: zone.created_on,
  providerMeta: { accountId: zone.account?.id, paused: zone.paused }
});

const formatSvcParams = (data?: CloudflareRecordDataDTO): string => {
  if (!data) return '';
  return Object.entries(data)
    .filter(([key]) =>
      !['priority', 'target', 'port', 'weight', 'flags', 'tag', 'value'].includes(key)
    )
    .map(([key, value]) =>
      value === undefined || value === null ? '' : `${key}="${String(value)}"`
    )
    .filter(Boolean)
    .join(' ');
};

const fromCloudflareData = (record: CloudflareRecordDTO): RecordData => {
  const type = record.type as RecordType;
  const data = record.data;
  switch (type) {
    case 'MX':
      return {
        kind: 'mail',
        priority: record.priority ?? data?.priority ?? 0,
        exchange: record.content
      };
    case 'SRV':
      return {
        kind: 'srv',
        priority: data?.priority ?? record.priority ?? 0,
        weight: data?.weight ?? 0,
        port: data?.port ?? 0,
        target: data?.target ?? record.content
      };
    case 'CAA':
      return {
        kind: 'caa',
        flag: data?.flags ?? 0,
        tag: data?.tag ?? 'issue',
        value: data?.value ?? record.content
      };
    case 'HTTPS':
    case 'SVCB':
      return {
        kind: 'svc',
        priority: record.priority ?? data?.priority ?? 0,
        target: data?.target ?? record.content,
        params: formatSvcParams(data)
      };
    case 'DS':
    case 'TLSA':
    case 'SSHFP':
      return recordDataFromText(type, record.content);
    default:
      return { kind: 'single', value: record.content };
  }
};

export const mapRecord = (record: CloudflareRecordDTO): DNSRecord => ({
  id: record.id,
  zoneId: record.zone_id ?? '',
  name: record.name.replace(/\.$/, ''),
  type: record.type as RecordType,
  // Cloudflare 的 TTL=1 表示自动，领域层统一用 0 表示自动
  ttl: record.ttl === 1 ? 0 : record.ttl,
  // Cloudflare 没有「单条记录暂停解析」，proxied 是 CDN 代理开关，两者不可混同
  enabled: true,
  data: fromCloudflareData(record),
  proxied: record.proxied ?? false,
  remark: record.comment ?? undefined,
  createdAt: record.created_on,
  updatedAt: record.modified_on,
  providerMeta: { proxiable: record.proxiable }
});

const toCloudflareContentAndData = (
  data: RecordData
): { content: string; data?: CloudflareRecordDataDTO; priority?: number } => {
  switch (data.kind) {
    case 'mail':
      return { content: data.exchange, priority: data.priority };
    case 'srv':
      return {
        content: data.target,
        priority: data.priority,
        data: {
          priority: data.priority,
          weight: data.weight,
          port: data.port,
          target: data.target
        }
      };
    case 'caa':
      return {
        content: `${data.flag} ${data.tag} "${data.value}"`,
        data: { flags: data.flag, tag: data.tag, value: data.value }
      };
    case 'svc': {
      const svcData: CloudflareRecordDataDTO = {
        priority: data.priority,
        target: data.target
      };
      if (data.params) {
        for (const part of data.params.split(/\s+/)) {
          const eq = part.indexOf('=');
          if (eq > 0) {
            svcData[part.slice(0, eq)] = part.slice(eq + 1).replace(/^"|"$/g, '');
          }
        }
      }
      return {
        content: [data.target, data.params].filter(Boolean).join(' '),
        priority: data.priority,
        data: svcData
      };
    }
    default:
      return { content: recordDataToText(data) };
  }
};

export const toCloudflareRecordInput = (
  zoneName: string,
  input: CreateRecordInput
): CloudflareRecordInput => {
  const { content, data, priority } = toCloudflareContentAndData(input.data);
  const result: CloudflareRecordInput = {
    name: input.name || zoneName,
    type: input.type,
    content,
    ttl: input.ttl === 0 ? 1 : input.ttl,
    proxied: input.proxied ?? false
  };
  if (priority !== undefined) result.priority = priority;
  if (data !== undefined) result.data = data;
  return result;
};

export const toCloudflarePatch = (
  patch: UpdateRecordPatch
): Partial<CloudflareRecordInput> => {
  const result: Partial<CloudflareRecordInput> = {};
  if (patch.name !== undefined) result.name = patch.name;
  if (patch.type !== undefined) result.type = patch.type;
  if (patch.ttl !== undefined) result.ttl = patch.ttl === 0 ? 1 : patch.ttl;
  if (patch.proxied !== undefined) result.proxied = patch.proxied;
  if (patch.remark !== undefined) result.comment = patch.remark;
  if (patch.data !== undefined) {
    const converted = toCloudflareContentAndData(patch.data);
    result.content = converted.content;
    if (converted.priority !== undefined) result.priority = converted.priority;
    if (converted.data !== undefined) result.data = converted.data;
  }
  return result;
};
