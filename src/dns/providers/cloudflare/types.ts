/** Cloudflare API v4 的精简 DTO，仅在本供应商目录内使用 */

export interface CloudflareZoneDTO {
  id: string;
  name: string;
  status: string;
  paused: boolean;
  created_on?: string;
  account?: { id: string; name: string };
}

export interface CloudflareRecordDataDTO {
  priority?: number;
  weight?: number;
  port?: number;
  target?: string;
  flags?: number;
  tag?: string;
  value?: string;
  [key: string]: unknown;
}

export interface CloudflareRecordDTO {
  id: string;
  zone_id?: string;
  name: string;
  type: string;
  content: string;
  proxied?: boolean;
  proxiable?: boolean;
  ttl: number;
  priority?: number;
  data?: CloudflareRecordDataDTO;
  comment?: string | null;
  created_on?: string;
  modified_on?: string;
}

export interface CloudflareError {
  code: number;
  message: string;
}

export interface CloudflareListResponse<T> {
  result: T[];
  result_info?: {
    page: number;
    per_page: number;
    total_pages: number;
    total_count: number;
  };
  success: boolean;
  errors?: CloudflareError[];
}

export interface CloudflareSingleResponse<T> {
  result: T | null;
  success: boolean;
  errors?: CloudflareError[];
}

export interface CloudflareRecordInput {
  name: string;
  type: string;
  content: string;
  ttl: number;
  proxied: boolean;
  priority?: number;
  data?: CloudflareRecordDataDTO;
  comment?: string;
}
