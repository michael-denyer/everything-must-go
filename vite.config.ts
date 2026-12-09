import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: process.env.EMG_BASE ?? '/',
  plugins: [
    {
      name: 'dev-csp-hmr',
      apply: 'serve',
      transformIndexHtml(html: string) {
        return html.replace(
          /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]+)(")/i,
          "$1$2; connect-src 'self' ws: wss:$3",
        );
      },
    },
  ],
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
