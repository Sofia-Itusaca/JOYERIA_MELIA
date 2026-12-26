import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleExchangeRateRequest, type ServerEnv } from './src/server/exchangeRate'

/**
 * Solo en local (`vite` y `vite preview`): sirve GET /api/exchange-rate con el mismo
 * código que la función de Vercel, para no consultar nunca al BCRP desde el navegador.
 * No afecta al build ni a producción.
 */
function exchangeRateDevApi(env: ServerEnv): Plugin {
  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/exchange-rate')) return next()
    const response = await handleExchangeRateRequest(new Request(`http://localhost${req.url}`, { method: req.method }), env)
    res.statusCode = response.status
    response.headers.forEach((value, key) => res.setHeader(key, value))
    res.end(await response.text())
  }
  return {
    name: 'joyas-melia-exchange-rate-dev-api',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: '/',

    plugins: [
      react(),
      tailwindcss(),
      // Solo la URL y la clave pública: la tarea de sincronización no se monta en local.
      exchangeRateDevApi({
        supabaseUrl: env.VITE_SUPABASE_URL,
        supabaseReadKey: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY,
      }),
    ],
  }
})
