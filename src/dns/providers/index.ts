import { registerProvider } from '../registry';
import { cloudflareProviderDescriptor } from './cloudflare';
import { dnspodProviderDescriptor } from './dnspod';

export { DNSPOD_ID, DnspodProvider, dnspodProviderDescriptor } from './dnspod';
export {
  CLOUDFLARE_ID,
  CloudflareProvider,
  cloudflareProviderDescriptor
} from './cloudflare';

let initialized = false;

/** 注册内置供应商；新增供应商在此追加一行即可 */
export const registerBuiltinProviders = (): void => {
  if (initialized) return;
  registerProvider(dnspodProviderDescriptor);
  registerProvider(cloudflareProviderDescriptor);
  initialized = true;
};
