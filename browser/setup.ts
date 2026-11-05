import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export default async function setup() {
  // Start the owned server directly, not an HTTP probe of an unbound port (which
  // can hang in filtered environments). This still uses the real strict 5173 config
  // and never reuses someone else's frontend/integration server.
  const root = fileURLToPath(new URL('../', import.meta.url))
  const server = await createServer({ root, configFile: `${root}vite.config.ts`, mode: 'development', clearScreen: false })
  try { await server.listen() }
  catch (error) { await server.close(); throw error }
  return () => server.close()
}
