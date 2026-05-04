export type DNSRecordType =
  | 'A'
  | 'AAAA'
  | 'CNAME'
  | 'TXT'
  | 'MX'
  | 'NS'
  | 'CAA'
  | 'HTTPS'
  | 'SRV'
  | 'SPF'
  | 'SVCB';

export interface DNSRecord {
  id: string;
  name: string;
  type: DNSRecordType;
  value: string;
  ttl: number;
  priority?: number;
  weight?: number;
  port?: number;
  line?: string;
  status?: string;
  proxied?: boolean;
  mx?: number;
}

export interface DNSRecordUI {
  RecordId: number;
  Name: string;
  Type: string;
  Value: string;
  TTL: number;
  MX?: number;
  Weight?: number;
  Port?: number;
  Line?: string;
  Status?: string;
  UpdatedOn?: string;
}

export interface DomainInfo {
  id: string;
  name: string;
  punycode?: string;
  remark?: string;
  status: string;
  createdOn?: string;
}

export interface DNSProvider {
  getDomainList(): Promise<[DomainInfo[], boolean]>;
  getDomainId?(domainName: string): Promise<[string, boolean]>;
  getRecordList(domainId: string): Promise<[DNSRecord[], boolean]>;
  addRecord(
    domainId: string,
    record: Omit<DNSRecord, 'id' | 'status'>
  ): Promise<[DNSRecord | null, boolean]>;
  updateRecord(
    domainId: string,
    recordId: string,
    record: Partial<DNSRecord>
  ): Promise<[DNSRecord | null, boolean]>;
  deleteRecord(domainId: string, recordId: string): Promise<boolean>;
  setRecordStatus(
    domainId: string,
    recordId: string,
    status: string
  ): Promise<boolean>;
}