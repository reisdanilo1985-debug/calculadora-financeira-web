import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import fs from 'fs'

/** Ícones gerados por `npm run pwa:icons` (pwa-assets.config.ts) a partir de public/icon.svg. */
const ICON_192 = [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]

/**
 * Cabeçalhos de segurança que a Vercel aplica a todas as rotas (vercel.json).
 * Repetidos no `vite preview` para a CSP ser testada localmente antes do deploy.
 */
function cabecalhosSegurancaVercel(): Record<string, string> {
  const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'vercel.json'), 'utf8')) as {
    headers?: { source: string; headers: { key: string; value: string }[] }[]
  }
  const geral = vercel.headers?.find(h => h.source === '/(.*)')
  return Object.fromEntries((geral?.headers ?? []).map(h => [h.key, h.value]))
}

/** Chunks (prefixo do nome) carregados sob demanda e fora do precache. */
const PESADOS = ['xlsx', 'excel*', 'jszip*', 'pdf', 'jspdf*', 'html2canvas*', 'purify*', 'index.es', 'generateCategoricalChart', 'LineChart'];

/**
 * Emite `warm.json` com os chunks do recharts (fora do precache, mas usados por 4 abas).
 * O app os baixa em ociosidade (src/lib/aquecerCache.ts) para o cache de runtime do SW: as abas
 * com gráficos funcionam offline sem inflar o precache.
 */
function listaAquecimento(): Plugin {
  return {
    name: 'lista-aquecimento',
    apply: 'build',
    generateBundle(_, bundle) {
      const arquivos = Object.values(bundle)
        .filter(c => c.type === 'chunk' && /^(generateCategoricalChart|LineChart)/.test(c.name))
        .map(c => `/${c.fileName}`);
      this.emitFile({ type: 'asset', fileName: 'warm.json', source: JSON.stringify(arquivos) });
    },
  };
}

/** Versão do app (package.json) — vai no link de compartilhamento e no histórico. */
const APP_VERSION = (JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string }).version

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [
    react(),
    listaAquecimento(),
    VitePWA({
      // Nova versão fica "waiting" até o usuário aceitar no toast (UpdateToast.tsx)
      registerType: 'prompt',
      // Registro feito uma única vez via useRegisterSW (virtual:pwa-register/react)
      injectRegister: false,
      includeAssets: ['icon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png', 'atalho-hp12c-192x192.png'],
      manifest: {
        id: '/',
        name: 'Correção Financeira',
        short_name: 'Correção Fin.',
        description:
          'Calculadora e plataforma de análise financeira — correção monetária, tesouraria, câmbio, WACC e aposentadoria.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: '/#/app/calculadora',
        scope: '/',
        display: 'standalone',
        // Explícito: a 12C pede paisagem só em runtime (fullscreen + lock); o app como um todo continua livre
        orientation: 'any',
        display_override: ['standalone', 'minimal-ui'],
        background_color: '#0a0c0d',
        theme_color: '#0a0c0d',
        categories: ['finance', 'business', 'productivity'],
        icons: [
          { src: '/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
        shortcuts: [
          { name: 'Calculadora', short_name: 'Calc.', url: '/#/app/calculadora', icons: ICON_192 },
          { name: 'Comparador', short_name: 'Comparar', url: '/#/app/comparador', icons: ICON_192 },
          { name: 'Câmbio', short_name: 'Câmbio', url: '/#/app/cambio', icons: ICON_192 },
          { name: 'Tesouraria', short_name: 'Tesour.', url: '/#/app/tesouraria', icons: ICON_192 },
          // Sem gesto do usuário no atalho: a aba mostra a tela de entrada ("Entrar em modo 12C"). `orientation` segue 'any'.
          { name: 'Calculadora 12C', short_name: '12C', url: '/#/app/hp12c', icons: [{ src: '/atalho-hp12c-192x192.png', sizes: '192x192', type: 'image/png' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff2}'],
        // Bibliotecas pesadas e só sob demanda ficam FORA do precache (meta: precache <= 1 MiB);
        // entram no cache de runtime (CacheFirst, abaixo) no primeiro uso online.
        // Fontes também ficam de fora: são baixadas no 1º carregamento online e guardadas no cache de runtime.
        globIgnores: [...PESADOS.map(n => `assets/${n}-*.js`), 'assets/*.woff2'],
        // O hash (#/app/...) nunca chega ao SW: toda navegação cai no shell
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        inlineWorkboxRuntime: true,
        runtimeCaching: [
          {
            // Fontes self-host (hash no nome): CacheFirst
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.+\.(woff2|ttf)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fontes',
              matchOptions: { ignoreVary: true },
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Chunks JS fora do precache (xlsx, jspdf, recharts...): imutáveis (hash no nome) → CacheFirst.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'chunks-sob-demanda',
              // Vary: Origin (vite preview/CDNs) fazia o <script type=module> não casar com o fetch() do aquecimento
              matchOptions: { ignoreVary: true },
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // GETs da API (mesma origem no dev, Render em produção — a URL só é conhecida no build).
            // NetworkFirst: online sempre busca dado novo; offline devolve o último em cache.
            // POSTs (cálculos) nunca são cacheados.
            // Só origem própria ou Render, e nunca rotas administrativas/de cálculo (item 11 da revisão)
            urlPattern: ({ url, request, sameOrigin }) =>
              request.method === 'GET' &&
              (sameOrigin || /\.onrender\.com$/.test(url.hostname)) &&
              /^\/api\//.test(url.pathname) &&
              !/^\/api\/(admin|calcular|tesouraria\/calc)/.test(url.pathname),
            handler: 'NetworkFirst',
            method: 'GET',
            options: {
              cacheName: 'api-get',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 15 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      devOptions: {
        // Desligado por padrão (SW em dev atrapalha o HMR). Ligar com VITE_PWA_DEV=1.
        enabled: process.env.VITE_PWA_DEV === '1',
        type: 'module',
        navigateFallback: 'index.html',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Motor de cálculo compilado a partir do fonte (ESM, tree-shaking); carregado só no cálculo local
      '@correcao/core': path.resolve(__dirname, '../core/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.E2E_API_PORT || 3001}`,
        changeOrigin: true,
      },
    },
  },
  preview: {
    // `vite preview` (build de produção com service worker) — mesma API do dev
    port: 4173,
    headers: cabecalhosSegurancaVercel(),
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.E2E_API_PORT || 3001}`,
        changeOrigin: true,
      },
    },
  },
})
