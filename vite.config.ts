import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * DEV ONLY: serves the user's real Money Manager export from `dev-data/` so the
 * app can be previewed with real data. The file is git-ignored and this route
 * does not exist in production builds (`apply: 'serve'`).
 */
function devSeedData(): Plugin {
  const file = resolve(import.meta.dirname, 'dev-data/money-manager-export.xls');
  return {
    name: 'inoutly-dev-seed',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/seed.xls', (_req, res) => {
        if (!existsSync(file)) {
          res.statusCode = 404;
          res.end('No dev seed file');
          return;
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readFileSync(file));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devSeedData()],
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', sourcemap: false },
});
