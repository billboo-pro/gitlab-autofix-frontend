import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './browser',
  globalSetup: './browser/setup.ts',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:5173', serviceWorkers: 'block', reducedMotion: 'reduce',
    trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop-light', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 }, colorScheme: 'light' } },
    { name: 'mobile-dark', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true } },
  ],
})
