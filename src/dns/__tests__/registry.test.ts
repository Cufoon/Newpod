import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearProviderRegistry,
  createProvider,
  getProviderDescriptor,
  listProviderDescriptors,
  registerProvider
} from '../registry';
import { registerBuiltinProviders } from '../providers';
import { getTC3Authorization } from '../providers/dnspod/signature';
import { fail, ok } from '../result';
import type { ProviderCapabilities } from '../capabilities';
import type { DNSProvider, ProviderDescriptor } from '../provider';
import type { DNSRecord, DNSZone } from '../types';

const fakeCapabilities: ProviderCapabilities = {
  supportedRecordTypes: ['A'],
  canToggleEnabled: false,
  canToggleProxied: false,
  supportsRecordLine: false,
  supportsZoneRemark: false
};

class FakeProvider implements DNSProvider {
  readonly id = 'fake';
  readonly name = 'Fake DNS';
  readonly capabilities = fakeCapabilities;
  async listZones() { return ok<DNSZone[]>([]); }
  async listRecords() { return ok<DNSRecord[]>([]); }
  async createRecord() { return fail<DNSRecord>('fake', 'not implemented'); }
  async updateRecord() { return fail<DNSRecord>('fake', 'not implemented'); }
  async deleteRecord() { return fail<void>('fake', 'not implemented'); }
}

const fakeDescriptor: ProviderDescriptor = {
  id: 'fake',
  name: 'Fake DNS',
  description: '测试用供应商',
  credentialFields: [{ key: 'apiKey', label: 'API Key', required: true }],
  create: () => new FakeProvider()
};

describe('Provider 注册表与扩展机制', () => {
  beforeEach(() => {
    clearProviderRegistry();
  });

  it('内置供应商可注册并通过工厂实例化', () => {
    registerBuiltinProviders();
    expect(listProviderDescriptors().map((d) => d.id)).toEqual([
      'dnspod',
      'cloudflare'
    ]);
    const provider = createProvider('dnspod', {
      secretId: 'id',
      secretKey: 'key'
    });
    expect(provider.id).toBe('dnspod');
    expect(provider.capabilities.canToggleEnabled).toBe(true);
    expect(provider.capabilities.supportsRecordLine).toBe(true);

    const cf = createProvider('cloudflare', { token: 't' });
    expect(cf.capabilities.canToggleProxied).toBe(true);
    expect(cf.capabilities.canToggleEnabled).toBe(false);
  });

  it('第三方供应商只需注册 descriptor 即可接入', () => {
    registerBuiltinProviders();
    registerProvider(fakeDescriptor);
    expect(getProviderDescriptor('fake')?.credentialFields[0]?.key).toBe('apiKey');
    expect(createProvider('fake', { apiKey: 'x' }).capabilities).toEqual(
      fakeCapabilities
    );
  });

  it('拒绝重复 ID 与重复凭据字段', () => {
    registerProvider(fakeDescriptor);
    expect(() => registerProvider(fakeDescriptor)).toThrow(/already registered/);
    expect(() =>
      registerProvider({
        ...fakeDescriptor,
        id: 'fake-2',
        credentialFields: [
          { key: 'same', label: 'A' },
          { key: 'same', label: 'B' }
        ]
      })
    ).toThrow(/Duplicate credential fields/);
    expect(() => createProvider('unknown', {})).toThrow(/Unknown DNS provider/);
  });
});

describe('DNSPod TC3 签名', () => {
  it('相同输入产生稳定签名，且包含凭证与作用域', async () => {
    const params = {
      endpoint: 'dnspod.tencentcloudapi.com',
      service: 'dnspod',
      region: 'ap-guangzhou',
      action: 'DescribeDomainList',
      version: '2021-03-23'
    };
    const a = await getTC3Authorization(params, 1700000000, '{}', 'AKIDTEST', 'SECRET');
    const b = await getTC3Authorization(params, 1700000000, '{}', 'AKIDTEST', 'SECRET');
    expect(a).toBe(b);
    expect(a).toContain('Credential=AKIDTEST/2023-11-14/dnspod/tc3_request');
    expect(a).toContain('SignedHeaders=content-type;host');
    expect(a).toMatch(/Signature=[0-9a-f]{64}$/);
  });
});
