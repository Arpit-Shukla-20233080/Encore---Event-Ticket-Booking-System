import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig(({ mode }) => ({
  resolve:
    mode === 'pages'
      ? {
          alias: {
            express: fileURLToPath(new URL('./web/pages/router.js', import.meta.url)),
            'node:crypto': fileURLToPath(new URL('./web/pages/crypto.js', import.meta.url)),
          },
        }
      : undefined,
  root: 'web',
  plugins: [react(), tailwind()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 3001) },
  },
  build: { outDir: '../dist', emptyOutDir: true },
}))
