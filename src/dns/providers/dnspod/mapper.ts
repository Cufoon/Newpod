import {
  normalizeRecordName,
  recordDataFromText,
  recordDataToText,
  relativeRecordName
} from '../../record-data';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  RecordData,
  RecordType,
  ZoneStatus
} from '../../types';
import type { DomainListItem, RecordListItem } from './types';

const mapZoneStatus = (status?: string): ZoneStatus => {
  switch (status?.toLowerCase()) {
    case 'enable':
    case 'enabled':
      return 'active';
    case 'pause':
    case 'paused':
    case 'disable':
      return 'paused';
    case 'pending':
      return 'pending';
    default:
      return 'unknown';
  }
};

export const mapDomain = (item: DomainListItem): DNSZone => ({
  id: item.Name,
  name: item.Name,
  status: mapZoneStatus(item.Status),
  remark: item.Remark,
  createdAt: item.CreatedOn,
  defaultTTL: item.TTL,
  providerMeta: { punycode: item.Punycode }
});

/**
 * DNSPod 的记录值格式因类型而异：
 * - MX：优先级在独立 MX 字段，Value 只放邮件服务器地址
 * - SRV：Value 为 "优先级 权重 端口 目标"
 * - HTTPS/SVCB：优先级在 MX 字段，Value 为 "目标 [参数...]"
 * - CAA：Value 为 "flag tag \"value\""
 */
const fromDnspodValue = (
  type: RecordType,
  value: string,
  mx?: number
): RecordData => {
  switch (type) {
    case 'MX':
      return { kind: 'mail', priority: mx ?? 0, exchange: value };
    case 'HTTPS':
    case 'SVCB': {
      const [target = '.', ...params] = value.trim().split(/\s+/);
      return { kind: 'svc', priority: mx ?? 0, target, params: params.join(' ') };
    }
    case 'SRV':
    case 'CAA':
      return recordDataFromText(type, value);
    default:
      return { kind: 'single', value };
  }
};

const toDnspodValue = (data: RecordData): string => {
  switch (data.kind) {
    case 'mail':
      return data.exchange;
    case 'svc':
      return [data.target, data.params].filter(Boolean).join(' ');
    default:
      return recordDataToText(data);
  }
};

export const mapRecord = (item: RecordListItem, zoneName: string): DNSRecord => {
  const type = item.Type as RecordType;
  return {
    id: String(item.RecordId),
    zoneId: zoneName,
    name: normalizeRecordName(item.Name, zoneName),
    type,
    ttl: item.TTL,
    enabled: item.Status !== 'DISABLE',
    data: fromDnspodValue(type, item.Value, item.MX),
    line: item.Line,
    remark: item.Remark,
    updatedAt: item.UpdatedOn,
    providerMeta: { mx: item.MX }
  };
};

/** 系统 NS 记录不允许修改，UI 中隐藏 */
export const isSystemNSRecord = (item: RecordListItem): boolean =>
  item.Type === 'NS' && item.Name === '@';

export interface DnspodRecordPayload {
  Domain: string;
  SubDomain: string;
  RecordType: string;
  RecordLine: string;
  Value: string;
  TTL: number;
  MX?: number;
  Remark?: string;
}

export const toDnspodRecordPayload = (
  zoneName: string,
  input: CreateRecordInput
): DnspodRecordPayload => {
  const payload: DnspodRecordPayload = {
    Domain: zoneName,
    SubDomain: relativeRecordName(input.name, zoneName),
    RecordType: input.type,
    RecordLine: input.line || '默认',
    Value: toDnspodValue(input.data),
    TTL: input.ttl
  };
  if (
    input.data.kind === 'mail' ||
    (input.data.kind === 'svc' &&
      (input.type === 'MX' || input.type === 'HTTPS' || input.type === 'SVCB'))
  ) {
    payload.MX = input.data.priority;
  }
  if (input.remark !== undefined) payload.Remark = input.remark;
  return payload;
};
