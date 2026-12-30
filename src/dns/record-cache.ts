import type { DNSRecord } from './types';

/**
 * Provider 实例内部的记录索引缓存。
 * 列表拉取后按 zone + id 建索引，使单条/批量增删改无需反复全量拉取；
 * UI 主动调用 listRecords 或刷新时会覆盖缓存。
 */
export class RecordCache {
  private readonly byZone = new Map<string, Map<string, DNSRecord>>();
  private readonly loadedZones = new Set<string>();

  isLoaded(zoneId: string): boolean {
    return this.loadedZones.has(zoneId);
  }

  get(zoneId: string, recordId: string): DNSRecord | undefined {
    return this.byZone.get(zoneId)?.get(recordId);
  }

  setZone(zoneId: string, records: DNSRecord[]): void {
    const index = new Map<string, DNSRecord>();
    for (const record of records) {
      index.set(record.id, record);
    }
    this.byZone.set(zoneId, index);
    this.loadedZones.add(zoneId);
  }

  /** 就地更新单条记录；不把 zone 标记为“已完整加载” */
  upsert(zoneId: string, record: DNSRecord): void {
    let index = this.byZone.get(zoneId);
    if (!index) {
      index = new Map();
      this.byZone.set(zoneId, index);
    }
    index.set(record.id, record);
  }

  remove(zoneId: string, recordId: string): void {
    this.byZone.get(zoneId)?.delete(recordId);
  }

  invalidate(zoneId?: string): void {
    if (zoneId === undefined) {
      this.byZone.clear();
      this.loadedZones.clear();
      return;
    }
    this.byZone.delete(zoneId);
    this.loadedZones.delete(zoneId);
  }
}
