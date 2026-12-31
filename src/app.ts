import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { routes } from './routes/registry'
import { toExpressHandler, type WebHandler } from './lib/server/node-adapter'

const METHOD_KEYS = { GET: 'get', POST: 'post', PUT: 'put', PATCH: 'patch', DELETE: 'delete' } as const
const METHODS = Object.keys(METHOD_KEYS) as (keyof typeof METHOD_KEYS)[]

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', true)
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }))

  const allowedOrigins = (process.env.CLIENT_URL ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    })
  )

  // Route handlers read the raw body themselves, so keep it unparsed for them.
  app.use(express.raw({ type: () => true, limit: '6mb' }))

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'caresync-server' })
  })

  for (const route of routes) {
    for (const method of METHODS) {
      const handler = (route.module as Record<string, unknown>)[method]
      if (typeof handler !== 'function') continue
      app[METHOD_KEYS[method]](route.path, toExpressHandler(handler as WebHandler))
    }
  }

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.log('[caresync-server] Unhandled error:', error.message)
    if (res.headersSent) {
      res.end()
      return
    }
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })

  return app
}
