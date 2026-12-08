import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { SECURITY_HEADERS } from './security-headers.ts'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5730 },
  // The production build is previewed with the same security headers as the live site, so the
  // browser tests (which run against the preview) prove the app works under them.
  preview: { headers: SECURITY_HEADERS },
})
