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

部署时只需在反向代理上转发两条路径：

| 前端请求前缀 | 上游 |
| --- | --- |
| `/api` | `https://dnspod.tencentcloudapi.com/`（需保留 Host 头） |
| `/cloudflare-api` | `https://api.cloudflare.com/client/v4/` |

> 凭据只保存在浏览器本地（localforage），不经过自建后端。请按最小权限原则创建 API 密钥。

## 架构总览

```text
src/
├── dns/                           # 供应商无关的领域层（不 import 任何供应商 SDK）
│   ├── types.ts                   # DNSZone / DNSRecord / RecordData / RecordType
│   ├── capabilities.ts            # ProviderCapabilities 能力声明
│   ├── result.ts                  # Result<T> / DNSError 统一错误模型
│   ├── provider.ts                # DNSProvider 契约 + ProviderDescriptor + 凭证 schema
│   ├── registry.ts                # registerProvider / createProvider 注册表
│   ├── record-data.ts             # RecordData 与表单/文本互转、FQDN 规范化
│   ├── account.ts                 # Account（providerId + credentials）与旧版数据迁移
│   └── providers/
│       ├── dnspod/                # 腾讯云 DNSPod：TC3 签名、API、DTO、mapper、Provider
│       └── cloudflare/            # Cloudflare：API、DTO、mapper、Provider
└── pages/ components/ hooks/      # 只面向领域模型与 capabilities 编程
```

### 关键抽象

1. **结构化记录值 `RecordData`**：不再让所有记录类型共用一个 `value: string`，也绝不在 UI 里拼接 `"优先级 权重 端口 目标"`。采用判别联合：

   ```ts
   type RecordData =
     | { kind: 'single'; value: string }                                   // A / AAAA / CNAME / TXT / ...
     | { kind: 'mail'; priority: number; exchange: string }                // MX
     | { kind: 'caa'; flag: number; tag: string; value: string }           // CAA
     | { kind: 'srv'; priority: number; weight: number; port: number; target: string }
     | { kind: 'svc'; priority: number; target: string; params: string };  // HTTPS / SVCB
   ```

   UI 表单由 `recordFieldsForType(type)` 驱动；各供应商的 `mapper.ts` 负责把自家 DTO 翻译成 `RecordData`。

2. **能力声明 `ProviderCapabilities`**：UI 通过能力（而非 `provider === 'cloudflare'`）决定显示哪些控件与按钮：

   | 能力 | DNSPod | Cloudflare |
   | --- | --- | --- |
   | `canToggleEnabled`（暂停/恢复解析） | ✅ | ❌ |
   | `canToggleProxied`（CDN 代理开关） | ❌ | ✅ |
   | `supportsRecordLine`（解析线路） | ✅ | ❌ |
   | `supportsZoneRemark` | ✅ | ❌ |
   | `ttlRange` | 1–604800 | 0（自动）–86400 |

   > 原项目把 Cloudflare 的 `proxied` 伪装成 DNSPod 的 `Status ENABLE/DISABLE`，导致「暂停解析」实际在切换 CDN 代理。新模型将 `enabled` 与 `proxied` 显式分离。

3. **统一契约 `DNSProvider`**：`listZones` / `listRecords` / `createRecord` / `updateRecord` / `deleteRecord`，全部返回 `Result<T>`（携带 `DNSError.message`），分页由供应商内部处理，`zoneId` 与记录 `id` 对 UI 是不透明字符串（修复原项目 `parseInt(recordId)` 导致 Cloudflare 记录 ID 变成 0 的问题）。记录名统一为完整主机名（FQDN，不含末尾点），由 mapper 转换各家的相对名格式。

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
- 记录值结构化建模，支持 MX / SRV / CAA / HTTPS / SVCB 的多字段编辑与展示。
- `enabled`（解析启停）与 `proxied`（CDN 代理）语义分离，由 capabilities 驱动 UI。
- 统一 `Result<T>` 错误模型，API 错误信息（腾讯云 `Response.Error`、Cloudflare `errors`）能准确展示给用户。
- 记录 ID 保留字符串，不再 `parseInt`；`listRecords` 自动拉全部分页。
- 账户模型改为 `providerId + credentials`，自动迁移旧版本地存储；设置页支持多账户切换。
- 补齐 17 个单元测试、ESLint flat config（修复原项目 ESLint 10 无法运行的问题）。
