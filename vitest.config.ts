import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Configuración solo para tests (no afecta a `vite build`).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
});
