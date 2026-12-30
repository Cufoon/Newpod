import type { DNSErrorKind } from './result';

/** 按 HTTP 状态码归类错误，无法判定时返回 undefined */
export const classifyHttpStatus = (
  status?: number
): DNSErrorKind | undefined => {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limit';
  if (status !== undefined && status >= 400 && status < 500) {
    return 'validation';
  }
  if (status !== undefined && status >= 500) return 'network';
  return undefined;
};

/** 腾讯云 DNSPod 业务错误码归类 */
export const classifyDnspodCode = (
  code?: string
): DNSErrorKind | undefined => {
  if (!code) return undefined;
  if (/^AuthFailure/i.test(code)) return 'auth';
  if (/LimitExceeded|RequestLimit|TooManyRequests/i.test(code)) {
    return 'rate_limit';
  }
  if (/NotFound|NotExist/i.test(code)) return 'not_found';
  if (
    /^(InvalidParameter|MissingParameter|Unsupported|InvalidRecord|InvalidDomain|InvalidLine|InvalidTTL)/i.test(
      code
    )
  ) {
    return 'validation';
  }
  return undefined;
};

/** Cloudflare API v4 错误码归类（优先用 HTTP 状态，其次用错误码） */
export const classifyCloudflareError = (
  httpStatus?: number,
  codes: number[] = []
): DNSErrorKind => {
  const cfAuthCodes = new Set([
    1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
    9109, 10000, 10001
  ]);
  if (codes.some((code) => cfAuthCodes.has(code))) return 'auth';
  return (
    classifyHttpStatus(httpStatus) ??
    (codes.includes(81044) ? 'rate_limit' : 'unknown')
  );
};
