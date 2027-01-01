import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';

/**
 * ビルドモード
 * - 既定 (npm run build)        : PWA 版。GitHub Pages 等に配置し、スマホ/Windows にインストール可能
 * - single (npm run build:single): 1 ファイルの HTML。Windows でダブルクリックしてオフライン実行
 */
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    // 相対パス: どのサブパス (GitHub Pages の /<repo>/) や file:// でも動作
    base: './',
    plugins: [
      react(),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
            manifest: {
              name: 'SC-300 Study Hub',
              short_name: 'SC-300',
              description: 'SC-300 (Microsoft Identity and Access Administrator) 学習アプリ',
              lang: 'ja',
              start_url: './',
              scope: './',
              display: 'standalone',
              orientation: 'any',
              background_color: '#0F172A',
              theme_color: '#004578',
              icons: [
                { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
                { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
                { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              // 全画面・問題データをプリキャッシュしてオフラインで学習可能に
              globPatterns: ['**/*.{js,css,html,svg,png,json}'],
              globIgnores: ['sc300-study.html'],
              navigateFallback: 'index.html',
              // 同じ Pages に同梱している論文レポートアプリには SC-300 の画面を返さない
              navigateFallbackDenylist: [/\/paper-report\//],
            },
          }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000, cssCodeSplit: false }
      : {
          rolldownOptions: {
            output: {
              // 更新頻度の低いライブラリを別ファイルに分ける。recharts なども react に依存するため、react を優先する
              codeSplitting: {
                groups: [
                  { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/, priority: 2 },
                  { name: 'charts', test: /node_modules[\\/]recharts[\\/]/, priority: 1 },
                  { name: 'motion', test: /node_modules[\\/]framer-motion[\\/]/, priority: 1 },
                ],
              },
            },
          },
        },
  };
});
