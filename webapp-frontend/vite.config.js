import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const backend = process.env.VITE_DEV_API_TARGET ?? 'http://localhost:3000';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Flask API (auth, admin users/departments, floor plans). VITE_FLASK_TARGET is the older name, still honored.
  const flaskBackend =
    env.VITE_DEV_AUTH_TARGET || process.env.VITE_FLASK_TARGET || 'http://localhost:5000';
  return {
  plugins: [react()],
  // Older phones run Chrome 80 and the office TV Chrome 69: build the JS and CSS down to them instead of Vite's
  // Chrome 87 default. Missing built-ins are filled in by src/polyfills.js.
  build: {
    target: ['es2019', 'chrome69', 'edge88', 'firefox78', 'safari13'],
    cssTarget: ['chrome69', 'edge88', 'firefox78', 'safari13'],
  },
  // Reuse the existing product assets while the legacy frontend is still present.
  publicDir: '../public',
  server: {
    proxy: {
      '/api/auth': { target: flaskBackend, changeOrigin: true },
      '/api/admin/floor-plans': { target: flaskBackend, changeOrigin: true },
      '/api/admin/users': { target: flaskBackend, changeOrigin: true },
      '/api/admin/departments': { target: flaskBackend, changeOrigin: true },
      '/api/admin/displays': { target: flaskBackend, changeOrigin: true },
      '/api/admin/insights': { target: flaskBackend, changeOrigin: true },
      '/api/admin/desk-labels': { target: flaskBackend, changeOrigin: true },
      '/api/admin/audit': { target: flaskBackend, changeOrigin: true },
      '/api/admin/seat-assignments': { target: flaskBackend, changeOrigin: true },
      '/api/desk': { target: flaskBackend, changeOrigin: true },
      '/api/public': { target: flaskBackend, changeOrigin: true },
      '/api': { target: backend, changeOrigin: true },
      '/labels': { target: backend, changeOrigin: true },
      '/healthz': { target: backend, changeOrigin: true },
    },
  },
  };
});
