import type { ProviderCapabilities } from './capabilities';
import type { Result } from './result';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  ProviderId,
  UpdateRecordPatch
} from './types';

export interface CredentialField {
  key: string;
  label: string;
  placeholder?: string;
  inputType?: 'text' | 'password';
  required?: boolean;
  help?: string;
}

export type CredentialValues = Record<string, string>;

/**
 * 所有 DNS 供应商必须实现的统一契约。
 * 约定：
 * - zoneId 对 UI 不透明，必须原样回传；
 * - 记录名统一为完整主机名（FQDN，不含末尾点）；
 * - 所有失败以 Result.error 返回，不抛异常交由 UI；
 * - listRecords 由实现负责拉全部分页。
 */
export interface DNSProvider {
  readonly id: ProviderId;
  readonly name: string;
  readonly capabilities: ProviderCapabilities;
  /** 可选：按具体 Zone 返回能力（聚合供应商按所属账户解析）；未实现时退回 capabilities */
  capabilitiesFor?(zoneId?: string): ProviderCapabilities;
  listZones(): Promise<Result<DNSZone[]>>;
  listRecords(zoneId: string): Promise<Result<DNSRecord[]>>;
  /** 可选：按 ID 获取单条记录；未实现时调用方可退回 listRecords */
  getRecord?(
    zoneId: string,
    recordId: string
  ): Promise<Result<DNSRecord | undefined>>;
  createRecord(
    zoneId: string,
    input: CreateRecordInput
  ): Promise<Result<DNSRecord>>;
  updateRecord(
    zoneId: string,
    recordId: string,
    patch: UpdateRecordPatch
  ): Promise<Result<DNSRecord>>;
  deleteRecord(zoneId: string, recordId: string): Promise<Result<void>>;
}

/** 供应商元数据与构造函数，注册表通过它把供应商接入整个面板 */
export interface ProviderDescriptor {
  id: ProviderId;
  name: string;
  description: string;
  credentialFields: CredentialField[];
  create(credentials: CredentialValues): DNSProvider;
}
