import type { RecordData, RecordDataKind, RecordType } from './types';

export interface RecordFieldDescriptor {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  isNumber?: boolean;
}

const MULTI_FIELD_TYPES: Partial<Record<RecordType, RecordDataKind>> = {
  MX: 'mail',
  CAA: 'caa',
  SRV: 'srv',
  HTTPS: 'svc',
  SVCB: 'svc',
  DS: 'ds',
  TLSA: 'tlsa',
  SSHFP: 'sshfp'
};

export const recordKindForType = (type: RecordType): RecordDataKind =>
  MULTI_FIELD_TYPES[type] ?? 'single';

export const emptyRecordData = (type: RecordType): RecordData => {
  switch (recordKindForType(type)) {
    case 'mail':
      return { kind: 'mail', priority: 10, exchange: '' };
    case 'caa':
      return { kind: 'caa', flag: 0, tag: 'issue', value: '' };
    case 'srv':
      return { kind: 'srv', priority: 10, weight: 0, port: 0, target: '' };
    case 'svc':
      return { kind: 'svc', priority: 1, target: '', params: '' };
    case 'ds':
      return { kind: 'ds', keyTag: 0, algorithm: 8, digestType: 2, digest: '' };
    case 'tlsa':
      return {
        kind: 'tlsa',
        usage: 3,
        selector: 1,
        matchingType: 1,
        certificate: ''
      };
    case 'sshfp':
      return { kind: 'sshfp', algorithm: 2, fpType: 2, fingerprint: '' };
    default:
      return { kind: 'single', value: '' };
  }
};

/** 表单字段由记录类型决定，新增记录类型时只需维护此处 */
export const recordFieldsForType = (
  type: RecordType
): RecordFieldDescriptor[] => {
  switch (recordKindForType(type)) {
    case 'mail':
      return [
        { key: 'priority', label: '优先级', required: true, isNumber: true },
        { key: 'exchange', label: '邮件服务器', required: true }
      ];
    case 'caa':
      return [
        { key: 'flag', label: '标志', required: true, isNumber: true },
        { key: 'tag', label: '标签', required: true },
        { key: 'value', label: '记录值', required: true }
      ];
    case 'srv':
      return [
        { key: 'priority', label: '优先级', required: true, isNumber: true },
        { key: 'weight', label: '权重', required: true, isNumber: true },
        { key: 'port', label: '端口', required: true, isNumber: true },
        { key: 'target', label: '目标主机', required: true }
      ];
    case 'svc':
      return [
        { key: 'priority', label: '优先级', required: true, isNumber: true },
        { key: 'target', label: '目标主机', required: true },
        { key: 'params', label: '参数', placeholder: '可选，如 alpn=h2' }
      ];
    case 'ds':
      return [
        { key: 'keyTag', label: 'Key Tag', required: true, isNumber: true },
        { key: 'algorithm', label: '算法', required: true, isNumber: true },
        { key: 'digestType', label: '摘要类型', required: true, isNumber: true },
        {
          key: 'digest',
          label: '摘要',
          required: true,
          placeholder: '十六进制摘要'
        }
      ];
    case 'tlsa':
      return [
        { key: 'usage', label: '用途', required: true, isNumber: true },
        { key: 'selector', label: '选择器', required: true, isNumber: true },
        {
          key: 'matchingType',
          label: '匹配类型',
          required: true,
          isNumber: true
        },
        { key: 'certificate', label: '证书关联数据', required: true }
      ];
    case 'sshfp':
      return [
        { key: 'algorithm', label: '算法', required: true, isNumber: true },
        { key: 'fpType', label: '指纹类型', required: true, isNumber: true },
        {
          key: 'fingerprint',
          label: '指纹',
          required: true,
          placeholder: '十六进制指纹'
        }
      ];
    default:
      return [{ key: 'value', label: '记录值', required: true }];
  }
};

export type RecordFormValues = Record<
  string,
  string | number | boolean | undefined
>;

export const recordDataToForm = (data: RecordData): RecordFormValues => {
  switch (data.kind) {
    case 'single':
      return { value: data.value };
    case 'mail':
      return { priority: data.priority, exchange: data.exchange };
    case 'caa':
      return { flag: data.flag, tag: data.tag, value: data.value };
    case 'srv':
      return {
        priority: data.priority,
        weight: data.weight,
        port: data.port,
        target: data.target
      };
    case 'svc':
      return {
        priority: data.priority,
        target: data.target,
        params: data.params
      };
    case 'ds':
      return {
        keyTag: data.keyTag,
        algorithm: data.algorithm,
        digestType: data.digestType,
        digest: data.digest
      };
    case 'tlsa':
      return {
        usage: data.usage,
        selector: data.selector,
        matchingType: data.matchingType,
        certificate: data.certificate
      };
    case 'sshfp':
      return {
        algorithm: data.algorithm,
        fpType: data.fpType,
        fingerprint: data.fingerprint
      };
  }
};

export const recordDataFromForm = (
  type: RecordType,
  values: RecordFormValues
): RecordData => {
  const str = (key: string) => String(values[key] ?? '').trim();
  const num = (key: string, fallback = 0) => {
    const raw = Number(values[key]);
    return Number.isFinite(raw) ? raw : fallback;
  };
  switch (recordKindForType(type)) {
    case 'mail':
      return {
        kind: 'mail',
        priority: num('priority', 10),
        exchange: str('exchange')
      };
    case 'caa':
      return { kind: 'caa', flag: num('flag'), tag: str('tag'), value: str('value') };
    case 'srv':
      return {
        kind: 'srv',
        priority: num('priority', 10),
        weight: num('weight'),
        port: num('port'),
        target: str('target')
      };
    case 'svc':
      return {
        kind: 'svc',
        priority: num('priority', 1),
        target: str('target'),
        params: str('params')
      };
    case 'ds':
      return {
        kind: 'ds',
        keyTag: num('keyTag'),
        algorithm: num('algorithm', 8),
        digestType: num('digestType', 2),
        digest: str('digest')
      };
    case 'tlsa':
      return {
        kind: 'tlsa',
        usage: num('usage', 3),
        selector: num('selector', 1),
        matchingType: num('matchingType', 1),
        certificate: str('certificate')
      };
    case 'sshfp':
      return {
        kind: 'sshfp',
        algorithm: num('algorithm', 2),
        fpType: num('fpType', 2),
        fingerprint: str('fingerprint')
      };
    default:
      return { kind: 'single', value: str('value') };
  }
};

/** 统一的可读文本表达；也是单值型供应商（如 DNSPod）的 Value 序列化方式 */
export const recordDataToText = (data: RecordData): string => {
  switch (data.kind) {
    case 'single':
      return data.value;
    case 'mail':
      return `${data.priority} ${data.exchange}`;
    case 'caa':
      return `${data.flag} ${data.tag} "${data.value}"`;
    case 'srv':
      return `${data.priority} ${data.weight} ${data.port} ${data.target}`;
    case 'svc':
      return data.params
        ? `${data.priority} ${data.target} ${data.params}`
        : `${data.priority} ${data.target}`;
    case 'ds':
      return `${data.keyTag} ${data.algorithm} ${data.digestType} ${data.digest}`;
    case 'tlsa':
      return `${data.usage} ${data.selector} ${data.matchingType} ${data.certificate}`;
    case 'sshfp':
      return `${data.algorithm} ${data.fpType} ${data.fingerprint}`;
  }
};

/** 从扁平文本还原结构化记录值（用于只提供单个 Value 字段的供应商） */
export const recordDataFromText = (
  type: RecordType,
  text: string
): RecordData => {
  const trimmed = text.trim();
  switch (recordKindForType(type)) {
    case 'mail': {
      const [priority, ...rest] = trimmed.split(/\s+/);
      return {
        kind: 'mail',
        priority: Number(priority) || 0,
        exchange: rest.join(' ')
      };
    }
    case 'caa': {
      const match = trimmed.match(/^(\d+)\s+(\S+)\s+"?(.*?)"?$/);
      if (!match) return { kind: 'caa', flag: 0, tag: 'issue', value: trimmed };
      return {
        kind: 'caa',
        flag: Number(match[1]),
        tag: match[2],
        value: match[3]
      };
    }
    case 'srv': {
      const parts = trimmed.split(/\s+/);
      return {
        kind: 'srv',
        priority: Number(parts[0]) || 0,
        weight: Number(parts[1]) || 0,
        port: Number(parts[2]) || 0,
        target: parts.slice(3).join(' ') || '.'
      };
    }
    case 'svc': {
      const [priority, target, ...params] = trimmed.split(/\s+/);
      return {
        kind: 'svc',
        priority: Number(priority) || 0,
        target: target || '.',
        params: params.join(' ')
      };
    }
    case 'ds': {
      const [keyTag, algorithm, digestType, ...rest] = trimmed.split(/\s+/);
      return {
        kind: 'ds',
        keyTag: Number(keyTag) || 0,
        algorithm: Number(algorithm) || 0,
        digestType: Number(digestType) || 0,
        digest: rest.join('')
      };
    }
    case 'tlsa': {
      const [usage, selector, matchingType, ...rest] = trimmed.split(/\s+/);
      return {
        kind: 'tlsa',
        usage: Number(usage) || 0,
        selector: Number(selector) || 0,
        matchingType: Number(matchingType) || 0,
        certificate: rest.join(' ')
      };
    }
    case 'sshfp': {
      const [algorithm, fpType, ...rest] = trimmed.split(/\s+/);
      return {
        kind: 'sshfp',
        algorithm: Number(algorithm) || 0,
        fpType: Number(fpType) || 0,
        fingerprint: rest.join('')
      };
    }
    default:
      return { kind: 'single', value: text };
  }
};

/** 把表单里的主机记录规范化为完整主机名（FQDN，不含末尾点） */
export const normalizeRecordName = (
  input: string,
  zoneName: string
): string => {
  const host = input.trim().replace(/\.+$/, '');
  const zone = zoneName.trim().replace(/\.+$/, '').toLowerCase();
  if (!host || host === '@') return zone;
  const lowered = host.toLowerCase();
  if (lowered === zone || lowered.endsWith(`.${zone}`)) return host;
  return `${host}.${zone}`;
};

/** 把完整主机名转换为供应商的相对主机记录（DNSPod SubDomain 格式） */
export const relativeRecordName = (
  fqdn: string,
  zoneName: string
): string => {
  const zone = zoneName.trim().replace(/\.+$/, '').toLowerCase();
  const name = fqdn.trim().replace(/\.+$/, '');
  if (name.toLowerCase() === zone) return '@';
  if (name.toLowerCase().endsWith(`.${zone}`)) {
    return name.slice(0, name.length - zone.length - 1);
  }
  return name;
};
