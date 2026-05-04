# AGENTS.md

## Dev Commands
- `npm run dev` - Start Vite dev server
- `npm run build` - Run TypeScript check, then build
- `npm run lint` - ESLint with TypeScript parser
- `npm run preview` - Preview production build (proxies `/api` to DNSPod Tencent Cloud API)

## Order Matters
- Build: `tsc && vite build` (TypeScript must pass before Vite build)

## Path Aliases
- `@` → `/src`
- `$components/*` → `/src/components/*`
- `$hooks/*` → `/src/hooks/*`
- `$pages/*` → `/src/pages/*`
- `$service/*` → `/src/service/*`
- `$store/*` → `/src/store/*`
- `$utils/*` → `/src/utils/*`

## Architecture
- **Pages**: login, home, manage, forbidden (src/pages/*)
- **State**: React Context (src/store/*)
- **API**: Direct calls to DNSPod Tencent Cloud API via proxy
- **UI**: Arco Design + FontAwesome icons

## DNS Provider Architecture
- **Interface**: `src/service/dns-provider.ts` defines `DNSProvider` interface
- **DNSPod**: `src/service/dnspod-service.ts` - implements DNSProvider
- **Cloudflare**: `src/service/cloudflare-service.ts` - implements DNSProvider
- **Factory**: `getDNSProvider(account)` in `src/service/account.ts` returns appropriate service
- **Routes**: Both DNSPod and Cloudflare use domain name in path (`/manage/:domainName/record` for DNSPod, `/manage/:domainName/cloudflare/record` for Cloudflare)
- **Zone Resolution**: Cloudflare provider resolves domain name to zoneId via `getDomainId()` method

## DNS Provider Interface
```typescript
interface DNSProvider {
  getDomainList(): Promise<[DomainInfo[], boolean]>;
  getDomainId?(domainName: string): Promise<[string, boolean]>; // Optional, used by Cloudflare
  getRecordList(domainId: string): Promise<[DNSRecord[], boolean]>;
  addRecord(domainId: string, record: Omit<DNSRecord, 'id' | 'status'>): Promise<[DNSRecord | null, boolean]>;
  updateRecord(domainId: string, recordId: string, record: Partial<DNSRecord>): Promise<[DNSRecord | null, boolean]>;
  deleteRecord(domainId: string, recordId: string): Promise<boolean>;
  setRecordStatus(domainId: string, recordId: string, status: string): Promise<boolean>;
}
```

## DNSRecord Interface (Internal Format)
```typescript
interface DNSRecord {
  id: string;
  name: string;
  type: DNSRecordType;
  value: string;
  ttl: number;
  priority?: number;
  line?: string;
  status?: string;
  proxied?: boolean;
}
```

## DNSRecordUI Interface (UI Display Format)
```typescript
interface DNSRecordUI {
  RecordId: number;
  Name: string;
  Type: string;
  Value: string;
  TTL: number;
  MX?: number;
  Weight?: number;
  Line?: string;
  Status?: string;
  UpdatedOn?: string;
}
```

## Code Style
- Prettier: single quotes, trailing commas: none
- CSS Modules: camelCase locals, hash-based class names
- Strict TypeScript (noImplicitAny, strict: true)

## Build Output
- Manual chunks split for arco, react, react_router, fortawesome
- Base path: `./` (relative, not absolute)