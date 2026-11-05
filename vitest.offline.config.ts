import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fixtureBuildDefines } from './config/fixture-build.ts'

export default defineConfig({
  plugins: [react()],
  define: fixtureBuildDefines,
  server: { middlewareMode: true, hmr: false, watch: null },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['tests/**', 'browser/**', 'node_modules/**'],
    api: false,
    watch: false,
    browser: { enabled: false },
    restoreMocks: true,
    fileParallelism: false,
    maxWorkers: 1,
  },
})
