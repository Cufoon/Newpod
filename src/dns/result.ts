import type { ProviderId } from './types';

/** 供应商错误的语义分类，供 UI 决定是否需要引导重新配置等处理 */
export type DNSErrorKind =
  | 'auth'
  | 'rate_limit'
  | 'not_found'
  | 'validation'
  | 'network'
  | 'unknown';

export interface DNSError {
  providerId: ProviderId;
  message: string;
  kind: DNSErrorKind;
  code?: string;
  httpStatus?: number;
}

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: DNSError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });

export const fail = <T = never>(
  providerId: ProviderId,
  message: string,
  extra?: {
    kind?: DNSErrorKind;
    code?: string;
    httpStatus?: number;
  }
): Result<T> => ({
  ok: false,
  error: {
    providerId,
    message,
    kind: extra?.kind ?? 'unknown',
    ...(extra?.code !== undefined ? { code: extra.code } : {}),
    ...(extra?.httpStatus !== undefined ? { httpStatus: extra.httpStatus } : {})
  }
});

export const isOk = <T>(result: Result<T>): result is { ok: true; data: T } =>
  result.ok;
