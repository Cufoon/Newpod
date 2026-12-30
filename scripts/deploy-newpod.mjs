#!/usr/bin/env node
/**
 * 从 Vercel 当前生产部署取回完整文件树，把新构建的 dist/ 替换进 /newpod 对应目录，
 * 再作为一次新的生产部署上传。全程不改动主站源码仓库，旧目录会备份到临时目录。
 *
 * 前置条件：
 *   - 能访问 Vercel API（直连 https://api.vercel.com，或用 VERCEL_API_BASE 指向反向代理）
 *   - 主站的生产部署必须是通过 Vercel CLI / API 上传文件创建的（Git 集成部署不适用）
 *   - 已执行 pnpm install && pnpm build，生成 dist/
 *
 * 用法：
 *   VERCEL_TOKEN=vcp_xxx VERCEL_PROJECT=cufoon node scripts/deploy-newpod.mjs
 *
 * 可选环境变量：
 *   VERCEL_API_BASE  自定义 API 基地址，例如 https://your-proxy.example
 *   VERCEL_TEAM_ID   团队 ID（token 为项目级/团队级时可不填）
 *   HTTPS_PROXY      如需经代理访问，设置 http(s)/socks5 代理地址；
 *                    密码含 @ 等特殊字符时可直接写原始值，脚本会自动 URL 编码
 *   DIST_DIR         构建产物目录，默认 ./dist
 *   DRY_RUN=1        只拉取、替换并生成待部署目录，不上传
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';

const API = (process.env.VERCEL_API_BASE || 'https://api.vercel.com').replace(/\/$/, '');
const token = process.env.VERCEL_TOKEN;
const projectSelector = process.env.VERCEL_PROJECT;
const teamId = process.env.VERCEL_TEAM_ID;
const distDir = resolve(process.env.DIST_DIR || './dist');
const dryRun = process.env.DRY_RUN === '1';

if (!token) {
  fail('缺少 VERCEL_TOKEN 环境变量');
}
if (!existsSync(distDir)) {
  fail(`构建产物目录不存在: ${distDir}，请先运行 pnpm build`);
}

function fail(message) {
  console.error(`[错误] ${message}`);
  process.exit(1);
}

const rawProxy =
  process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy;
const proxyUrl = rawProxy ? new URL(rawProxy).toString() : '';

async function parseJson(text) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

async function api(path) {
  const url = new URL(API + path);
  if (teamId) url.searchParams.set('teamId', teamId);
  return curlRequest('GET', url);
}

function curlRequest(method, url, bodyObj) {
  const tmp = mkdtempSync(join(tmpdir(), 'newpod-api-'));
  try {
    const outFile = join(tmp, 'body');
    const args = [
      '-sS',
      '-m',
      '120',
      '-X',
      method,
      ...(proxyUrl ? ['-x', proxyUrl] : []),
      '-H',
      `Authorization: Bearer ${token}`,
      '-H',
      'Accept: application/json'
    ];
    if (bodyObj !== undefined) {
      const inFile = join(tmp, 'request.json');
      writeFileSync(inFile, JSON.stringify(bodyObj));
      args.push('-H', 'Content-Type: application/json', '--data-binary', `@${inFile}`);
    }
    args.push('-o', outFile, '-w', '%{http_code}', url.toString());
    const status = execFileSync('curl', args, { encoding: 'utf8' }).trim();
    const body = parseJson(readFileSync(outFile, 'utf8'));
    const code = Number(status);
    if (!code || code >= 400) {
      throw new Error(
        `${method} ${url.pathname} -> HTTP ${status}: ${body?.error?.message || JSON.stringify(body)}`
      );
    }
    return body;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function apiPost(path, body) {
  const url = new URL(API + path);
  if (teamId) url.searchParams.set('teamId', teamId);
  return curlRequest('POST', url, body);
}

async function waitForDeployment(uid, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const d = await api(`/v6/deployments/${encodeURIComponent(uid)}`);
    if (['READY', 'ERROR', 'CANCELED'].includes(d.readyState)) return d;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`部署 ${uid} 在 ${timeoutMs / 1000}s 内未就绪`);
}

function collectFiles(nodes, prefix = '') {
  const files = [];
  for (const node of nodes || []) {
    const p = `${prefix}/${node.name}`;
    if (node.type === 'file' && node.uid) {
      files.push({ uid: node.uid, path: p });
    } else if (Array.isArray(node.children)) {
      files.push(...collectFiles(node.children, p));
    }
  }
  return files;
}

async function main() {
  const projectsRes = await api('/v9/projects?limit=100');
  const projects = projectsRes.projects || [];
  console.log(`[认证] 通过，可见 ${projects.length} 个项目`);
  if (!projectSelector) {
    console.log('[项目] 请通过 VERCEL_PROJECT 指定目标项目，当前可见项目：');
    for (const p of projects) console.log(`  - ${p.name} (${p.id})`);
    process.exit(0);
  }
  const project = projects.find(
    (p) => p.name === projectSelector || p.id === projectSelector
  );
  if (!project) {
    console.log('[项目] 未找到匹配项，当前可见项目：');
    for (const p of projects) console.log(`  - ${p.name} (${p.id})`);
    fail(`指定的项目不存在: ${projectSelector}`);
  }
  console.log(`[项目] 目标: ${project.name} (${project.id})`);

  const deploymentsRes = await api(
    `/v6/deployments?projectId=${encodeURIComponent(project.id)}&target=production&limit=10`
  );
  const deployment = (deploymentsRes.deployments || []).find(
    (d) => d.readyState === 'READY'
  );
  if (!deployment) {
    fail('未找到 READY 状态的生产部署');
  }
  console.log(`[部署] 当前生产部署: ${deployment.uid} (${deployment.url})`);

  let tree;
  try {
    tree = await api(`/v6/deployments/${encodeURIComponent(deployment.uid)}/files`);
  } catch (err) {
    if (String(err.message).includes('404')) {
      fail(
        '无法获取生产部署的文件树：该部署很可能由 Git 集成创建。' +
          'Vercel API 仅对 CLI/API 直接上传的部署返回文件树，请改为在主站源码仓库中替换 newpod/ 后部署。'
      );
    }
    throw err;
  }

  const files = collectFiles(tree);
  const topLevels = new Set(files.map((f) => f.path.split('/').filter(Boolean)[0]));
  const commonRoot =
    topLevels.size === 1 &&
    files.some((f) => /(^|\/)(vercel\.json|package\.json)$/.test(f.path))
      ? [...topLevels][0]
      : '';
  const strip = commonRoot ? `/${commonRoot}/` : '/';
  console.log(
    `[文件树] 共 ${files.length} 个文件${commonRoot ? `，剥离公共根目录 /${commonRoot}` : ''}，开始下载...`
  );

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const workDir = join(tmpdir(), `newpod-deploy-${stamp}`);
  const restoreDir = join(workDir, 'restore');
  mkdirSync(restoreDir, { recursive: true });

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    const content = await api(
      `/v8/deployments/${encodeURIComponent(deployment.uid)}/files/${encodeURIComponent(f.uid)}`
    );
    const encoded = typeof content === 'string' ? content : content.data;
    if (typeof encoded !== 'string') {
      fail(`文件 ${f.path} 返回格式异常，未包含 base64 data`);
    }
    const rel = f.path.startsWith(strip)
      ? f.path.slice(strip.length)
      : f.path.replace(/^\//, '');
    const dest = join(restoreDir, ...rel.split('/'));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, Buffer.from(encoded, 'base64'));
    if ((i + 1) % 50 === 0 || i + 1 === files.length) {
      console.log(`  已下载 ${i + 1}/${files.length}`);
    }
  }

  const candidates = ['newpod', 'public/newpod'];
  const detected = candidates.find((c) =>
    existsSync(join(restoreDir, ...c.split('/')))
  );
  let targetDirName = detected;
  if (!targetDirName) {
    console.log('[目录] 未自动找到 newpod 或 public/newpod，顶层目录如下：');
    for (const entry of readdirSync(restoreDir)) {
      console.log(`  - ${entry}`);
    }
    fail('请确认新目录在文件树中的实际路径，并调整脚本中的 candidates');
  }
  const targetAbs = join(restoreDir, ...targetDirName.split('/'));
  const backupDir = join(workDir, 'backup-newpod');
  cpSync(targetAbs, backupDir, { recursive: true });
  rmSync(targetAbs, { recursive: true, force: true });
  cpSync(distDir, targetAbs, { recursive: true });
  console.log(`[替换] ${targetDirName}/ 已替换为 ${distDir}`);
  console.log(`[备份] 原目录保存在: ${backupDir}`);
  console.log(`[待部署目录] ${restoreDir}`);

  const projectJson = {
    projectId: project.id,
    orgId: project.teamId || project.accountId || deployment.ownerId || ''
  };
  mkdirSync(join(restoreDir, '.vercel'), { recursive: true });
  writeFileSync(
    join(restoreDir, '.vercel', 'project.json'),
    JSON.stringify(projectJson, null, 2) + '\n'
  );

  if (dryRun) {
    console.log('[DRY_RUN] 已跳过部署。检查完毕后可在该目录运行: vercel deploy --prod --yes');
    return;
  }

  const uploadPayload = (root) => {
    const out = [];
    const walk = (base) => {
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (entry.name === '.vercel') continue;
        const p = join(base, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (entry.isFile()) {
          out.push({
            file: relative(root, p).split(sep).join('/'),
            data: readFileSync(p).toString('base64'),
            encoding: 'base64'
          });
        }
      }
    };
    walk(root);
    return out;
  };

  const createDeployment = async (root, note) => {
    const body = {
      name: project.name,
      project: project.id,
      deploymentId: deployment.uid,
      target: 'production',
      files: uploadPayload(root)
    };
    const settings = {};
    if (project.nodeVersion) settings.nodeVersion = project.nodeVersion;
    if (project.framework !== undefined) settings.framework = project.framework;
    if (Object.keys(settings).length > 0) body.projectSettings = settings;
    console.log(`[部署] ${note}，上传 ${body.files.length} 个文件...`);
    const created = await apiPost(
      '/v13/deployments?forceNew=1&skipAutoDetectionConfirmation=1',
      body
    );
    const id = created.id || created.uid;
    const result = await waitForDeployment(id);
    console.log(`[部署] ${id} -> ${result.readyState}`);
    return { id, result };
  };

  const created = await createDeployment(restoreDir, '新产物');
  if (created.result.readyState !== 'READY') {
    console.error('[回滚] 新部署未就绪，使用备份目录恢复生产...');
    const rollbackRoot = join(workDir, 'restore-backup');
    cpSync(restoreDir, rollbackRoot, { recursive: true });
    const targetInRollback = join(rollbackRoot, ...targetDirName.split('/'));
    rmSync(targetInRollback, { recursive: true, force: true });
    cpSync(backupDir, targetInRollback, { recursive: true });
    const rolled = await createDeployment(rollbackRoot, '回滚旧产物');
    fail(`新部署失败 (${created.result.readyState})，已回滚到 ${rolled.id}`);
  }

  console.log(
    `[完成] 生产部署已就绪: ${created.id}，域名: ${(project.targets?.production?.alias || []).join(', ')}`
  );
}

main().catch((err) => {
  fail(err?.message || String(err));
});
