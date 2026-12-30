import axios from 'axios';
import { fail, ok, type Result } from '../../result';
import { getTC3Authorization } from './signature';
import type { GlobalResponse } from './types';

const ENDPOINT = 'dnspod.tencentcloudapi.com';
const SERVICE = 'dnspod';
const REGION = 'ap-guangzhou';
const VERSION = '2021-03-23';
const API_BASE = './api';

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
      return fail('dnspod', `签名失败: ${(e as Error).message}`);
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
        return fail('dnspod', `${action} 返回空响应`);
      }
      if (data.Error) {
        return fail('dnspod', data.Error.Message || `${action} 调用失败`, {
          code: data.Error.Code
        });
      }
      return ok(data);
    } catch (e) {
      const err = e as { message?: string; response?: { status?: number } };
      return fail('dnspod', err.message || `${action} 请求失败`, {
        httpStatus: err.response?.status
      });
    }
  }
}
