# 架构说明与供应商接入手册

## 1. 分层与依赖方向

```text
UI (pages / components)
   │  只依赖 dns/types、dns/capabilities、dns/record-data、dns/account
   ▼
DNSProvider 契约 + 注册表 (dns/provider.ts, dns/registry.ts)
   ▲ 实现
   │
供应商适配器 (dns/providers/<id>/)
   ├── api.ts        纯 HTTP 客户端，处理鉴权/签名/分页/错误
   ├── types.ts      供应商原始 DTO（仅本目录可见）
   ├── mapper.ts     DTO ↔ 领域模型（唯一允许出现供应商字段格式的地方）
   └── index.ts      DNSProvider 实现 + ProviderDescriptor
```

依赖严格单向：领域层不 import 任何供应商代码，供应商代码不 import UI，UI 不 import 供应商代码（仅在入口 `dns/providers/index.ts` 集中注册）。

## 2. 领域模型约定

| 概念 | 约定 |
| --- | --- |
| `DNSZone.id` | 供应商内部标识，对 UI 不透明；DNSPod 为域名，Cloudflare 为 zone id。调用 Provider 接口时原样回传。 |
| `DNSRecord.id` | 字符串，不保证是数字。 |
| `DNSRecord.name` | 完整主机名（FQDN，不含末尾点），主域名用域名本身（如 `example.com`），而非 `@`。 |
| `DNSRecord.ttl` | 秒；`0` 表示供应商自动决定。 |
| `DNSRecord.enabled` | 记录是否参与解析；无此概念的供应商恒为 `true`。 |
| `DNSRecord.proxied` | 是否经过 CDN 代理；与 `enabled` 语义独立，仅 `canToggleProxied` 的供应商使用。 |
| `DNSRecord.data` | 判别联合，按 `kind` 区分单值 / mail / caa / srv / svc。 |
| `providerMeta` | 供应商扩展字段逃生舱，UI 不得直接依赖。 |

## 3. 统一错误模型

所有 Provider 方法返回 `Result<T>`，不得把供应商原始异常抛给 UI。

```ts
type Result<T> = { ok: true; data: T } | { ok: false; error: DNSError };
interface DNSError { providerId: string; message: string; code?: string; httpStatus?: number }
```

特别需要注意：腾讯云 API 与 Cloudflare API 都可能在 **HTTP 200** 下返回业务错误（`Response.Error` / `errors`），`api.ts` 必须检查并转成 `fail(...)`。

## 4. 供应商接入检查表

1. 在 `src/dns/providers/<id>/` 下建立 `types.ts`、`api.ts`、`mapper.ts`、`index.ts`。
2. `types.ts` 定义请求/响应 DTO，不泄漏到目录外。
3. `api.ts` 实现鉴权、分页（循环拉取直到全部取完）、HTTP 与业务错误处理。
4. `mapper.ts` 实现：
   - DTO → `DNSZone` / `DNSRecord`（含 `RecordData` 各 `kind` 的解析）
   - `CreateRecordInput` / `UpdateRecordPatch` → 供应商请求体
   - 主机名 FQDN ↔ 供应商相对名的转换（可用 `normalizeRecordName` / `relativeRecordName`）
5. `index.ts` 实现 `DNSProvider`，填写准确的 `capabilities`（UI 行为完全由此决定）。
6. 导出 `ProviderDescriptor`：`credentialFields` 中每个字段的 `key` 会原样存入 `Account.credentials`。
7. 在 `src/dns/providers/index.ts` 调用 `registerProvider(...)`。
8. 在 `vite.config.ts` 增加代理（如需要）。
9. 为 `mapper.ts` 编写单元测试，覆盖每种 `RecordData.kind` 的双向转换与边界情况。

## 5. 关键设计取舍

- **为什么不用腾讯云官方 SDK 的类型作为领域类型？**
  官方 SDK 类型携带供应商专有字段（`DomainId`、`RecordLine`、`MX` 等）且 ID 为 number，一旦进入 UI 就无法支持第二个供应商。领域模型必须自有、最小化、语义清晰。
- **为什么 `RecordData` 用判别联合而不是统一 string？**
  SRV / CAA / HTTPS / SVCB 等记录天生是多字段结构。原项目把 SRV 的 priority/weight/port 硬拼进 `Value` 展示，再在编辑时无法还原。判别联合让表单、展示、mapper 都有明确契约。
- **为什么用 capabilities 而不是 `providerId` 分支？**
  新增供应商时无需触碰任何页面代码；同时 capability 可以细粒度表达差异（如支持 MX 但不支持线路，TTL 范围不同）。
- **为什么 `zoneId` 对 UI 不透明？**
  这样 Cloudflare 的字符串 zone id 与 DNSPod 的域名可以共用同一套路由和调用逻辑，消除了原项目 `getDomainId?` 与 `zoneId` 状态特判。
- **为什么保留 `providerMeta` 逃生舱？**
  允许供应商保存 UI 暂不关心的字段（如 DNSPod Punycode、Cloudflare proxiable），避免为了单个字段污染领域模型，也不丢失信息。

## 6. 账户存储迁移

本地存储 key 沿用 `DnspodAccount` 以保证老用户升级后凭证不丢失。`src/dns/account.ts` 的 `migrateLegacy` 会把 v1/v2 的 `{ id, key, provider, accountId }` 转为 v3 的 `{ providerId, credentials }`，并在下次写入时持久化新格式。
