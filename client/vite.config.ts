import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    // Pass any request starting with /api on to our Express server.
    proxy: {
      '/api': 'http://server:3000',
    },
  },
});
