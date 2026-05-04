import {
  CloudflareAPI,
  type CloudflareZone,
  type CloudflareDNSRecord
} from './cloudflare';
import type {
  DNSProvider,
  DNSRecord,
  DNSRecordUI,
  DomainInfo
} from './dns-provider';

export const recordToUI = (record: DNSRecord): DNSRecordUI => {
  let status = record.status;
  if (status === 'enabled') status = 'ENABLE';
  else if (status === 'disabled') status = 'DISABLE';
  
  const result: DNSRecordUI = {
    RecordId: parseInt(record.id) || 0,
    Name: record.name,
    Type: record.type,
    Value: record.value,
    TTL: record.ttl,
    MX: record.type === 'MX' ? record.priority : undefined,
    Weight: record.weight,
    Port: record.port,
    Line: record.line,
    Status: status
  };
  
  // For SRV records, show priority/weight/port in a more readable format
  if (record.type === 'SRV' && (record.priority !== undefined || record.weight !== undefined || record.port !== undefined)) {
    const parts = [];
    if (record.priority !== undefined) parts.push(`优先级: ${record.priority}`);
    if (record.weight !== undefined) parts.push(`权重: ${record.weight}`);
    if (record.port !== undefined) parts.push(`端口: ${record.port}`);
    if (parts.length > 0) {
      result.Value = `${record.value} (${parts.join(', ')})`;
    }
  }
  
  return result;
};

export class CloudflareService implements DNSProvider {
  constructor(private token: string, private accountId?: string) {}

  async getDomainList(): Promise<[DomainInfo[], boolean]> {
    const [zones, success] = await CloudflareAPI.getZones(this.token, this.accountId);
    if (!success) return [[], false];
    const list: DomainInfo[] = zones.map((zone: CloudflareZone) => ({
      id: zone.id,
      name: zone.name,
      punycode: zone.name,
      remark: zone.account.name,
      status: zone.paused ? 'DISABLE' : 'ENABLE',
      createdOn: zone.created_on
    }));
    return [list, true];
  }

  async getZoneIdByDomain(domainName: string): Promise<[string, boolean]> {
    const [zone, success] = await CloudflareAPI.getZoneByName(this.token, domainName, this.accountId);
    if (!success || !zone) return ['', false];
    return [zone.id, true];
  }

  async getDomainId(domainName: string): Promise<[string, boolean]> {
    console.log('[Cloudflare] getDomainId called with domainName:', domainName);
    const result = await this.getZoneIdByDomain(domainName);
    console.log('[Cloudflare] getDomainId result:', result);
    return result;
  }

  async getRecordList(zoneId: string): Promise<[DNSRecord[], boolean]> {
    console.log('[Cloudflare] getRecordList called with zoneId:', zoneId);
    const [records, success] = await CloudflareAPI.getDNSRecords(
      this.token,
      zoneId
    );
    console.log('[Cloudflare] getRecordList API result:', records, success);
    if (!success) return [[], false];
    console.log('[Cloudflare] records array:', records);
    const list: DNSRecord[] = records.map((r: CloudflareDNSRecord) => {
      console.log('[Cloudflare] processing record:', r);
      const record: DNSRecord = {
        id: r.id,
        name: r.name,
        type: r.type as DNSRecord['type'],
        value: r.content,
        ttl: r.ttl,
        priority: r.priority,
        status: r.proxied ? 'enabled' : 'disabled',
        proxied: r.proxied
      };

      // Handle SRV records - data contains priority, weight, port, target
      if (r.type === 'SRV' && r.data) {
        record.priority = r.data.priority ?? record.priority;
        record.weight = r.data.weight;
        record.port = r.data.port;
        record.value = r.data.target || r.content;
      }

      // Handle CAA records - data contains flags, tag, value
      if (r.type === 'CAA' && r.data) {
        record.value = `${r.data.flags} ${r.data.tag} "${r.data.value || ''}"`;
      }

      // Handle HTTPS/SVCB records - data contains priority, target, params
      if ((r.type === 'HTTPS' || r.type === 'SVCB') && r.data) {
        record.priority = r.data.priority ?? record.priority;
        record.value = r.data.target || r.content;
      }

      return record;
    });
    console.log('[Cloudflare] final list:', list);
    return [list, true];
  }

  async addRecord(
    zoneId: string,
    record: Omit<DNSRecord, 'id' | 'status'>
  ): Promise<[DNSRecord | null, boolean]> {
    const createData: {
      name: string;
      type: string;
      content: string;
      ttl: number;
      proxied: boolean;
      proxiable: boolean;
      settings: null;
      priority?: number;
      data?: Record<string, unknown>;
    } = {
      name: record.name,
      type: record.type,
      content: record.value,
      ttl: record.ttl,
      proxied: record.proxied ?? false,
      proxiable: true,
      settings: null
    };

    if (record.type === 'MX' || record.type === 'SRV' || record.type === 'HTTPS' || record.type === 'SVCB') {
      createData.priority = record.priority ?? 10;
    }

    // For SRV records, add weight and port to data field
    if (record.type === 'SRV') {
      createData.data = {
        priority: record.priority ?? 10,
        weight: record.weight ?? 0,
        port: record.port ?? 0,
        target: record.value
      };
      createData.content = record.value; // target is in data, content can be empty or target
    }

    const [result, success] = await CloudflareAPI.createDNSRecord(
      this.token,
      zoneId,
      createData
    );
    if (!success || !result) return [null, false];
    return [
      { ...record, id: result.id, status: result.proxied ? 'enabled' : 'disabled' },
      true
    ];
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    record: Partial<DNSRecord>
  ): Promise<[DNSRecord | null, boolean]> {
    const updateData: {
      name?: string;
      type?: string;
      content?: string;
      ttl?: number;
      proxied?: boolean;
      priority?: number;
      data?: Record<string, unknown>;
    } = {};

    if (record.name !== undefined) updateData.name = record.name;
    if (record.type !== undefined) updateData.type = record.type;
    if (record.value !== undefined) updateData.content = record.value;
    if (record.ttl !== undefined) updateData.ttl = record.ttl;
    if (record.proxied !== undefined) updateData.proxied = record.proxied;
    if (record.priority !== undefined && (record.type === 'MX' || record.type === 'SRV' || record.type === 'HTTPS' || record.type === 'SVCB')) {
      updateData.priority = record.priority;
    }

    // For SRV records, add weight and port to data field
    if (record.type === 'SRV' || (record.value !== undefined && record.priority !== undefined)) {
      const isSRV = record.type === 'SRV' || (updateData.type === 'SRV');
      if (isSRV) {
        updateData.data = {
          priority: record.priority ?? updateData.priority ?? 10,
          weight: record.weight ?? 0,
          port: record.port ?? 0,
          target: record.value ?? updateData.content ?? ''
        };
        updateData.content = record.value ?? updateData.content ?? '';
      }
    }

    const [result, success] = await CloudflareAPI.updateDNSRecord(
      this.token,
      zoneId,
      recordId,
      updateData
    );
    if (!success || !result) return [null, false];
    return [{ ...record, id: recordId } as DNSRecord, true];
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<boolean> {
    return await CloudflareAPI.deleteDNSRecord(this.token, zoneId, recordId);
  }

  async setRecordStatus(
    zoneId: string,
    recordId: string,
    status: string
  ): Promise<boolean> {
    const isProxied = status === 'ENABLE';
    const [, success] = await CloudflareAPI.updateDNSRecord(
      this.token,
      zoneId,
      recordId,
      { proxied: isProxied }
    );
    return success;
  }
}
