import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  // 部署到子路径（如 GitHub Pages 项目站点 /xiangmu/）时用 VITE_BASE_PATH 指定，本地与根路径部署保持 '/'
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      // 本地开发时上传图片（/uploads/xxx）由 Express 提供，避免被 SPA 回退成 index.html
      '/uploads': { target: 'http://localhost:3000', changeOrigin: true }
    }
  },
  build: { outDir: 'dist' }
})
