import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts'],
    setupFiles: [],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@cos/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@cos/communication': path.resolve(__dirname, '../../packages/communication/src'),
      '@cos/payments': path.resolve(__dirname, '../../packages/payments/src'),
      '@cos/ai': path.resolve(__dirname, '../../packages/ai/src'),
    },
  },
});
