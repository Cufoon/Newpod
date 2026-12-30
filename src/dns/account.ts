import storage from '../utils/storage';
import {
  AggregateProvider,
  type AggregateProviderSource
} from './aggregate';
import { createProvider, getProviderDescriptor } from './registry';
import { registerBuiltinProviders } from './providers';
import type { CredentialValues, DNSProvider } from './provider';
import type { ProviderId } from './types';

registerBuiltinProviders();

export interface Account {
  localId: string;
  providerId: ProviderId;
  label: string;
  credentials: CredentialValues;
  createdAt?: string;
}

/** 聚合虚拟账户的选择 ID；存储的 currentId 等于它时进入全部账户视图 */
export const AGGREGATE_ACCOUNT_ID = '__aggregate__';

export interface AccountSelection {
  mode: 'account' | 'aggregate';
  currentId: string;
  account: Account | null;
  accounts: Account[];
}

interface AccountStore {
  version: number;
  currentId?: string;
  accounts: Account[];
}

interface LegacyAccount {
  localId: string;
  mark?: string;
  id?: string;
  key?: string;
  provider?: string;
  accountId?: string;
}

const STORE_VERSION = 4;

let accountList: Account[] = [];
let currentSelectionId: string | null = null;
let loaded = false;

/** 兼容 Newpod v1/v2 的本地账户数据，避免升级后凭证丢失 */
const migrateLegacy = (
  raw: string
): { store: AccountStore; upgraded: boolean } | null => {
  try {
    const parsed = JSON.parse(raw) as {
      currentId?: string;
      accountList?: LegacyAccount[];
      accounts?: Account[];
      version?: number;
    };
    if (parsed.version === STORE_VERSION && Array.isArray(parsed.accounts)) {
      return {
        store: {
          version: STORE_VERSION,
          currentId: parsed.currentId,
          accounts: parsed.accounts
        },
        upgraded: false
      };
    }
    if (Array.isArray(parsed.accounts)) {
      return {
        store: {
          version: STORE_VERSION,
          currentId: parsed.currentId,
          accounts: parsed.accounts
        },
        upgraded: true
      };
    }
    const legacy = parsed.accountList;
    if (!legacy) return null;
    const accounts: Account[] = legacy.map((item) => {
      const providerId = item.provider === 'cloudflare' ? 'cloudflare' : 'dnspod';
      const credentials: CredentialValues =
        providerId === 'cloudflare'
          ? { token: item.key || item.id || '', accountId: item.accountId || '' }
          : { secretId: item.id || '', secretKey: item.key || '' };
      return {
        localId: item.localId,
        providerId,
        label: item.mark || providerId,
        credentials
      };
    });
    return {
      store: { version: STORE_VERSION, currentId: parsed.currentId, accounts },
      upgraded: true
    };
  } catch {
    return null;
  }
};

const normalizeSelectionId = (
  accounts: Account[],
  currentId: string | null | undefined
): string | null => {
  if (accounts.length === 0) return null;
  if (currentId === AGGREGATE_ACCOUNT_ID && accounts.length > 1) {
    return AGGREGATE_ACCOUNT_ID;
  }
  if (currentId && accounts.some((item) => item.localId === currentId)) {
    return currentId;
  }
  return accounts[0].localId;
};

const persist = async (
  accounts: Account[],
  currentId: string | null
): Promise<boolean> => {
  const normalizedId = normalizeSelectionId(accounts, currentId);
  const store: AccountStore = {
    version: STORE_VERSION,
    currentId: normalizedId ?? undefined,
    accounts
  };
  const isStored = await storage.setAccount(JSON.stringify(store));
  if (isStored) {
    accountList = accounts;
    currentSelectionId = normalizedId;
  }
  return isStored;
};

const getData = async (): Promise<[Account[], string | null]> => {
  if (loaded) return [accountList, currentSelectionId];
  const raw = await storage.getAccount();
  const migrated = raw ? migrateLegacy(raw) : null;
  if (migrated) {
    accountList = migrated.store.accounts;
    currentSelectionId = normalizeSelectionId(
      accountList,
      migrated.store.currentId
    );
    const selectionChanged = migrated.store.currentId !== currentSelectionId;
    if (migrated.upgraded || selectionChanged) {
      await storage.setAccount(
        JSON.stringify({
          version: STORE_VERSION,
          currentId: currentSelectionId ?? undefined,
          accounts: accountList
        } satisfies AccountStore)
      );
    }
  } else {
    accountList = [];
    currentSelectionId = null;
  }
  loaded = true;
  return [accountList, currentSelectionId];
};

export const getAccountSelection = async (): Promise<AccountSelection | null> => {
  const [accounts, selectionId] = await getData();
  if (!selectionId || accounts.length === 0) return null;
  if (selectionId === AGGREGATE_ACCOUNT_ID && accounts.length > 1) {
    return {
      mode: 'aggregate',
      currentId: AGGREGATE_ACCOUNT_ID,
      account: null,
      accounts: [...accounts]
    };
  }
  const account = accounts.find((item) => item.localId === selectionId) ?? null;
  if (!account) return null;
  return {
    mode: 'account',
    currentId: account.localId,
    account,
    accounts: [...accounts]
  };
};

export const getCurrentAccount = async (): Promise<Account | null> => {
  const selection = await getAccountSelection();
  return selection?.account ?? null;
};

export const getCurrentAccountList = async (): Promise<Account[]> => {
  const [accounts] = await getData();
  return [...accounts];
};

export const getCurrentSelectionId = async (): Promise<string> => {
  const [, selectionId] = await getData();
  return selectionId ?? '';
};

export const setCurrentAccount = async (localId: string): Promise<boolean> => {
  const [accounts] = await getData();
  if (localId === AGGREGATE_ACCOUNT_ID) {
    if (accounts.length < 2) return false;
    return persist(accounts, AGGREGATE_ACCOUNT_ID);
  }
  if (!accounts.some((item) => item.localId === localId)) return false;
  return persist(accounts, localId);
};

export const addAccount = async (account: Account): Promise<boolean> => {
  const [accounts] = await getData();
  return persist([account, ...accounts], account.localId);
};

export const deleteAccount = async (localId: string): Promise<boolean> => {
  const [accounts, selectionId] = await getData();
  const next = accounts.filter((item) => item.localId !== localId);
  if (next.length === accounts.length) return false;
  let nextSelection = selectionId;
  if (nextSelection === AGGREGATE_ACCOUNT_ID) {
    if (next.length < 2) nextSelection = next[0]?.localId ?? null;
  } else if (!next.some((item) => item.localId === nextSelection)) {
    nextSelection = next[0]?.localId ?? null;
  }
  return persist(next, nextSelection);
};

export const clearAccounts = async (): Promise<boolean> => {
  const isStored = await storage.setAccount(
    JSON.stringify({ version: STORE_VERSION, accounts: [] })
  );
  if (isStored) {
    accountList = [];
    currentSelectionId = null;
    loaded = true;
  }
  return isStored;
};

export const createProviderForAccount = (account: Account): DNSProvider =>
  createProvider(account.providerId, account.credentials);

const createAggregateProvider = (accounts: Account[]): DNSProvider => {
  const sources: AggregateProviderSource[] = [];
  accounts.forEach((account) => {
    const descriptor = getProviderDescriptor(account.providerId);
    if (!descriptor) return;
    const provider = createProvider(account.providerId, account.credentials);
    sources.push({
      accountId: account.localId,
      accountLabel: account.label,
      providerId: account.providerId,
      providerName: descriptor.name || provider.name,
      provider
    });
  });
  return new AggregateProvider(sources);
};

/** 用当前选择（单账户或聚合虚账户）构造供应商实例；UI 只依赖返回的 DNSProvider */
export const getCurrentProvider = async (): Promise<DNSProvider | null> => {
  const selection = await getAccountSelection();
  if (!selection) return null;
  if (selection.mode === 'aggregate') {
    return createAggregateProvider(selection.accounts);
  }
  if (!selection.account) return null;
  if (!getProviderDescriptor(selection.account.providerId)) return null;
  return createProviderForAccount(selection.account);
};
