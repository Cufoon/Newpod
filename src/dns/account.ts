import storage from '../utils/storage';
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

const STORE_VERSION = 3;

let accountList: Account[] = [];
let currentAccount: Account | null = null;
let loaded = false;

/** 兼容 Newpod v1/v2 的本地账户数据，避免升级后凭证丢失 */
const migrateLegacy = (raw: string): AccountStore | null => {
  try {
    const parsed = JSON.parse(raw) as {
      currentId?: string;
      accountList?: LegacyAccount[];
      accounts?: Account[];
      version?: number;
    };
    if (parsed.version === STORE_VERSION && parsed.accounts) {
      return {
        version: STORE_VERSION,
        currentId: parsed.currentId,
        accounts: parsed.accounts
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
    return { version: STORE_VERSION, currentId: parsed.currentId, accounts };
  } catch {
    return null;
  }
};

const getData = async (): Promise<[Account[], Account | null]> => {
  const raw = await storage.getAccount();
  const store = raw ? migrateLegacy(raw) : null;
  if (store) {
    accountList = store.accounts;
    currentAccount =
      accountList.find((item) => item.localId === store.currentId) ?? null;
    if (raw && store.version !== STORE_VERSION) {
      await storage.setAccount(JSON.stringify(store));
    }
  } else {
    accountList = [];
    currentAccount = null;
  }
  loaded = true;
  return [accountList, currentAccount];
};

const save = async (
  accounts: Account[],
  currentId?: string
): Promise<boolean> => {
  const store: AccountStore = {
    version: STORE_VERSION,
    currentId,
    accounts
  };
  const isStored = await storage.setAccount(JSON.stringify(store));
  if (isStored) {
    accountList = accounts;
    currentAccount = accounts.find((item) => item.localId === currentId) ?? null;
  }
  return isStored;
};

export const getCurrentAccount = async (): Promise<Account | null> => {
  if (loaded) return currentAccount;
  return (await getData())[1];
};

export const getCurrentAccountList = async (): Promise<Account[]> => {
  if (loaded) return accountList;
  return (await getData())[0];
};

export const setCurrentAccount = async (localId: string): Promise<boolean> => {
  if (!loaded) await getData();
  if (!accountList.some((item) => item.localId === localId)) return false;
  return save(accountList, localId);
};

export const setCurrentAccountWithoutStore = (account: Account): void => {
  currentAccount = account;
  loaded = true;
};

export const addAccount = async (account: Account): Promise<boolean> => {
  if (!loaded) await getData();
  return save([account, ...accountList], account.localId);
};

export const deleteAccount = async (localId: string): Promise<boolean> => {
  if (!loaded) await getData();
  const next = accountList.filter((item) => item.localId !== localId);
  if (next.length === accountList.length) return false;
  const nextCurrentId =
    currentAccount?.localId === localId
      ? next[0]?.localId
      : currentAccount?.localId;
  return save(next, nextCurrentId);
};

export const clearAccounts = async (): Promise<boolean> => {
  const isStored = await storage.setAccount(
    JSON.stringify({ version: STORE_VERSION, accounts: [] })
  );
  if (isStored) {
    accountList = [];
    currentAccount = null;
    loaded = true;
  }
  return isStored;
};

/** 用当前账户与注册表构造供应商实例；UI 只依赖返回的 DNSProvider */
export const getCurrentProvider = async (): Promise<DNSProvider | null> => {
  const account = await getCurrentAccount();
  if (!account) return null;
  if (!getProviderDescriptor(account.providerId)) return null;
  return createProvider(account.providerId, account.credentials);
};

export const createProviderForAccount = (account: Account): DNSProvider =>
  createProvider(account.providerId, account.credentials);
