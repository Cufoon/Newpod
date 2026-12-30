import { createRequire } from 'module';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { vitePluginForArco } from '@arco-plugins/vite-react';

const require = createRequire(import.meta.url);

function createProxyAgent(proxyUrl: string | URL) {
  const urlObj = new URL(proxyUrl);
  const isHttps = urlObj.protocol === 'https:';
  const httpModule = isHttps ? require('https') : require('http');

  return new httpModule.Agent({
    host: urlObj.hostname,
    port: urlObj.port || (isHttps ? 443 : 80),
    proxyAuth: urlObj.username ? `${urlObj.username}:${urlObj.password}` : undefined
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useProxy = env.USE_LOCAL_PROXY === 'true';
  const proxyUrl = env.PROXY_URL || '';

  return {
    base: './',
    plugins: [react(), vitePluginForArco({ style: 'css' })],
    resolve: {
      alias: {
        '@': '/src',
        $assets: '/src/assets',
        $dns: '/src/dns',
        $components: '/src/components',
        $hooks: '/src/hooks',
        $pages: '/src/pages',
        $service: '/src/service',
        $src: '/src',
        $store: '/src/store',
        $utils: '/src/utils'
      }
    },
    css: {
      modules: {
        exportGlobals: true,
        generateScopedName: '[hash:base64:12]',
        localsConvention: 'camelCaseOnly'
      }
    },
    server: {
      proxy: {
        '/api': {
          target: 'https://dnspod.tencentcloudapi.com/',
          secure: false,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
          headers: {
            host: 'dnspod.tencentcloudapi.com',
            'content-type': 'application/json; charset=utf-8'
          }
        },
        '/cloudflare-api': {
          target: 'https://api.cloudflare.com/client/v4/',
          secure: false,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/cloudflare-api/, ''),
          configure: (proxy) => {
            if (useProxy && proxyUrl) {
              console.log(`[Proxy] 使用代理: ${proxyUrl}`);
              proxy.agent = createProxyAgent(proxyUrl);
            }
          }
        }
      }
    },
    preview: {
      proxy: {
        '/api': {
          target: 'https://dnspod.tencentcloudapi.com/',
          secure: false,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
          headers: {
            host: 'dnspod.tencentcloudapi.com',
            'content-type': 'application/json; charset=utf-8'
          }
        },
        '/cloudflare-api': {
          target: 'https://api.cloudflare.com/client/v4/',
          secure: false,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/cloudflare-api/, ''),
          configure: (proxy: { agent?: unknown }) => {
            if (useProxy && proxyUrl) {
              console.log(`[Proxy] 使用代理: ${proxyUrl}`);
              proxy.agent = createProxyAgent(proxyUrl);
            }
          }
        }
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('@arco-design/web-react/icon')) {
              return 'arco_icon';
            }
            if (id.includes('@arco-design/web-react/es/Button')) {
              return 'arco_button';
            }
            if (id.includes('@arco-design/web-react/es/Form')) {
              return 'arco_form';
            }
            if (id.includes('@arco-design/web-react/es/List')) {
              return 'arco_list';
            }
            if (id.includes('@arco-design/web-react/es/Select')) {
              return 'arco_select';
            }
            if (id.includes('@arco-design/web-react')) {
              return 'arco';
            }
            if (
              id.includes('@fortawesome/fontawesome-svg-core') ||
              id.includes('@fortawesome/free-regular-svg-icons') ||
              id.includes('@fortawesome/free-solid-svg-icons') ||
              id.includes('@fortawesome/react-fontawesome')
            ) {
              return 'fortawesome';
            }
            if (
              id.includes('axios') ||
              id.includes('classnames') ||
              id.includes('localforage') ||
              id.includes('qs') ||
              id.includes('react') ||
              id.includes('react-dom') ||
              id.includes('uuid')
            ) {
              return 'react';
            }
            if (id.includes('react-router-dom')) {
              return 'react_router';
            }
          }
        }
      }
    }
  };
});