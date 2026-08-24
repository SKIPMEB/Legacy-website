import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Your React app lives in /client, not in the project root.
  // This fixes Vite 404 and "Cannot resolve entry module index.html".
  root: 'client',

  // Keep .env in the project root so backend and frontend settings stay together.
  envDir: '.',

  plugins: [react()],

  build: {
    // server/index.js serves ../dist, so build the React app there.
    outDir: '../dist',
    emptyOutDir: true,
  },

  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: [
      'legacyrp.se',
      'www.legacyrp.se',
      '193.181.23.197',
      'localhost',
      '127.0.0.1',
    ],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      '/auth': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      '/map-tiles': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
})
