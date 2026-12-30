import axios from 'axios';
import { classifyCloudflareError } from '../../error-kind';
import { fail, ok, type DNSErrorKind, type Result } from '../../result';
import type {
  CloudflareError,
  CloudflareListResponse,
  CloudflareRecordDTO,
  CloudflareRecordInput,
  CloudflareSingleResponse,
  CloudflareZoneDTO
} from './types';

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/cloudflare-api`;

interface AxiosFailure {
  message?: string;
  response?: { status?: number; data?: { errors?: CloudflareError[] } };
}

const errorResult = <T>(error: AxiosFailure): Result<T> => {
  const httpStatus = error.response?.status;
  const codes = error.response?.data?.errors?.map((item) => item.code) ?? [];
  const first = error.response?.data?.errors?.[0];
  const kind: DNSErrorKind =
    httpStatus !== undefined
      ? classifyCloudflareError(httpStatus, codes)
      : 'network';
  return fail('cloudflare', first?.message || error.message || 'Cloudflare 请求失败', {
    kind,
    ...(first !== undefined ? { code: String(first.code) } : {}),
    ...(httpStatus !== undefined ? { httpStatus } : {})
  });
};

export class CloudflareClient {
  constructor(
    private readonly token: string,
    private readonly accountId?: string,
    private readonly apiBase: string = API_BASE
  ) {}

  private headers() {
    return { Authorization: `Bearer ${this.token}` };
  }

  private async get<T>(path: string): Promise<Result<T>> {
    try {
      const res = await axios.get<T>(`${this.apiBase}${path}`, {
        headers: this.headers()
      });
      return ok(res.data);
    } catch (e) {
      return errorResult<T>(e as AxiosFailure);
    }
  }

  private async request<TReq, TRes>(
    method: 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: TReq
  ): Promise<Result<TRes>> {
    try {
      const res = await axios.request<TRes>({
        method,
        url: `${this.apiBase}${path}`,
        headers: this.headers(),
        data: body
      });
      return ok(res.data);
    } catch (e) {
      return errorResult<TRes>(e as AxiosFailure);
    }
  }

  private checkError<
    T extends { success: boolean; errors?: { code: number; message: string }[] }
  >(res: Result<T>): Result<T> {
    if (!res.ok) return res;
    if (!res.data.success) {
      const first = res.data.errors?.[0];
      const codes = (res.data.errors ?? []).map((item) => item.code);
      return fail(
        'cloudflare',
        first?.message || 'Cloudflare API 调用失败',
        {
          kind: classifyCloudflareError(undefined, codes),
          ...(first !== undefined ? { code: String(first.code) } : {})
        }
      );
    }
    return res;
  }

  async listZones(): Promise<Result<CloudflareZoneDTO[]>> {
    const all: CloudflareZoneDTO[] = [];
    let page = 1;
    for (;;) {
      const query = new URLSearchParams({
        page: String(page),
        per_page: '50',
        ...(this.accountId ? { 'account.id': this.accountId } : {})
      });
      const res = this.checkError(
        await this.get<CloudflareListResponse<CloudflareZoneDTO>>(`/zones?${query}`)
      );
      if (!res.ok) return res;
      all.push(...res.data.result);
      const totalPages = res.data.result_info?.total_pages ?? 1;
      if (page >= totalPages || res.data.result.length === 0) break;
      page += 1;
    }
    return ok(all);
  }

  async listRecords(zoneId: string): Promise<Result<CloudflareRecordDTO[]>> {
    const all: CloudflareRecordDTO[] = [];
    let page = 1;
    for (;;) {
      const res = this.checkError(
        await this.get<CloudflareListResponse<CloudflareRecordDTO>>(
          `/zones/${encodeURIComponent(zoneId)}/dns_records?page=${page}&per_page=100`
        )
      );
      if (!res.ok) return res;
      all.push(...res.data.result);
      const totalPages = res.data.result_info?.total_pages ?? 1;
      if (page >= totalPages || res.data.result.length === 0) break;
      page += 1;
    }
    return ok(all);
  }

  async createRecord(
    zoneId: string,
    record: CloudflareRecordInput
  ): Promise<Result<CloudflareRecordDTO>> {
    const res = this.checkError(
      await this.request<CloudflareRecordInput, CloudflareSingleResponse<CloudflareRecordDTO>>(
        'post',
        `/zones/${encodeURIComponent(zoneId)}/dns_records`,
        record
      )
    );
    if (!res.ok) return res;
    if (!res.data.result) return fail('cloudflare', '创建记录未返回数据', { kind: 'network' });
    return ok(res.data.result);
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    patch: Partial<CloudflareRecordInput>
  ): Promise<Result<CloudflareRecordDTO>> {
    const res = this.checkError(
      await this.request<
        Partial<CloudflareRecordInput>,
        CloudflareSingleResponse<CloudflareRecordDTO>
      >(
        'patch',
        `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`,
        patch
      )
    );
    if (!res.ok) return res;
    if (!res.data.result) return fail('cloudflare', '更新记录未返回数据', { kind: 'network' });
    return ok(res.data.result);
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
    const res = this.checkError(
      await this.request<never, CloudflareSingleResponse<unknown>>(
        'delete',
        `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`
      )
    );
    if (!res.ok) return res;
    return ok(undefined);
  }
}
