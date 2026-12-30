import type { ProviderCapabilities } from './capabilities';
import { defaultCapabilities } from './capabilities';
import type { DNSProvider } from './provider';
import { ok, type DNSError, type Result } from './result';
import type {
  CreateRecordInput,
  DNSRecord,
  DNSZone,
  ProviderId,
  RecordType,
  UpdateRecordPatch
} from './types';
import { RECORD_TYPES } from './types';

export const AGGREGATE_PROVIDER_ID: ProviderId = 'aggregate';

const ZONE_ID_PREFIX = 'aggregate:';

/** 把「账户 + 原始 zoneId」编码为聚合视角下唯一的 zoneId */
export const encodeAggregateZoneId = (
  accountId: string,
  zoneId: string
): string =>
  `${ZONE_ID_PREFIX}${encodeURIComponent(accountId)}:${encodeURIComponent(zoneId)}`;

export const decodeAggregateZoneId = (
  value: string
): { accountId: string; zoneId: string } | null => {
  if (!value.startsWith(ZONE_ID_PREFIX)) return null;
  const rest = value.slice(ZONE_ID_PREFIX.length);
  const separator = rest.indexOf(':');
  if (separator <= 0 || separator === rest.length - 1) return null;
  try {
    return {
      accountId: decodeURIComponent(rest.slice(0, separator)),
      zoneId: decodeURIComponent(rest.slice(separator + 1))
    };
  } catch {
    return null;
  }
};

/** 聚合视图中的账户来源 */
export interface AggregateProviderSource {
  accountId: string;
  accountLabel: string;
  providerId: ProviderId;
  providerName: string;
  provider: DNSProvider;
}

export interface AggregateZoneEntry {
  aggregateZoneId: string;
  zone: DNSZone;
  accountId: string;
  accountLabel: string;
  providerId: ProviderId;
  providerName: string;
}

export interface AggregateZoneFailure {
  accountId: string;
  accountLabel: string;
  error: DNSError;
}

export interface AggregateZoneListing {
  entries: AggregateZoneEntry[];
  failures: AggregateZoneFailure[];
}

const unionRecordTypes = (
  lists: readonly (readonly RecordType[])[]
): RecordType[] => {
  const found = new Set<RecordType>();
  lists.forEach((list) => list.forEach((type) => found.add(type)));
  return RECORD_TYPES.filter((type) => found.has(type));
};

const unionStrings = (lists: readonly (readonly string[] | undefined)[]) => {
  const values: string[] = [];
  lists.forEach((list) => {
    list?.forEach((item) => {
      if (!values.includes(item)) values.push(item);
    });
  });
  return values;
};

const combineCapabilities = (
  providers: readonly DNSProvider[]
): ProviderCapabilities => {
  if (providers.length === 0) return defaultCapabilities();
  const ttlRanges = providers
    .map((provider) => provider.capabilities.ttlRange)
    .filter(
      (range): range is NonNullable<typeof range> => range !== undefined
    );
  const recordLines = unionStrings(
    providers.map((provider) => provider.capabilities.recordLines)
  );
  const proxiableTypes = unionRecordTypes(
    providers.map(
      (provider) => provider.capabilities.proxiableTypes ?? []
    )
  );
  return {
    ...defaultCapabilities(),
    supportedRecordTypes: unionRecordTypes(
      providers.map((provider) => provider.capabilities.supportedRecordTypes)
    ),
    canToggleEnabled: providers.some(
      (provider) => provider.capabilities.canToggleEnabled
    ),
    canToggleProxied: providers.some(
      (provider) => provider.capabilities.canToggleProxied
    ),
    ...(proxiableTypes.length > 0 ? { proxiableTypes } : {}),
    supportsRecordLine: providers.some(
      (provider) => provider.capabilities.supportsRecordLine
    ),
    ...(recordLines.length > 0 ? { recordLines } : {}),
    supportsZoneRemark: providers.some(
      (provider) => provider.capabilities.supportsZoneRemark
    ),
    ...(ttlRanges.length > 0
      ? {
          ttlRange: {
            min: Math.min(...ttlRanges.map((range) => range.min)),
            max: Math.max(...ttlRanges.map((range) => range.max)),
            allowAuto: ttlRanges.some((range) => range.allowAuto)
          }
        }
      : {})
  };
};

/**
 * 聚合虚拟供应商：把多个本地账户的 Zone 合并到一个视图，
 * 并通过编码后的 zoneId 把每次读写路由回所属账户的真实 Provider。
 */
export class AggregateProvider implements DNSProvider {
  readonly id = AGGREGATE_PROVIDER_ID;
  readonly name = '全部账户';
  readonly capabilities: ProviderCapabilities;

  private readonly sources: AggregateProviderSource[];
  private readonly sourceByAccountId: Map<string, AggregateProviderSource>;

  constructor(sources: AggregateProviderSource[]) {
    this.sources = sources;
    this.sourceByAccountId = new Map(
      sources.map((source) => [source.accountId, source])
    );
    this.capabilities = combineCapabilities(
      sources.map((source) => source.provider)
    );
  }

  get accountCount(): number {
    return this.sources.length;
  }

  private resolve(
    zoneId: string
  ): { source: AggregateProviderSource; originZoneId: string } | null {
    const decoded = decodeAggregateZoneId(zoneId);
    if (!decoded) return null;
    const source = this.sourceByAccountId.get(decoded.accountId);
    if (!source) return null;
    return { source, originZoneId: decoded.zoneId };
  }

  private notFound<T>(zoneId: string): Result<T> {
    return {
      ok: false,
      error: {
        providerId: this.id,
        message: `未找到该域名所属账户：${zoneId}`,
        kind: 'not_found'
      }
    };
  }

  async listZoneListing(): Promise<AggregateZoneListing> {
    const results = await Promise.all(
      this.sources.map(async (source) => ({
        source,
        res: await source.provider.listZones()
      }))
    );
    const entries: AggregateZoneEntry[] = [];
    const failures: AggregateZoneFailure[] = [];
    results.forEach(({ source, res }) => {
      if (!res.ok) {
        failures.push({
          accountId: source.accountId,
          accountLabel: source.accountLabel,
          error: res.error
        });
        return;
      }
      res.data.forEach((zone) => {
        entries.push({
          aggregateZoneId: encodeAggregateZoneId(source.accountId, zone.id),
          zone,
          accountId: source.accountId,
          accountLabel: source.accountLabel,
          providerId: source.providerId,
          providerName: source.providerName
        });
      });
    });
    return { entries, failures };
  }

  async listZones(): Promise<Result<DNSZone[]>> {
    const listing = await this.listZoneListing();
    if (listing.entries.length === 0 && listing.failures.length > 0) {
      return { ok: false, error: listing.failures[0].error };
    }
    return ok(
      listing.entries.map((entry) => ({
        ...entry.zone,
        id: entry.aggregateZoneId
      }))
    );
  }

  capabilitiesFor(zoneId?: string): ProviderCapabilities {
    if (!zoneId) return this.capabilities;
    const resolved = this.resolve(zoneId);
    return resolved?.source.provider.capabilities ?? this.capabilities;
  }

  async listRecords(zoneId: string): Promise<Result<DNSRecord[]>> {
    const resolved = this.resolve(zoneId);
    if (!resolved) return this.notFound(zoneId);
    const res = await resolved.source.provider.listRecords(
      resolved.originZoneId
    );
    if (!res.ok) return res;
    return ok(res.data.map((record) => ({ ...record, zoneId })));
  }

  async getRecord(
    zoneId: string,
    recordId: string
  ): Promise<Result<DNSRecord | undefined>> {
    const resolved = this.resolve(zoneId);
    if (!resolved) return this.notFound(zoneId);
    if (!resolved.source.provider.getRecord) return ok(undefined);
    const res = await resolved.source.provider.getRecord(
      resolved.originZoneId,
      recordId
    );
    if (!res.ok) return res;
    return ok(res.data ? { ...res.data, zoneId } : undefined);
  }

  async createRecord(
    zoneId: string,
    input: CreateRecordInput
  ): Promise<Result<DNSRecord>> {
    const resolved = this.resolve(zoneId);
    if (!resolved) return this.notFound(zoneId);
    const res = await resolved.source.provider.createRecord(
      resolved.originZoneId,
      input
    );
    if (!res.ok) return res;
    return ok({ ...res.data, zoneId });
  }

  async updateRecord(
    zoneId: string,
    recordId: string,
    patch: UpdateRecordPatch
  ): Promise<Result<DNSRecord>> {
    const resolved = this.resolve(zoneId);
    if (!resolved) return this.notFound(zoneId);
    const res = await resolved.source.provider.updateRecord(
      resolved.originZoneId,
      recordId,
      patch
    );
    if (!res.ok) return res;
    return ok({ ...res.data, zoneId });
  }

  async deleteRecord(zoneId: string, recordId: string): Promise<Result<void>> {
    const resolved = this.resolve(zoneId);
    if (!resolved) return this.notFound(zoneId);
    return resolved.source.provider.deleteRecord(
      resolved.originZoneId,
      recordId
    );
  }
}
