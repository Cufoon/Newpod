/** 腾讯云 DNSPod API 的精简 DTO，仅在本供应商目录内使用 */

export interface DomainListItem {
  Name: string;
  Punycode?: string;
  Remark?: string;
  Status?: string;
  CreatedOn?: string;
  TTL?: number;
}

export interface DescribeDomainListResponse {
  DomainList?: DomainListItem[];
  TotalCount?: number;
  RequestId?: string;
  Error?: ApiError;
}

export interface DescribeDomainResponse {
  DomainInfo?: { TTL?: number; Name?: string };
  RequestId?: string;
  Error?: ApiError;
}

export interface RecordListItem {
  RecordId: number;
  Name: string;
  Type: string;
  Value: string;
  TTL: number;
  MX?: number;
  Line?: string;
  Status?: string;
  Remark?: string;
  UpdatedOn?: string;
}

export interface DescribeRecordListResponse {
  RecordList?: RecordListItem[];
  TotalCount?: number;
  RequestId?: string;
  Error?: ApiError;
}

export interface CreateRecordResponse {
  RecordId?: number;
  RequestId?: string;
  Error?: ApiError;
}

export interface ModifyRecordResponse {
  RecordId?: number;
  RequestId?: string;
  Error?: ApiError;
}

export interface SimpleResponse {
  RequestId?: string;
  Error?: ApiError;
}

export interface ApiError {
  Code?: string;
  Message?: string;
}

export interface GlobalResponse<T> {
  Response: T;
}
