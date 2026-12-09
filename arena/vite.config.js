import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3080',
      '/healthz': 'http://localhost:3080',
      '/ws': {
        target: 'ws://localhost:3080',
        ws: true,
      },
    },
  },
})
