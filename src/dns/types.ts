/** 供应商标识，由注册表自由扩展，核心层不枚举具体供应商 */
export type ProviderId = string;

export const RECORD_TYPES = [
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
] as const;

export type RecordType = (typeof RECORD_TYPES)[number];

/**
 * 结构化记录值。把「记录值」按语义建模，而不是让所有记录类型共用一个字符串。
 * 单值类型（A/AAAA/CNAME/TXT/...）用 single；复合类型各自拥有独立字段。
 */
export type RecordData =
  | { kind: 'single'; value: string }
  | { kind: 'mail'; priority: number; exchange: string }
  | { kind: 'caa'; flag: number; tag: string; value: string }
  | {
      kind: 'srv';
      priority: number;
      weight: number;
      port: number;
      target: string;
    }
  | { kind: 'svc'; priority: number; target: string; params: string }
  | {
      kind: 'ds';
      keyTag: number;
      algorithm: number;
      digestType: number;
      digest: string;
    }
  | {
      kind: 'tlsa';
      usage: number;
      selector: number;
      matchingType: number;
      certificate: string;
    }
  | {
      kind: 'sshfp';
      algorithm: number;
      fpType: number;
      fingerprint: string;
    };

export type RecordDataKind = RecordData['kind'];

export type ZoneStatus = 'active' | 'paused' | 'pending' | 'unknown';

/** 域名 / Zone，与供应商内部表示解耦 */
export interface DNSZone {
  /** 供应商内部标识，对 UI 不透明；调用 Provider 接口时必须原样回传 */
  id: string;
  /** 域名，如 example.com */
  name: string;
  status: ZoneStatus;
  remark?: string;
  createdAt?: string;
  /** 该 Zone 的默认 TTL 提示（如果供应商提供） */
  defaultTTL?: number;
  /** 供应商扩展字段逃生舱，UI 不得直接依赖 */
  providerMeta?: Record<string, unknown>;
}

/** 规范化解析记录 */
export interface DNSRecord {
  /** 供应商原始字符串 ID，UI 不得假设其为数字 */
  id: string;
  /** 所属 Zone 的 id（与 DNSZone.id 一致） */
  zoneId: string;
  /** 完整主机名（FQDN，不含末尾点），主域名用域名本身表示，如 example.com */
  name: string;
  type: RecordType;
  /** TTL（秒）；0 表示由供应商自动决定 */
  ttl: number;
  /** 是否参与解析：对应 DNSPod 的 ENABLE/DISABLE；无此概念的供应商恒为 true */
  enabled: boolean;
  data: RecordData;
  /** 解析线路（DNSPod 特有，其他供应商忽略） */
  line?: string;
  /** CDN 代理开关（Cloudflare 特有，与 enabled 语义完全不同） */
  proxied?: boolean;
  remark?: string;
  createdAt?: string;
  updatedAt?: string;
  /** 供应商扩展字段逃生舱，UI 不得直接依赖 */
  providerMeta?: Record<string, unknown>;
}

export type CreateRecordInput = Pick<
  DNSRecord,
  'name' | 'type' | 'ttl' | 'data'
> &
  Partial<Pick<DNSRecord, 'line' | 'proxied' | 'remark'>>;

export type UpdateRecordPatch = Partial<
  Pick<
    DNSRecord,
    'name' | 'type' | 'ttl' | 'enabled' | 'data' | 'line' | 'proxied' | 'remark'
  >
>;
