import { relativeRecordName } from '$dns/record-data';
import type { DNSRecord } from '$dns/types';

export const MAIL_GROUP = 'cufoon_newpod_mail_service';
export const CERT_GROUP = 'cufoon_newpod_cert_service';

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

const exceptedDomains = new Set([
  '_domainkey',
  '_acme-challenge',
  'cufoon-newpod-mail-service',
  'cufoon-newpod-cert-application'
]);

export const isExceptedSubDomain = (label: string): boolean =>
  label.startsWith('_') || exceptedDomains.has(label.toLowerCase());

export const notExceptedSubDomain = (label: string): boolean =>
  !isExceptedSubDomain(label);

export const isEmailRecord = (record: DNSRecord): boolean => {
  const value = record.data.kind === 'single' ? record.data.value : '';
  return (
    record.type === 'MX' ||
    record.name.toLowerCase().includes('_domainkey') ||
    record.name.toLowerCase().startsWith('feishu') ||
    value.startsWith('v=spf1')
  );
};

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
  subDomain: string
): DNSRecord[] => {
  if (subDomain === '') return records;
  if (subDomain === MAIL_GROUP) return records.filter(isEmailRecord);
  if (subDomain === CERT_GROUP) {
    return records.filter((record) =>
      record.name.toLowerCase().startsWith('_acme-challenge')
    );
  }
  return records.filter((record) => {
    const label = firstLabelOfRecord(record, zoneName);
    return (
      label === subDomain &&
      notExceptedSubDomain(label) &&
      !isEmailRecord(record)
    );
  });
};

export const buildSubDomainOptions = (
  records: DNSRecord[],
  zoneName: string
): { label: string; value: string; disabled?: boolean }[] => {
  const result: { label: string; value: string; disabled?: boolean }[] = [
    { label: '全部', value: '' },
    { label: '主域名', value: '@' },
    { label: '邮箱', value: MAIL_GROUP },
    { label: '证书', value: CERT_GROUP }
  ];
  const seen = new Set<string>(['', '@']);
  for (const record of records) {
    const label = firstLabelOfRecord(record, zoneName);
    if (notExceptedSubDomain(label) && !seen.has(label)) {
      seen.add(label);
      result.push({ label, value: label });
    }
  }
  const wwwIdx = result.findIndex((item) => item.value === 'www');
  if (wwwIdx > 2) {
    [result[2], result[wwwIdx]] = [result[wwwIdx], result[2]];
  }
  return [
    ...result.slice(0, 4),
    ...result.slice(4).sort((a, b) => a.value.localeCompare(b.value))
  ];
};
