# AGENTS.md

## Dev Commands
- `pnpm dev` - Start Vite dev server (proxies `/api` to DNSPod, `/cloudflare-api` to Cloudflare)
- `pnpm build` - Run TypeScript check, then build
- `pnpm lint` - ESLint flat config (`eslint.config.mjs`)
- `pnpm test` - Vitest unit tests
- `pnpm preview` - Preview production build with the same proxies

## Path Aliases
- `@` / `$src` → `/src`
- `$assets/*` → `/src/assets/*`
- `$components/*` → `/src/components/*`
- `$dns/*` → `/src/dns/*`
- `$hooks/*` → `/src/hooks/*`
- `$pages/*` → `/src/pages/*`
- `$utils/*` → `/src/utils/*`

## Architecture (Provider-Agnostic)
- **Domain layer** (`src/dns/`): `types.ts` (`DNSZone`, `DNSRecord`, `RecordData`, `RecordType`), `capabilities.ts`, `result.ts`, `record-data.ts`, `provider.ts`, `registry.ts`. No provider SDK imports.
- **Providers** (`src/dns/providers/<id>/`): `types.ts` (vendor DTOs), `api.ts` (auth/signing/pagination/errors), `mapper.ts` (DTO ↔ domain), `index.ts` (`DNSProvider` + `ProviderDescriptor`).
- **Built-in providers**: `dnspod` (Tencent Cloud), `cloudflare`. Registered in `src/dns/providers/index.ts`.
- **Accounts** (`src/dns/account.ts`): `{ localId, providerId, label, credentials }` with legacy migration, single-account switching, and `AGGREGATE_ACCOUNT_ID` virtual selection.
- **Aggregate** (`src/dns/aggregate.ts`): `AggregateProvider` implements `DNSProvider`, namespaces zone IDs as `aggregate:<accountId>:<zoneId>`, routes record operations to owning accounts, merges capabilities and implements `capabilitiesFor(zoneId)`.
- **UI** (`src/pages/`, `src/components/`): depends only on domain types and `ProviderCapabilities`; never branches on provider id.
- **UI primitives** (`src/components/ui/`, `src/components/state/`): in-house components and inline SVG icons (no component/icon library); shared `EmptyState` / `ErrorState` / `LoadingState` / skeletons with CSS design tokens in `src/root.scss`; `SmoothHeight` animates dynamic content height in forms.
- **Record grouping** (`src/pages/manage/grouping.ts`): site-specific virtual groups (mail/cert) and reserved labels are isolated in one configurable preset.

## Rules
- UI must call `DNSProvider` methods only; never import vendor APIs or DTOs from `pages/` or `components/`.
- Record `id` and `zoneId` are opaque strings; never `parseInt` them.
- Record `name` is FQDN without trailing dot; vendor-specific relative formats live in `mapper.ts`.
- `enabled` (pause/resume resolution) and `proxied` (CDN proxy) are distinct concepts; gate UI on capabilities.
- All provider methods return `Result<T>` with `DNSError`, never throw to UI; `listRecords` fetches all pages.
- Add a new provider by adding `src/dns/providers/<id>/` + one `registerProvider(...)` line; see `docs/ARCHITECTURE.md`.
- After each change passes `tsc --noEmit`, `pnpm lint`, `pnpm test`, and `pnpm build`, commit it to `Cufoon/Newpod main` and deploy to Vercel by replacing `newpod/` (`scripts/deploy-newpod.mjs`) without waiting for an extra prompt.

## Code Style
- Prettier: single quotes, trailing commas: none
- Strict TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`)
- Build: `tsc && vite build`
