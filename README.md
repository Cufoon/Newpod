# DNS Panel

基于 [Cufoon/Newpod](https://github.com/Cufoon/Newpod) 重构的**供应商无关** DNS 管理面板。原始项目把腾讯云 DNSPod 的 SDK 类型和 API 直接铺到了 UI 层；本版本抽出完整的领域模型与供应商抽象，腾讯云 DNSPod 只是其中一个实现，Cloudflare 作为第二个实现验证抽象的有效性。

## 快速开始

```bash
pnpm install
pnpm dev          # 开发（Vite 代理 /api → 腾讯云 DNSPod，/cloudflare-api → Cloudflare）
pnpm test         # 单元测试
pnpm lint         # 代码检查
pnpm build        # tsc 类型检查 + 生产构建
```

使用 **hash 路由**，生产构建默认部署在 `/newpod/` 子目录（`VITE_BASE` 可覆盖），静态资源、API 前缀以及无尾斜杠自动补斜杠脚本均跟随 `VITE_BASE` 生成，因此 `/newpod` 与 `/newpod/` 均可直接访问。

部署时只需在反向代理上转发两条路径（开发模式下为 `/api`、`/cloudflare-api`）：

| 前端请求前缀（生产） | 上游 |
| --- | --- |
| `/newpod/api` | `https://dnspod.tencentcloudapi.com/`（需保留 Host 头） |
| `/newpod/cloudflare-api` | `https://api.cloudflare.com/client/v4/` |

> 凭据只保存在浏览器本地（localforage），不经过自建后端。请按最小权限原则创建 API 密钥。

## 架构总览

```text
src/
├── dns/                           # 供应商无关的领域层（不 import 任何供应商 SDK）
│   ├── types.ts                   # DNSZone / DNSRecord / RecordData / RecordType
│   ├── capabilities.ts            # ProviderCapabilities 能力声明
│   ├── result.ts                  # Result<T> / DNSError 统一错误模型（含 kind 分类）
│   ├── error-kind.ts              # HTTP 状态与两家业务错误码 → DNSErrorKind
│   ├── provider.ts                # DNSProvider 契约 + ProviderDescriptor + 凭证 schema
│   ├── registry.ts                # registerProvider / createProvider 注册表
│   ├── record-data.ts             # RecordData 与表单/文本互转、FQDN 规范化
│   ├── validation.ts              # 供应商无关的字段/TTL/主机名/能力校验
│   ├── record-cache.ts            # Provider 内部记录索引缓存，避免批量更新反复全量拉取
│   ├── account.ts                 # Account（providerId + credentials）与旧版数据迁移
│   └── providers/
│       ├── dnspod/                # 腾讯云 DNSPod：TC3 签名、API、DTO、mapper、Provider
│       └── cloudflare/            # Cloudflare：API、DTO、mapper、Provider
├── components/
│   ├── ui/                        # 自研基础组件与内联 SVG 图标（无组件库/图标库依赖）
│   ├── state/                     # EmptyState / ErrorState / LoadingState / Skeleton 与卡片骨架
│   ├── status/ nav/ waterfall/ footer/
└── pages/ hooks/                  # 只面向领域模型与 capabilities 编程
```

开发代理支持 `USE_LOCAL_PROXY=true` + `PROXY_URL=http(s)://...`（或 socks5）走本地正向代理，由 `http-proxy-agent` / `https-proxy-agent` 实现。

### 关键抽象

1. **结构化记录值 `RecordData`**：不再让所有记录类型共用一个 `value: string`，也绝不在 UI 里拼接 `"优先级 权重 端口 目标"`。采用判别联合：

   ```ts
   type RecordData =
     | { kind: 'single'; value: string }                                   // A / AAAA / CNAME / TXT / ...
     | { kind: 'mail'; priority: number; exchange: string }                // MX
     | { kind: 'caa'; flag: number; tag: string; value: string }           // CAA
     | { kind: 'srv'; priority: number; weight: number; port: number; target: string }
     | { kind: 'svc'; priority: number; target: string; params: string }   // HTTPS / SVCB
     | { kind: 'ds'; keyTag: number; algorithm: number; digestType: number; digest: string }
     | { kind: 'tlsa'; usage: number; selector: number; matchingType: number; certificate: string }
     | { kind: 'sshfp'; algorithm: number; fpType: number; fingerprint: string };
   ```

   UI 表单由 `recordFieldsForType(type)` 驱动；各供应商的 `mapper.ts` 负责把自家 DTO 翻译成 `RecordData`。

2. **能力声明 `ProviderCapabilities`**：UI 通过能力（而非 `provider === 'cloudflare'`）决定显示哪些控件与按钮：

   | 能力 | DNSPod | Cloudflare |
   | --- | --- | --- |
   | `canToggleEnabled`（暂停/恢复解析） | ✅ | ❌ |
   | `canToggleProxied` / `proxiableTypes` | ❌ | ✅（仅 A/AAAA/CNAME） |
   | `supportsRecordLine` / `recordLines` | ✅（线路可选并可自定义） | ❌ |
   | `supportsZoneRemark` | ✅ | ❌ |
   | `ttlRange` | 1–604800（无自动） | 0（自动）或 60–86400 |

   > 原项目把 Cloudflare 的 `proxied` 伪装成 DNSPod 的 `Status ENABLE/DISABLE`，导致「暂停解析」实际在切换 CDN 代理。新模型将 `enabled` 与 `proxied` 显式分离。

3. **统一契约 `DNSProvider`**：`listZones` / `listRecords` / `createRecord` / `updateRecord` / `deleteRecord`（可选 `getRecord`），全部返回 `Result<T>`，错误带 `DNSError.kind`（`auth` / `rate_limit` / `not_found` / `validation` / `network` / `unknown`）用于 UI 分级提示；分页由供应商内部处理，Provider 内部通过 `RecordCache` 按 zone 建索引，批量更新不再反复全量拉取。`zoneId` 与记录 `id` 对 UI 是不透明字符串（修复原项目 `parseInt(recordId)` 导致 Cloudflare 记录 ID 变成 0 的问题）。记录名统一为完整主机名（FQDN，不含末尾点），由 mapper 转换各家的相对名格式；表单与 Provider 边界共用 `validateRecordInput` 做前置校验。

4. **声明式凭证**：`ProviderDescriptor.credentialFields` 描述登录表单字段，登录页自动渲染；新增供应商无需修改登录页、路由、账户存储或设置页。

## 新增一个供应商

只需新增一个目录并注册一行代码，UI 层零改动：

```ts
// src/dns/providers/my-dns/index.ts
import { defaultCapabilities } from '../../capabilities';
import { ok, fail } from '../../result';
import type { DNSProvider, ProviderDescriptor } from '../../provider';
import type { CreateRecordInput, DNSRecord, DNSZone, UpdateRecordPatch } from '../../types';

class MyDnsProvider implements DNSProvider {
  readonly id = 'mydns';
  readonly name = 'My DNS';
  readonly capabilities = {
    ...defaultCapabilities(),
    canToggleEnabled: true
  };

  constructor(private token: string) {}

  async listZones() { /* 调用厂商 API，映射为 DNSZone[] 后返回 ok(zones) 或 fail('mydns', msg) */ return ok<DNSZone[]>([]); }
  async listRecords(zoneId: string) { /* 拉全部分页并映射为 DNSRecord[] */ return ok<DNSRecord[]>([]); }
  async createRecord(zoneId: string, input: CreateRecordInput) { return fail<DNSRecord>('mydns', '待实现'); }
  async updateRecord(zoneId: string, recordId: string, patch: UpdateRecordPatch) { return fail<DNSRecord>('mydns', '待实现'); }
  async deleteRecord(zoneId: string, recordId: string) { return fail<void>('mydns', '待实现'); }
}

export const myDnsDescriptor: ProviderDescriptor = {
  id: 'mydns',
  name: 'My DNS',
  description: '我的 DNS 服务商',
  credentialFields: [
    { key: 'token', label: 'API Token', inputType: 'password', required: true }
  ],
  create: (credentials) => new MyDnsProvider(credentials.token ?? '')
};
```

然后在 `src/dns/providers/index.ts` 的 `registerBuiltinProviders()` 中加一行 `registerProvider(myDnsDescriptor)`，并在 `vite.config.ts` 的 `server.proxy` / `preview.proxy` 中加上该供应商需要的代理路径（若需要）。

更完整的实现范例见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

## 相对原 Newpod 的改进

- 删除 UI 层对 `Dnspod.RecordListItem` / `DnspodAPI` 的所有直接依赖，管理页统一走 `DNSProvider`。
- 记录值结构化建模，支持 MX / SRV / CAA / HTTPS / SVCB / DS / TLSA / SSHFP 的多字段编辑与展示。
- `enabled`（解析启停）与 `proxied`（CDN 代理）语义分离，线路、可代理类型、TTL 自动值等均由 capabilities 驱动 UI，不再硬编码供应商规则。
- 统一 `Result<T>` 与 `DNSError.kind` 错误分类，鉴权失效、限频、网络异常分别提示；API 业务错误（腾讯云 `Response.Error`、Cloudflare `errors`）能准确展示给用户。
- 记录 ID 保留字符串，不再 `parseInt`；`listRecords` 自动拉全部分页；Provider 内建记录索引缓存，批量操作受控并发并汇总成功/失败结果。
- 领域层前置校验 IPv4/IPv6、主机名、结构化记录值、TTL 与能力约束，减少无效提交。
- 账户模型改为 `providerId + credentials`，自动迁移旧版本地存储；支持添加多个账户、顶部切换账户，以及「全部账户」聚合虚拟账户（合并所有账户的域名列表，操作按 zoneId 自动路由回所属账户，单个账户异常不影响其余账户展示）。
- 修复登录页在出现纵向滚动条时的横向溢出问题。
- 完全移除 Arco Design、FontAwesome 与 qs，基础控件与图标改为自研实现；统一 CSS 设计令牌与透明顶栏，重做添加/修改解析记录表单。
- 界面改为「轻盈卡片流」：首页精简卡片信息与状态汇总条，顶栏提供跨账户全局搜索；解析记录页提供表格 / 卡片双视图（窄屏自动卡片）、主机分组标签与记录值搜索，批量操作栏显示已选数量。
- 补齐空白态、错误重试态、应用启动与账户弹窗过渡态、域名卡片与记录表格/卡片骨架屏、手动同步顶部悬浮提示（原地更新同步中/成功/失败状态，不引起页面跳动）及单条操作 busy 反馈；统一动效令牌与页面入场、弹层进出场、按钮/表单微交互动画，并适配 `prefers-reduced-motion`。管理页域名标题解析前使用骨架占位并在真实域名出现时淡入；解析记录表单的动态字段通过平滑高度容器与错峰入场过渡，避免切换记录类型或选项时布局跳变。
- 站点级主机分组预设（邮箱、证书等）集中在 `src/pages/manage/grouping.ts`，可按站点替换而不影响筛选与列表逻辑。
- 补齐 47 个单元与 Provider 集成测试、ESLint flat config（修复原项目 ESLint 10 无法运行的问题）；仓库内提供 `.github/workflows/ci.yml`，因当前推送凭据缺少 `workflow` scope 尚未入库。
