import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy:
      process.env.VITE_MSW === 'true'
        ? undefined
        : {
            '/api': {
              target: 'http://localhost:8000',
              changeOrigin: true,
            },
          },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // React 19 + Router + Query sit in the entry chunk; the app entry is
    // ~191 kB gzip and the lazy chat chunk is ~98 kB gzip.
    chunkSizeWarningLimit: 700,
  },
})
