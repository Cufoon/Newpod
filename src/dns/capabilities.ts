import type { RecordType } from './types';
import { RECORD_TYPES } from './types';

/**
 * 供应商能力声明。UI 只依据能力决定显示哪些控件与操作，
 * 不判断「当前是哪家供应商」。
 */
export interface ProviderCapabilities {
  supportedRecordTypes: readonly RecordType[];
  /** 是否支持暂停 / 恢复单条解析（如 DNSPod Status） */
  canToggleEnabled: boolean;
  /** 是否支持 CDN 代理开关（如 Cloudflare proxied） */
  canToggleProxied: boolean;
  /** 允许开启代理的记录类型；仅在 canToggleProxied 为 true 时生效 */
  proxiableTypes?: readonly RecordType[];
  /** 是否支持解析线路（如 DNSPod 线路） */
  supportsRecordLine: boolean;
  /** 可选线路列表，UI 可允许自定义输入其他线路 */
  recordLines?: readonly string[];
  /** 是否可设置 Zone 备注 */
  supportsZoneRemark: boolean;
  /** TTL 范围约束；allowAuto 表示 0（自动）是否合法 */
  ttlRange?: { min: number; max: number; allowAuto?: boolean };
}

export const defaultCapabilities = (): ProviderCapabilities => ({
  supportedRecordTypes: RECORD_TYPES,
  canToggleEnabled: false,
  canToggleProxied: false,
  supportsRecordLine: false,
  supportsZoneRemark: false
});
