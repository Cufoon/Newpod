import axios from 'axios';
import { fail, ok, type Result } from '../../result';
import type {
  CloudflareListResponse,
  CloudflareRecordDTO,
  CloudflareRecordInput,
  CloudflareSingleResponse,
  CloudflareZoneDTO
} from './types';

const API_BASE = './cloudflare-api';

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
      const err = e as { message?: string; response?: { status?: number } };
      return fail('cloudflare', err.message || 'Cloudflare 请求失败', {
        httpStatus: err.response?.status
      });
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
      const err = e as { message?: string; response?: { status?: number } };
      return fail('cloudflare', err.message || 'Cloudflare 请求失败', {
        httpStatus: err.response?.status
      });
    }
  }

  private checkError<T extends { success: boolean; errors?: { code: number; message: string }[] }>(
    res: Result<T>
  ): Result<T> {
    if (!res.ok) return res;
    if (!res.data.success) {
      const first = res.data.errors?.[0];
      return fail(
        'cloudflare',
        first?.message || 'Cloudflare API 调用失败',
        first ? { code: String(first.code) } : undefined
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
    if (!res.data.result) return fail('cloudflare', '创建记录未返回数据');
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
    if (!res.data.result) return fail('cloudflare', '更新记录未返回数据');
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
