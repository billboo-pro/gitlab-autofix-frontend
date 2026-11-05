import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fixtureBuildDefines } from './config/fixture-build.ts'

export default defineConfig({
  plugins: [react()],
  define: fixtureBuildDefines,
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    restoreMocks: true,
    maxWorkers: 4,
  },
})
