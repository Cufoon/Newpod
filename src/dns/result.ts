import type { ProviderId } from './types';

export interface DNSError {
  providerId: ProviderId;
  message: string;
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
  extra?: { code?: string; httpStatus?: number }
): Result<T> => ({
  ok: false,
  error: { providerId, message, ...extra }
});

export const isOk = <T>(result: Result<T>): result is { ok: true; data: T } =>
  result.ok;
