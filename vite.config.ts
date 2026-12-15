import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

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
