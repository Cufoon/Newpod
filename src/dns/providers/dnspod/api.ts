import axios from 'axios';
import { classifyDnspodCode, classifyHttpStatus } from '../../error-kind';
import { fail, ok, type DNSErrorKind, type Result } from '../../result';
import { getTC3Authorization } from './signature';
import type { GlobalResponse } from './types';

const ENDPOINT = 'dnspod.tencentcloudapi.com';
const SERVICE = 'dnspod';
const REGION = 'ap-guangzhou';
const VERSION = '2021-03-23';
const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/api`;

interface TencentErrorBody {
  Response?: {
    Error?: { Code?: string; Message?: string };
  };
}

const toErrorResult = <T>(
  action: string,
  error: {
    message?: string;
    response?: { status?: number; data?: unknown };
  }
): Result<T> => {
  const httpStatus = error.response?.status;
  const body = error.response?.data as TencentErrorBody | undefined;
  const apiError = body?.Response?.Error;
  const code = apiError?.Code;
  const kind: DNSErrorKind =
    classifyDnspodCode(code) ??
    classifyHttpStatus(httpStatus) ??
    (httpStatus === undefined ? 'network' : 'unknown');
  return fail('dnspod', apiError?.Message || error.message || `${action} 请求失败`, {
    kind,
    ...(code !== undefined ? { code } : {}),
    ...(httpStatus !== undefined ? { httpStatus } : {})
  });
};

export class DnspodClient {
  constructor(
    private readonly secretId: string,
    private readonly secretKey: string,
    private readonly apiBase: string = API_BASE
  ) {}

  async call<TReq extends object, TRes extends object>(
    action: string,
    payload?: TReq
  ): Promise<Result<TRes>> {
    const body = payload ? JSON.stringify(payload) : '';
    const timestamp = Math.floor(Date.now() / 1000);
    let authorization: string;
    try {
      authorization = await getTC3Authorization(
        {
          endpoint: ENDPOINT,
          service: SERVICE,
          region: REGION,
          action,
          version: VERSION
        },
        timestamp,
        body,
        this.secretId,
        this.secretKey
      );
    } catch (e) {
      return fail('dnspod', `签名失败: ${(e as Error).message}`, {
        kind: 'validation'
      });
    }

    try {
      const response = await axios.post<GlobalResponse<TRes>>(
        this.apiBase,
        payload ?? {},
        {
          headers: {
            Authorization: authorization,
            'Content-Type': 'application/json; charset=utf-8',
            'X-TC-Action': action,
            'X-TC-Timestamp': String(timestamp),
            'X-TC-Version': VERSION,
            'X-TC-Region': REGION
          }
        }
      );
      const data = response.data?.Response as
        | (TRes & { Error?: { Code?: string; Message?: string } })
        | undefined;
      if (!data) {
        return fail('dnspod', `${action} 返回空响应`, { kind: 'network' });
      }
      if (data.Error) {
        return fail('dnspod', data.Error.Message || `${action} 调用失败`, {
          kind: classifyDnspodCode(data.Error.Code),
          ...(data.Error.Code !== undefined ? { code: data.Error.Code } : {})
        });
      }
      return ok(data);
    } catch (e) {
      return toErrorResult<TRes>(action, e as Parameters<typeof toErrorResult>[1]);
    }
  }
}
