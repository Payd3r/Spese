import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from 'vite-plugin-pwa';

// https://vitejs.dev/config/
const now = new Date();
const pad = (n: number) => String(n).padStart(2, '0');
const BUILD = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}.${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
// Dev proxy target: PROXY_TARGET=https://... npx vite  (default: local backend)
const PROXY = process.env.PROXY_TARGET || 'http://localhost:3001';

export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify('2.0'),
    __APP_BUILD__: JSON.stringify(BUILD),
  },
  server: {
    host: "::",
    port: 8080,
    proxy: {
      '/api': {
        target: PROXY,
        changeOrigin: true,
        secure: false,
      },
      '/health': {
        target: PROXY,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'robots.txt'],
      manifest: {
        id: '/',
        name: 'Tracking Spese',
        short_name: 'Spese',
        description: 'Applicazione per gestire le tue spese e entrate',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        lang: 'it',
        categories: ['finance'],
        icons: [
          { src: '/icon-192.png?v=5', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png?v=5', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png?v=5', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apple-touch-icon.png?v=5', sizes: '180x180', type: 'image/png', purpose: 'any' }
        ],
        shortcuts: [
          { name: 'Nuova spesa', short_name: 'Spesa', url: '/moves?new=expense', icons: [{ src: '/icon-192.png?v=5', sizes: '192x192', type: 'image/png' }] },
          { name: 'Movimenti', short_name: 'Movimenti', url: '/moves', icons: [{ src: '/icon-192.png?v=5', sizes: '192x192', type: 'image/png' }] }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,svg,woff,woff2}', 'icon-*.png', 'apple-touch-icon.png'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        enabled: false
      }
    })
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
