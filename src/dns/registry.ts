import type { DNSProvider, CredentialValues, ProviderDescriptor } from './provider';
import type { ProviderId } from './types';

const registry = new Map<ProviderId, ProviderDescriptor>();

/** 注册供应商；重复 id 或凭据字段重复会直接报错，便于开发期发现问题 */
export const registerProvider = (descriptor: ProviderDescriptor): void => {
  if (!descriptor.id.trim()) {
    throw new Error('Provider id must not be empty');
  }
  if (registry.has(descriptor.id)) {
    throw new Error(`Provider "${descriptor.id}" is already registered`);
  }
  const keys = descriptor.credentialFields.map((field) => field.key);
  if (new Set(keys).size !== keys.length) {
    throw new Error(`Duplicate credential fields in provider "${descriptor.id}"`);
  }
  registry.set(descriptor.id, descriptor);
};

export const getProviderDescriptor = (
  id: ProviderId
): ProviderDescriptor | undefined => registry.get(id);

export const listProviderDescriptors = (): ProviderDescriptor[] =>
  Array.from(registry.values());

export const hasProvider = (id: ProviderId): boolean => registry.has(id);

export const createProvider = (
  id: ProviderId,
  credentials: CredentialValues
): DNSProvider => {
  const descriptor = registry.get(id);
  if (!descriptor) {
    throw new Error(`Unknown DNS provider: ${id}`);
  }
  return descriptor.create(credentials);
};

/** 仅供测试使用，清空注册表 */
export const clearProviderRegistry = (): void => registry.clear();
