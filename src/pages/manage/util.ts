import { relativeRecordName } from '$dns/record-data';
import type { DNSRecord } from '$dns/types';
import {
  CERT_GROUP,
  defaultRecordGrouping,
  isEmailRecord,
  MAIL_GROUP,
  type RecordGroupingConfig
} from './grouping';

export { CERT_GROUP, isEmailRecord, MAIL_GROUP };

const TYPE_ORDER = ['NS', 'A', 'AAAA', 'HTTPS', 'SVCB', 'MX', 'CNAME', 'TXT', 'CAA', 'SRV'];

const commonSorterType = (a: DNSRecord, b: DNSRecord): number => {
  const ai = TYPE_ORDER.indexOf(a.type);
  const bi = TYPE_ORDER.indexOf(b.type);
  const aOrder = ai === -1 ? 100 : ai;
  const bOrder = bi === -1 ? 100 : bi;
  if (aOrder !== bOrder) return aOrder - bOrder;
  const aValue = a.data.kind === 'single' ? a.data.value : JSON.stringify(a.data);
  const bValue = b.data.kind === 'single' ? b.data.value : JSON.stringify(b.data);
  return aValue.localeCompare(bValue);
};

export const recordListSorter = (
  a: DNSRecord,
  b: DNSRecord,
  zoneName?: string
): number => {
  if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
  const aLabel = relativeRecordName(a.name, zoneName ?? a.zoneId);
  const bLabel = relativeRecordName(b.name, zoneName ?? b.zoneId);
  const priority = (label: string) =>
    label === '@' ? 0 : label === 'www' ? 1 : 2;
  const pa = priority(aLabel);
  const pb = priority(bLabel);
  if (pa !== pb) return pa - pb;
  if (pa === 2 && aLabel !== bLabel) return aLabel.localeCompare(bLabel);
  return commonSorterType(a, b);
};

export const isExceptedSubDomain = (
  label: string,
  config: RecordGroupingConfig = defaultRecordGrouping
): boolean =>
  label.startsWith('_') ||
  config.exceptedLabels.includes(label.toLowerCase());

export const notExceptedSubDomain = (
  label: string,
  config?: RecordGroupingConfig
): boolean => !isExceptedSubDomain(label, config);

/** 取相对主机记录的第一段，作为子域名分组标签 */
export const firstLabelOfRecord = (
  record: DNSRecord,
  zoneName: string
): string => {
  const relative = relativeRecordName(record.name, zoneName);
  if (relative === '@') return '@';
  return relative.split('.')[0] || '@';
};

export const filterRecordsBySubDomain = (
  records: DNSRecord[],
  zoneName: string,
  subDomain: string,
  config: RecordGroupingConfig = defaultRecordGrouping
): DNSRecord[] => {
  if (subDomain === '') return records;
  const virtual = config.virtualGroups.find((group) => group.value === subDomain);
  if (virtual) return records.filter(virtual.match);
  return records.filter((record) => {
    const label = firstLabelOfRecord(record, zoneName);
    return (
      label === subDomain &&
      notExceptedSubDomain(label, config) &&
      !isEmailRecord(record, config)
    );
  });
};

export const buildSubDomainOptions = (
  records: DNSRecord[],
  zoneName: string,
  config: RecordGroupingConfig = defaultRecordGrouping
): { label: string; value: string; disabled?: boolean }[] => {
  const result: { label: string; value: string; disabled?: boolean }[] = [
    { label: '全部', value: '' },
    { label: '主域名', value: '@' },
    ...config.virtualGroups.map((group) => ({
      label: group.label,
      value: group.value
    }))
  ];
  const seen = new Set<string>(['', '@']);
  for (const record of records) {
    const label = firstLabelOfRecord(record, zoneName);
    if (notExceptedSubDomain(label, config) && !seen.has(label)) {
      seen.add(label);
      result.push({ label, value: label });
    }
  }
  const wwwIdx = result.findIndex((item) => item.value === 'www');
  if (wwwIdx > 2) {
    [result[2], result[wwwIdx]] = [result[wwwIdx], result[2]];
  }
  const pinnedCount = 2 + config.virtualGroups.length;
  return [
    ...result.slice(0, pinnedCount),
    ...result.slice(pinnedCount).sort((a, b) => a.value.localeCompare(b.value))
  ];
};
