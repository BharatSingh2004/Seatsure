import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server forwards /api/* to the Express API. The browser therefore
// talks to ONE origin (localhost:5173), so the httpOnly SameSite=Strict
// auth cookies are sent automatically.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
})
