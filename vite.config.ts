import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { localServer } from './config/local-server.ts'
import { configuredBrowserOrigins } from './src/public-config.ts'
import { buildInfoPlugin, createBuildInfo } from './config/build-info.ts'

export default defineConfig(({ command, mode }) => {
  const root = process.cwd()
  const publicEnv = loadEnv(mode, root, 'AUTOFIX_PUBLIC_')
  const allowedOrigins = configuredBrowserOrigins(publicEnv.AUTOFIX_PUBLIC_ORIGIN)
  const adapter = mode === 'fixtures' || (command === 'serve' && mode === 'development') ? 'fixtures' : 'backend'
  const buildInfo = createBuildInfo(root, adapter, mode, allowedOrigins)
  return {
    plugins: [react(), tailwindcss(), buildInfoPlugin(buildInfo)],
    server: localServer,
    preview: localServer,
    envPrefix: [],
    build: { sourcemap: false },
    define: {
      __AUTOFIX_ALLOWED_ORIGINS__: JSON.stringify(allowedOrigins),
      __AUTOFIX_MODE__: JSON.stringify(adapter),
      __AUTOFIX_BUILD_INFO__: JSON.stringify(buildInfo),
    },
  }
})
