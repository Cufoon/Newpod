import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { HttpProxyAgent } from 'http-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useProxy = env.USE_LOCAL_PROXY === 'true';
  const proxyUrl = env.PROXY_URL || '';
  // 生产部署在 /newpod/ 子目录；配合 hash 路由使用绝对路径避免无尾斜杠时资源 404
  const base = process.env.VITE_BASE || env.VITE_BASE || (command === 'build' ? '/newpod/' : '/');

  const proxyOptions = {
    '/api': {
      target: 'https://dnspod.tencentcloudapi.com/',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api/, ''),
      headers: {
        host: 'dnspod.tencentcloudapi.com',
        'content-type': 'application/json; charset=utf-8'
      }
    },
    '/cloudflare-api': {
      target: 'https://api.cloudflare.com/client/v4/',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/cloudflare-api/, ''),
      configure: (proxy: { agent?: unknown }, options: { target?: unknown }) => {
        if (!useProxy || !proxyUrl) return;
        const rawTarget = options.target;
        const target =
          typeof rawTarget === 'string'
            ? rawTarget
            : rawTarget && typeof rawTarget === 'object' && 'href' in rawTarget
              ? String((rawTarget as { href: unknown }).href)
              : '';
        console.log(`[Proxy] 使用代理: ${proxyUrl}`);
        proxy.agent = target.startsWith('https:')
          ? new HttpsProxyAgent(proxyUrl)
          : new HttpProxyAgent(proxyUrl);
      }
    }
  };

  return {
    base,
    plugins: [
      react(),
      {
        name: 'inject-app-base',
        transformIndexHtml(html: string) {
          return html.replace(/__APP_BASE__/g, base.replace(/\/$/, ''));
        }
      }
    ],
    resolve: {
      alias: {
        '@': srcDir,
        $assets: `${srcDir}/assets`,
        $dns: `${srcDir}/dns`,
        $components: `${srcDir}/components`,
        $hooks: `${srcDir}/hooks`,
        $pages: `${srcDir}/pages`,
        $src: srcDir,
        $utils: `${srcDir}/utils`
      }
    },
    css: {
      modules: {
        exportGlobals: true,
        generateScopedName: '[hash:base64:12]',
        localsConvention: 'camelCaseOnly'
      }
    },
    server: { proxy: proxyOptions },
    preview: { proxy: proxyOptions },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('react-router') ||
              id.includes('@remix-run/router')
            ) {
              return 'react_router';
            }
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/')
            ) {
              return 'react';
            }
            return undefined;
          }
        }
      }
    }
  };
});
