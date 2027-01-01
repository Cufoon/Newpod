import type { DNSRecord } from '$dns/types';

/** 虚拟分组（邮箱 / 证书等）的筛选值，可与真实主机记录区分 */
export const MAIL_GROUP = 'cufoon_newpod_mail_service';
export const CERT_GROUP = 'cufoon_newpod_cert_service';

export interface VirtualRecordGroup {
  value: string;
  label: string;
  /** 判断记录是否属于该分组；返回 true 的记录也会从普通主机名分组中排除 */
  match: (record: DNSRecord) => boolean;
}

/**
 * 站点级分组预设。这里的业务关键词（邮箱服务、证书验证等）与供应商无关，
 * 集中在此以便按需替换或扩展，不需要改动筛选与列表逻辑。
 */
export interface RecordGroupingConfig {
  virtualGroups: readonly VirtualRecordGroup[];
  /** 不单独列为主机筛选项的保留标签 */
  exceptedLabels: readonly string[];
  /** 命中这些主机名片段的记录归入邮箱分组 */
  emailNameHints: readonly string[];
  /** 命中这些记录值前缀的记录归入邮箱分组 */
  emailValuePrefixes: readonly string[];
}

export const isEmailRecord = (
  record: DNSRecord,
  config: RecordGroupingConfig = defaultRecordGrouping
): boolean => {
  const value = record.data.kind === 'single' ? record.data.value : '';
  const name = record.name.toLowerCase();
  return (
    record.type === 'MX' ||
    config.emailNameHints.some((hint) => name.includes(hint.toLowerCase())) ||
    config.emailValuePrefixes.some((prefix) => value.startsWith(prefix))
  );
};

export const defaultRecordGrouping: RecordGroupingConfig = {
  virtualGroups: [
    {
      value: MAIL_GROUP,
      label: '邮箱',
      match: (record) => isEmailRecord(record, defaultRecordGrouping)
    },
    {
      value: CERT_GROUP,
      label: '证书',
      match: (record) => record.name.toLowerCase().startsWith('_acme-challenge')
    }
  ],
  exceptedLabels: [
    '_domainkey',
    '_acme-challenge',
    'cufoon-newpod-mail-service',
    'cufoon-newpod-cert-application'
  ],
  emailNameHints: ['_domainkey', 'feishu'],
  emailValuePrefixes: ['v=spf1']
};
