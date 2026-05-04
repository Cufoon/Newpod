import { DnspodAPI } from './dnspod';
import type {
  DNSProvider,
  DNSRecord,
  DNSRecordUI,
  DomainInfo
} from './dns-provider';

export const recordToUI = (record: DNSRecord): DNSRecordUI => ({
  RecordId: parseInt(record.id) || 0,
  Name: record.name,
  Type: record.type,
  Value: record.value,
  TTL: record.ttl,
  MX: record.priority,
  Line: record.line,
  Status: record.status
});

export class DNSPodService implements DNSProvider {
  async getDomainList(): Promise<[DomainInfo[], boolean]> {
    const [d] = await DnspodAPI.getDomainList();
    if (!d) return [[], false];
    const list: DomainInfo[] = (d.DomainList || []).map((item) => ({
      id: item.Name!,
      name: item.Name!,
      punycode: item.Punycode,
      remark: item.Remark,
      status: item.Status || 'enabled',
      createdOn: item.CreatedOn
    }));
    return [list, true];
  }

  async getDomainId(domainName: string): Promise<[string, boolean]> {
    return [domainName, true];
  }

  async getRecordList(domain: string): Promise<[DNSRecord[], boolean]> {
    const [d] = await DnspodAPI.getRecordListOfDomain(domain);
    if (!d) return [[], false];
    const list: DNSRecord[] = (d.RecordList || [])
      .filter((r) => !(r.Type === 'NS' && r.Name === '@'))
      .map((item) => ({
        id: String(item.RecordId!),
        name: item.Name!,
        type: item.Type as DNSRecord['type'],
        value: item.Value!,
        ttl: item.TTL!,
        priority: item.MX,
        line: item.Line,
        status: item.Status
      }));
    return [list, true];
  }

  async addRecord(
    domain: string,
    record: Omit<DNSRecord, 'id' | 'status'>
  ): Promise<[DNSRecord | null, boolean]> {
    const [d] = await DnspodAPI.addRecord({
      Domain: domain,
      RecordType: record.type,
      RecordLine: record.line || '默认',
      Value: record.value,
      SubDomain: record.name === domain ? '@' : record.name.replace(`.${domain}`, ''),
      MX: record.priority,
      TTL: record.ttl
    });
    if (!d?.RecordId) return [null, false];
    return [
      { ...record, id: String(d.RecordId), status: 'enabled' },
      true
    ];
  }

  async updateRecord(
    domain: string,
    recordId: string,
    record: Partial<DNSRecord>
  ): Promise<[DNSRecord | null, boolean]> {
    if (!record.type || !record.value) return [null, false];
    const [d] = await DnspodAPI.modifyRecord({
      Domain: domain,
      RecordId: parseInt(recordId),
      RecordType: record.type,
      RecordLine: record.line || '默认',
      Value: record.value,
      SubDomain: record.name?.replace(`.${domain}`, ''),
      MX: record.priority,
      TTL: record.ttl
    });
    if (!d?.RecordId) return [null, false];
    return [
      { ...record, id: recordId } as DNSRecord,
      true
    ];
  }

  async deleteRecord(
    domain: string,
    recordId: string
  ): Promise<boolean> {
    const [d] = await DnspodAPI.deleteRecord({
      Domain: domain,
      RecordId: parseInt(recordId)
    });
    return d?.RequestId !== undefined && d?.RequestId !== null;
  }

  async setRecordStatus(
    domain: string,
    recordId: string,
    status: string
  ): Promise<boolean> {
    const [d] = await DnspodAPI.setRecordStatus({
      Domain: domain,
      RecordId: parseInt(recordId),
      Status: status
    });
    return d?.RequestId !== undefined && d?.RequestId !== null;
  }
}