import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.json'
import { startupPlugin } from './scripts/startup-plugin'

export default defineConfig(({ command, mode }) => ({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    startupPlugin(),
    ...(command === 'build' || mode === 'extension' ? [crx({ manifest })] : []),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    cors: { origin: [/^chrome-extension:\/\//, /^http:\/\/127\.0\.0\.1(?::\d+)?$/] },
  },
  preview: { host: '127.0.0.1' },
  build: {
    target: 'chrome120',
    outDir: 'dist',
  },
}))
