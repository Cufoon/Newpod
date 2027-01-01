import type { ProviderCapabilities } from './capabilities';
import { recordKindForType } from './record-data';
import { fail, ok, type Result } from './result';
import type { CreateRecordInput, RecordData, RecordType } from './types';

const LABEL = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_-]{0,61}[\p{L}\p{N}_])?$/u;
const HEX_GROUP = /^[0-9a-fA-F]{1,4}$/;
const HEX_STRING = /^[0-9a-fA-F]+$/;

export const isIPv4 = (value: string): boolean => {
  const parts = value.trim().split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
  );
};

export const isIPv6 = (value: string): boolean => {
  const v = value.trim();
  if (!v.includes(':')) return false;
  const halves = v.split('::');
  if (halves.length > 2) return false;
  const groupsOf = (part: string): string[] | null => {
    if (!part) return [];
    const segments = part.split(':');
    if (segments[segments.length - 1].includes('.')) {
      if (!isIPv4(segments[segments.length - 1])) return null;
      segments.pop();
      // IPv4 尾部占两个 16-bit 组
      segments.push('0', '0');
    }
    if (segments.some((seg) => !HEX_GROUP.test(seg))) return null;
    return segments;
  };
  const left = groupsOf(halves[0]);
  const right = halves.length === 2 ? groupsOf(halves[1]) : [];
  if (!left || !right) return false;
  if (halves.length === 1) return left.length === 8;
  return left.length + right.length < 8;
};

/** 校验主机名（FQDN，不含末尾点）；allowDotTarget 用于 SRV/SVCB 的 "." 目标 */
export const isValidHostname = (
  name: string,
  allowWildcard = true,
  allowDotTarget = false
): boolean => {
  const normalized = name.trim().replace(/\.+$/, '');
  if (!normalized) return allowDotTarget && name.trim() === '.';
  if (normalized === '.') return allowDotTarget;
  if (normalized.length > 253) return false;
  return normalized.split('.').every((label, index) => {
    if (label === '*' && allowWildcard && index === 0) return true;
    if (label.length > 63) return false;
    return LABEL.test(label);
  });
};

const integerInRange = (
  value: number,
  min: number,
  max: number
): boolean => Number.isInteger(value) && value >= min && value <= max;

const dataError = (
  type: RecordType,
  data: RecordData
): string | undefined => {
  switch (data.kind) {
    case 'single': {
      const value = data.value.trim();
      if (!value) return '记录值不能为空';
      if (type === 'A' && !isIPv4(value)) return 'A 记录值必须是合法的 IPv4 地址';
      if (type === 'AAAA' && !isIPv6(value)) {
        return 'AAAA 记录值必须是合法的 IPv6 地址';
      }
      if (
        (type === 'CNAME' || type === 'NS' || type === 'PTR') &&
        !isValidHostname(value)
      ) {
        return `${type} 记录值必须是合法的主机名`;
      }
      return undefined;
    }
    case 'mail':
      if (!integerInRange(data.priority, 0, 65535)) {
        return 'MX 优先级必须是 0-65535 的整数';
      }
      if (!isValidHostname(data.exchange)) return 'MX 邮件服务器必须是合法的主机名';
      return undefined;
    case 'caa':
      if (!integerInRange(data.flag, 0, 255)) {
        return 'CAA 标志必须是 0-255 的整数';
      }
      if (!/^[a-z0-9]{1,15}$/i.test(data.tag.trim())) {
        return 'CAA 标签只能是字母或数字（如 issue、issuewild）';
      }
      if (!data.value.trim()) return 'CAA 记录值不能为空';
      return undefined;
    case 'srv':
      if (!integerInRange(data.priority, 0, 65535)) {
        return 'SRV 优先级必须是 0-65535 的整数';
      }
      if (!integerInRange(data.weight, 0, 65535)) {
        return 'SRV 权重必须是 0-65535 的整数';
      }
      if (!integerInRange(data.port, 0, 65535)) {
        return 'SRV 端口必须是 0-65535 的整数';
      }
      if (!isValidHostname(data.target, false, true)) {
        return 'SRV 目标主机必须是合法的主机名或 "."';
      }
      return undefined;
    case 'svc':
      if (!integerInRange(data.priority, 0, 65535)) {
        return 'HTTPS/SVCB 优先级必须是 0-65535 的整数';
      }
      if (!isValidHostname(data.target, false, true)) {
        return 'HTTPS/SVCB 目标主机必须是合法的主机名或 "."';
      }
      return undefined;
    case 'ds':
      if (!integerInRange(data.keyTag, 0, 65535)) {
        return 'DS Key Tag 必须是 0-65535 的整数';
      }
      if (!integerInRange(data.algorithm, 0, 255)) {
        return 'DS 算法必须是 0-255 的整数';
      }
      if (!integerInRange(data.digestType, 0, 255)) {
        return 'DS 摘要类型必须是 0-255 的整数';
      }
      if (!HEX_STRING.test(data.digest.trim())) return 'DS 摘要必须是十六进制字符串';
      return undefined;
    case 'tlsa':
      if (
        !integerInRange(data.usage, 0, 255) ||
        !integerInRange(data.selector, 0, 255) ||
        !integerInRange(data.matchingType, 0, 255)
      ) {
        return 'TLSA 的三个数值字段必须是 0-255 的整数';
      }
      if (!data.certificate.trim()) return 'TLSA 证书关联数据不能为空';
      return undefined;
    case 'sshfp':
      if (
        !integerInRange(data.algorithm, 0, 255) ||
        !integerInRange(data.fpType, 0, 255)
      ) {
        return 'SSHFP 算法与指纹类型必须是 0-255 的整数';
      }
      if (!HEX_STRING.test(data.fingerprint.trim())) {
        return 'SSHFP 指纹必须是十六进制字符串';
      }
      return undefined;
  }
};

/**
 * 在表单与 Provider 边界统一校验记录输入，避免无效数据发往供应商。
 * providerId 仅用于构造 Result，UI 不依赖具体供应商。
 */
export const validateRecordInput = <
  T extends Pick<CreateRecordInput, 'name' | 'type' | 'ttl' | 'data'> &
    Partial<CreateRecordInput>
>(
  input: T,
  capabilities: ProviderCapabilities,
  providerId: string
): Result<T> => {
  const reject = (message: string): Result<T> =>
    fail(providerId, message, { kind: 'validation' });

  if (!capabilities.supportedRecordTypes.includes(input.type)) {
    return reject(`当前供应商不支持 ${input.type} 记录`);
  }
  const expectedKind = recordKindForType(input.type);
  if (input.data.kind !== expectedKind) {
    return reject(`${input.type} 记录的值结构应为 ${expectedKind}`);
  }
  if (!isValidHostname(input.name)) {
    return reject('主机记录必须是合法的完整域名');
  }
  const ttl = capabilities.ttlRange;
  if (ttl) {
    const autoOk = ttl.allowAuto && input.ttl === 0;
    if (!autoOk && (input.ttl < ttl.min || input.ttl > ttl.max)) {
      return reject(
        ttl.allowAuto
          ? `TTL 必须为 0（自动）或 ${ttl.min}-${ttl.max} 秒`
          : `TTL 必须在 ${ttl.min}-${ttl.max} 秒之间`
      );
    }
  }
  if (
    input.proxied === true &&
    capabilities.canToggleProxied &&
    capabilities.proxiableTypes &&
    !capabilities.proxiableTypes.includes(input.type)
  ) {
    return reject(`${input.type} 记录不支持开启 CDN 代理`);
  }
  const error = dataError(input.type, input.data);
  if (error) return reject(error);
  return ok(input);
};
