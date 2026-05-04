import { requestGet, requestPost, requestPut, requestDelete } from './request';

export interface CloudflareZone {
  id: string;
  name: string;
  status: string;
  paused: boolean;
  type: string;
  development_mode: number;
  original_dns_host: string | null;
  original_registered_at: string | null;
  original_renewal_price: string | null;
  created_on: string;
  modified_on: string;
  line: string;
  account: {
    id: string;
    name: string;
  };
  vaa_enabled: boolean;
  beta: boolean;
}

export interface CloudflareDNSRecord {
  id: string;
  zone_id: string;
  zone_name: string;
  name: string;
  type: string;
  content: string;
  proxiable: boolean;
  proxied: boolean;
  ttl: number;
  priority?: number;
  settings: Record<string, unknown> | null;
  tags: string[];
  comment: string | null;
  created_on: string;
  modified_on: string;
  meta?: Record<string, unknown>;
  comment_modified_on?: string;
  tags_modified_on?: string;
  data?: {
    priority?: number;
    weight?: number;
    port?: number;
    target?: string;
    flags?: number;
    tag?: string;
    value?: string;
    algorithm?: number;
    certificate?: string;
  };
}

export interface CloudflareListResponse<T> {
  result: T[];
  result_info: {
    count: number;
    page: number;
    per_page: number;
    total_count: number;
    total_pages: number;
  };
  success: boolean;
  errors: { code: number; message: string }[];
  messages: { code: number; message: string }[];
}

export interface CloudflareSingleResponse<T> {
  result: T | null;
  success: boolean;
  errors: { code: number; message: string }[];
  messages: { code: number; message: string }[];
}

const BASE_URL = '/cloudflare-api';

const getHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json'
});

export const CloudflareAPI = {
  getZones: async (token: string, accountId?: string) => {
    const url = accountId
      ? `${BASE_URL}/zones?account.id=${encodeURIComponent(accountId)}`
      : `${BASE_URL}/zones`;
    const [data] = await requestGet<CloudflareListResponse<CloudflareZone>>(
      url,
      { headers: getHeaders(token) }
    );
    return [data?.result ?? [], data?.success ?? false] as const;
  },

  getZone: async (token: string, zoneId: string) => {
    const [data] = await requestGet<CloudflareSingleResponse<CloudflareZone>>(
      `${BASE_URL}/zones/${zoneId}`,
      { headers: getHeaders(token) }
    );
    return [data?.result ?? null, data?.success ?? false] as const;
  },

  getZoneByName: async (token: string, domainName: string, accountId?: string) => {
    const url = `${BASE_URL}/zones?name=${encodeURIComponent(domainName)}${accountId ? `&account.id=${encodeURIComponent(accountId)}` : ''}`;
    console.log('[Cloudflare API] getZoneByName URL:', url);
    const [data, err] = await requestGet<CloudflareListResponse<CloudflareZone>>(
      url,
      { headers: getHeaders(token) }
    );
    console.log('[Cloudflare API] getZoneByName Response:', data, err);
    const zone = data?.result?.[0];
    return [zone ?? null, data?.success ?? false] as const;
  },

  getDNSRecords: async (token: string, zoneId: string) => {
    const url = `${BASE_URL}/zones/${zoneId}/dns_records`;
    console.log('[Cloudflare API] Request URL:', url);
    const [data, err] = await requestGet<CloudflareListResponse<CloudflareDNSRecord>>(
      url,
      { headers: getHeaders(token) }
    );
    console.log('[Cloudflare API] Response:', data, err);
    return [data?.result ?? [], data?.success ?? false] as const;
  },

  getDNSRecord: async (token: string, zoneId: string, recordId: string) => {
    const [data] = await requestGet<CloudflareSingleResponse<CloudflareDNSRecord>>(
      `${BASE_URL}/zones/${zoneId}/dns_records/${recordId}`,
      { headers: getHeaders(token) }
    );
    return [data?.result ?? null, data?.success ?? false] as const;
  },

  createDNSRecord: async (
    token: string,
    zoneId: string,
    record: Omit<CloudflareDNSRecord, 'id' | 'zone_id' | 'zone_name' | 'created_on' | 'modified_on' | 'comment' | 'tags'>
  ) => {
    const [data] = await requestPost<
      Omit<CloudflareDNSRecord, 'id' | 'zone_id' | 'zone_name' | 'created_on' | 'modified_on' | 'comment' | 'tags'>,
      CloudflareSingleResponse<CloudflareDNSRecord>
    >(`${BASE_URL}/zones/${zoneId}/dns_records`, record, {
      headers: getHeaders(token)
    });
    return [data?.result ?? null, data?.success ?? false] as const;
  },

  updateDNSRecord: async (
    token: string,
    zoneId: string,
    recordId: string,
    record: Partial<Omit<CloudflareDNSRecord, 'id' | 'zone_id' | 'zone_name' | 'created_on' | 'modified_on'>>
  ) => {
    const [data] = await requestPut<
      Partial<Omit<CloudflareDNSRecord, 'id' | 'zone_id' | 'zone_name' | 'created_on' | 'modified_on'>>,
      CloudflareSingleResponse<CloudflareDNSRecord>
    >(`${BASE_URL}/zones/${zoneId}/dns_records/${recordId}`, record, {
      headers: getHeaders(token)
    });
    return [data?.result ?? null, data?.success ?? false] as const;
  },

  deleteDNSRecord: async (token: string, zoneId: string, recordId: string) => {
    const [data] = await requestDelete(
      `${BASE_URL}/zones/${zoneId}/dns_records/${recordId}`,
      { headers: getHeaders(token) }
    );
    return (data as { success?: boolean })?.success ?? false;
  }
};