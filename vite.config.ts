/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Deezer sends no CORS headers; proxy keeps the live-API provider same-origin.
      '/api/deezer': {
        target: 'https://api.deezer.com',
        changeOrigin: true,
        rewrite: p => p.replace(/^\/api\/deezer/, ''),
      },
    },
  },
  test: { environment: 'node' },
})
