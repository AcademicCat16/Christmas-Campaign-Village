import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves the site from /Christmas-Campaign-Village/.
export default defineConfig({
  base: '/Christmas-Campaign-Village/',
  plugins: [react()],
  build: { sourcemap: false, chunkSizeWarningLimit: 1500 },
  server: { port: 5410 },
})
