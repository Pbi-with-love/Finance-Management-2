import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: 'frontend',
  plugins: [tailwindcss()],
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
  build: { outDir: '../dist/frontend', emptyOutDir: true }
})
