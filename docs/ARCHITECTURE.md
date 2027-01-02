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
   ├── api.ts        纯 HTTP 客户端，处理鉴权/签名/分页/错误分类
   ├── types.ts      供应商原始 DTO（仅本目录可见）
   ├── mapper.ts     DTO ↔ 领域模型（唯一允许出现供应商字段格式的地方）
   └── index.ts      DNSProvider 实现 + ProviderDescriptor（持有 RecordCache 并调用领域校验）
```

领域层公共工具：`error-kind.ts`（错误分类）、`validation.ts`（输入校验）、`record-cache.ts`（Provider 内部记录索引）、`record-data.ts`（表单/文本互转）。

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
| `DNSRecord.data` | 判别联合，按 `kind` 区分 `single` / `mail` / `caa` / `srv` / `svc` / `ds` / `tlsa` / `sshfp`。 |
| `providerMeta` | 供应商扩展字段逃生舱，UI 不得直接依赖。 |

## 3. 统一错误模型

所有 Provider 方法返回 `Result<T>`，不得把供应商原始异常抛给 UI。

```ts
type Result<T> = { ok: true; data: T } | { ok: false; error: DNSError };
type DNSErrorKind = 'auth' | 'rate_limit' | 'not_found' | 'validation' | 'network' | 'unknown';
interface DNSError {
  providerId: string;
  message: string;
  kind: DNSErrorKind;
  code?: string;
  httpStatus?: number;
}
```

`error-kind.ts` 按 HTTP 状态码与厂商业务错误码归类（如腾讯云 `AuthFailure.*`、`Cloudflare 9109` → `auth`，`429` → `rate_limit`），UI 据此给出分级提示（鉴权失效时引导重新配置账户）。

特别需要注意：腾讯云 API 与 Cloudflare API 都可能在 **HTTP 200** 下返回业务错误（`Response.Error` / `errors`），`api.ts` 必须检查并转成 `fail(...)`。

## 4. 供应商接入检查表

1. 在 `src/dns/providers/<id>/` 下建立 `types.ts`、`api.ts`、`mapper.ts`、`index.ts`。
2. `types.ts` 定义请求/响应 DTO，不泄漏到目录外。
3. `api.ts` 实现鉴权、分页（循环拉取直到全部取完）、HTTP 与业务错误处理。
4. `mapper.ts` 实现：
   - DTO → `DNSZone` / `DNSRecord`（含 `RecordData` 各 `kind` 的解析）
   - `CreateRecordInput` / `UpdateRecordPatch` → 供应商请求体
   - 主机名 FQDN ↔ 供应商相对名的转换（可用 `normalizeRecordName` / `relativeRecordName`）
5. `index.ts` 实现 `DNSProvider`，填写准确的 `capabilities`（含 `supportedRecordTypes`、`proxiableTypes`、`recordLines`、`ttlRange` 等，UI 行为完全由此决定）；在 `createRecord` / `updateRecord` 入口调用 `validateRecordInput`，并用 `RecordCache` 实现 `listRecords` 建索引、`getRecord` 查索引、增删改就地更新缓存。
6. 导出 `ProviderDescriptor`：`credentialFields` 中每个字段的 `key` 会原样存入 `Account.credentials`。
7. 在 `src/dns/providers/index.ts` 调用 `registerProvider(...)`。
8. 在 `vite.config.ts` 增加代理（如需要）。
9. 为 `mapper.ts`、新 Provider 的 HTTP 行为（分页、错误分类、缓存命中、校验拒绝）编写单元测试；CI 会自动运行 `pnpm test && pnpm lint && pnpm build`。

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
- **为什么把缓存放在 Provider 而不是全局 store？**
  缓存跟随 Provider 实例生命周期，天然按账户/供应商隔离；UI 主动 `listRecords` 覆盖缓存，增删改就地更新，批量操作无需重复全量拉取也不引入跨账户脏数据。
- **为什么在表单与 Provider 两层都做校验？**
  表单即时反馈提升体验，Provider 边界校验保证绕过 UI 直接调用契约时同样不会向厂商提交无效记录。

## 6. 账户存储与多账户聚合

本地存储 key 沿用 `DnspodAccount` 以保证老用户升级后凭证不丢失。`src/dns/account.ts` 的 `migrateLegacy` 会把 v1/v2 的 `{ id, key, provider, accountId }` 转为当前版本的 `{ providerId, credentials }`，并在下次写入时持久化新格式。

`AccountStore.currentId` 除了保存某个账户的 `localId`，还可以保存 `AGGREGATE_ACCOUNT_ID`，表示「全部账户」聚合视图。`getAccountSelection()` 返回当前模式（单账户或聚合）、账户列表和当前账户；`getCurrentProvider()` 据此构造普通 Provider 或 `AggregateProvider`。

`AggregateProvider`（`src/dns/aggregate.ts`）是一个实现 `DNSProvider` 的虚拟供应商：

- 聚合后的 `zoneId` 编码为 `aggregate:<accountId>:<原始 zoneId>`，解决不同账户下同名域名 / 相同供应商 zoneId 的冲突；
- `listZones` / `listRecords` 会合并各账户结果，单个账户失败时保留其余成功结果，并通过 `listZoneListing()` 返回失败列表供 UI 提示；
- 增删改记录时按编码的 `zoneId` 路由回所属账户的真实 Provider，记录返回值中的 `zoneId` 统一改写为聚合 id；
- `capabilities` 取各账户能力并集作为兜底，同时实现可选契约 `capabilitiesFor(zoneId)`，让管理页按具体 Zone 所属账户获取准确能力；
- 删除或重置账户时 `account.ts` 会自动规范化 `currentId`（例如只剩一个账户时退出聚合视图）。

## 7. UI 分组预设与状态反馈

主机记录的「邮箱」「证书」等虚拟分组以及保留标签、邮箱识别关键词属于站点级展示规则，集中放在 `src/pages/manage/grouping.ts` 的 `RecordGroupingConfig` 中。`filterRecordsBySubDomain` / `buildSubDomainOptions` 接受可选配置参数，默认使用 `defaultRecordGrouping`，更换站点预设无需改动筛选与表格/卡片列表逻辑。

页面加载与反馈使用 `src/components/state/` 的通用状态组件：首页与记录管理页通过 `phase: 'loading' | 'ready' | 'error'` 状态机切换骨架屏、空态与错误重试态；手动刷新在顶部居中展示悬浮提示并原地更新同步状态（同步中 → 成功/失败），同时减淡列表，不占用文档流、不引起页面跳动；单条与批量操作通过局部 busy 态与汇总提示反馈结果。`GlobalMessage` 的每次调用都会返回 `ToastHandle`（`update` / `success` / `error` / `warning` / `info` / `close`），用于把一条加载中提示平滑更新为最终结果。

记录管理页的标题与面包屑在域名信息解析完成前显示骨架占位，拿到真实域名后淡入过渡，避免先展示 zoneId 再跳变；首页跳转时会通过路由 state 预填域名摘要，进入管理页立即显示真实域名。`SmoothHeight`（`src/components/ui/smooth-height.tsx`）通过 `ResizeObserver` 监听内容高度并平滑过渡，用于解析记录表单中随记录类型、自动 TTL、CDN 代理等选项显隐变化的字段区域，配合字段错峰淡入动画避免弹窗高度与布局跳变。
