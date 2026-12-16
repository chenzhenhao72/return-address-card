import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  plugins: [vue()],
  server:{host:'localhost',port:5173,strictPort:true,proxy:{
    '/api':'http://127.0.0.1:18767','/healthz':'http://127.0.0.1:18767'
  }},
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'], restoreMocks: true },
})
