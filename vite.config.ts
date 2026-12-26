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
      {
        name: 'inline-favicon-links',
        transformIndexHtml(html: string): string {
          const toDataUri = (filename: string): string | null => {
            const filePath = path.resolve(__dirname, 'public', filename);
            if (!fs.existsSync(filePath)) return null;
            return `data:image/png;base64,${fs.readFileSync(filePath).toString('base64')}`;
          };
          const icon32 = toDataUri('favicon-32x32.png');
          const icon192 = toDataUri('pwa-192x192.png');
          let out = html;
          if (icon32) {
            out = out.replace(/href="\.?\/favicon-32x32\.png(?:\?[^"]*)?"/, `href="${icon32}"`);
          }
          if (icon192) {
            out = out.replace(/href="\.?\/pwa-192x192\.png(?:\?[^"]*)?"/, `href="${icon192}"`);
          }
          return out;
        },
      },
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

          html = html
            .replace(/href="\.\/manifest\.webmanifest"/gi, 'href="/manifest.webmanifest"')
            .replace(/href="\.\/apple-touch-icon\.png"/gi, 'href="/apple-touch-icon.png"');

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
        includeManifestIcons: false,
        includeAssets: [],
        manifest: {
          id: '/',
          name: 'ab mobil.com',
          short_name: 'ab mobil',
          description:
            'Mobile shop management for smartphone IMEI tracking, accessory inventory, POS sales, customer credit, and multi-branch operations.',
          theme_color: '#0A162E',
          background_color: '#0A162E',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          prefer_related_applications: false,
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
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
          globPatterns: ['**/*.{ico,png,svg,woff,woff2}'],
          globIgnores: ['**/index.html', '**/manifest.webmanifest', 'assets/**'],
          ignoreURLParametersMatching: [/^v$/],
          navigateFallback: null,
          manifestTransforms: [
            async (entries) => {
              const seen = new Set<string>();
              const manifest = entries.filter((entry) => {
                if (
                  entry.url === 'index.html' ||
                  entry.url.endsWith('/index.html') ||
                  entry.url === 'manifest.webmanifest' ||
                  entry.url.endsWith('/manifest.webmanifest') ||
                  entry.url.startsWith('assets/')
                ) {
                  return false;
                }
                if (seen.has(entry.url)) return false;
                seen.add(entry.url);
                return true;
              });
              return { manifest, warnings: [] };
            },
          ],
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/__'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ab-pages-v3',
                networkTimeoutSeconds: 8,
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/(pwa-(?:maskable-)?(?:192|512)x(?:192|512)\.png|apple-touch-icon\.png|favicon-32x32\.png|favicon\.ico|icon\.svg)$/.test(
                  url.pathname
                ),
              handler: 'CacheFirst',
              options: {
                cacheName: 'ab-icons-v1',
                cacheableResponse: {
                  statuses: [200],
                },
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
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
      {
        name: 'strip-dynamic-manifest-from-sw',
        apply: 'build',
        closeBundle: {
          order: 'post',
          sequential: true,
          handler(): void {
            const swPath = path.resolve(__dirname, 'dist', 'sw.js');
            if (!fs.existsSync(swPath)) return;
            const original = fs.readFileSync(swPath, 'utf8');
            // Match both minified ({url:"manifest.webmanifest",revision:"..."})
            // and pretty-printed ({\n  "url": "manifest.webmanifest",\n  "revision": "..."\n}) entries.
            const entryPattern =
              /\{\s*["']?url["']?\s*:\s*["'](?:manifest\.webmanifest|index\.html)["']\s*,\s*["']?revision["']?\s*:\s*["'][^"']*["']\s*\}/g;
            const updated = original
              .replace(new RegExp(`,\\s*${entryPattern.source}`, 'g'), '')
              .replace(new RegExp(`${entryPattern.source}\\s*,?`, 'g'), '');
            if (updated !== original) {
              fs.writeFileSync(swPath, updated, 'utf8');
            }
          },
        },
      },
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
