import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ and inlines built CSS/JS into dist/index.html
      // so subpath or gateway-routed deployments never 404 on /assets/*.
      {
        name: 'copy-and-inline-dist-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          const indexHtmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexHtmlPath)) {
            return;
          }

          let html = fs.readFileSync(indexHtmlPath, 'utf8');

          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'][^"']*\/assets\/([^"'/?#]+\.css)["'][^>]*>/gi,
            (tag, filename: string) => {
              const cssPath = path.join(distDir, 'assets', filename);
              if (!fs.existsSync(cssPath)) return tag;
              const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
              return `<style>${css}</style>`;
            }
          );

          let inlinedJs = '';
          html = html.replace(
            /<script\b[^>]*type=["']module["'][^>]*src=["'][^"']*\/assets\/([^"'/?#]+\.js)["'][^>]*><\/script>/gi,
            (tag, filename: string) => {
              const jsPath = path.join(distDir, 'assets', filename);
              if (!fs.existsSync(jsPath)) return tag;
              inlinedJs = fs
                .readFileSync(jsPath, 'utf8')
                .replace(/<\/(script)/gi, '<\\/$1');
              return '';
            }
          );

          if (inlinedJs) {
            html = html.replace('</body>', () => `<script type="module">${inlinedJs}</script></body>`);
          }

          fs.writeFileSync(indexHtmlPath, html, 'utf8');
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        useCredentials: true,
        includeAssets: [
          'icon.svg',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'ab mobil.com',
          short_name: 'ab mobil',
          description:
            'Mobile shop management for smartphone IMEI tracking, accessory inventory, POS sales, customer credit, and multi-branch operations.',
          theme_color: '#0A162E',
          background_color: '#0A162E',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: './pwa-192x192.png?v=3',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png?v=3',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-192x192.png?v=3',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: './pwa-maskable-512x512.png?v=3',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/index.html', '**/manifest.webmanifest'],
          ignoreURLParametersMatching: [/^v$/],
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/__'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ab-pages-v2',
                networkTimeoutSeconds: 8,
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
          navigateFallbackAllowlist: [/^\/__never_match__$/],
          suppressWarnings: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    preview: {
      allowedHosts: true,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
