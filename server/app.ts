import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { adminOnly, authGuard, authRouter } from './auth.ts'
import { eventView, type EventRow } from './catalog.ts'
import { eventRouter } from './events.ts'
import { bookingRouter } from './bookings.ts'
import { commerceRouter } from './commerce.ts'
import { discoveryRouter } from './discovery.ts'
import { studioRouter } from './studio.ts'
import { assistantRouter } from './assistant.ts'
import { availableModel } from './ollama.ts'
import { accounts } from './accounts.ts'
import { workspaceRouter } from './workspace.ts'
import { ticketRouter } from './tickets.ts'
import { HttpError } from './errors.ts'

export function createApp(
  db: DatabaseSync,
  options: { clock?: () => number; demo?: boolean } = {},
) {
  const clock = options.clock ?? Date.now
  const app = express()
  app.disable('x-powered-by')
  app.use(
    helmet({
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          'worker-src': ["'self'", 'blob:'],
          'script-src': ["'self'", "'wasm-unsafe-eval'"],
          'connect-src': ["'self'", 'blob:'],
          'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org'],
          'upgrade-insecure-requests': process.env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  )
  app.use('/api', (req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Request-Id': randomUUID() })
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      throw new HttpError(403, 'CROSS_SITE', 'Cross-site changes are blocked.')
    next()
  })
  app.use(express.json({ limit: '16kb' }))
  app.get('/api/health', (_req, res) => {
    db.prepare('SELECT 1').get()
    res.json({ status: 'ok' })
  })
  const weights = resolve(process.env.ENCORE_MODEL || '.cache/SmolLM2-360M-Instruct-Q4_K_M.gguf')
  app.get('/api/config', async (_req, res) => {
    const ollama = await availableModel()
    res.json({ demo: options.demo === true, model: Boolean(ollama) || existsSync(weights), ollama })
  })
  app.use('/api', accounts(db, clock, options.demo === true))
  app.use('/api/auth', authRouter(db, clock))
  app.use('/api', authGuard(db, clock))
  app.get('/api/admin/events', adminOnly, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM events WHERE archived=0 ORDER BY startsAt,code')
      .all() as EventRow[]
    res.json(rows.map(eventView))
  })
  app.get('/api/model/weights', (_req, res) => {
    if (!existsSync(weights))
      throw new HttpError(404, 'MODEL_ABSENT', 'Run npm run model:setup to enable local inference.')
    res.sendFile(weights, { dotfiles: 'allow' })
  })
  app.use('/api', assistantRouter(db, clock))
  app.use('/api/workspace', workspaceRouter(db, clock))
  app.use('/api', ticketRouter(db, clock))
  app.use('/api/events', eventRouter(db, clock))
  app.use('/api', bookingRouter(db, clock))
  app.use('/api', commerceRouter(db, clock), discoveryRouter(db, clock), studioRouter(db, clock))
  app.use('/api', () => {
    throw new HttpError(404, 'NOT_FOUND', 'This API route does not exist.')
  })
  const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof z.ZodError) {
      const fields = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
      res.status(400).json({
        error: {
          code: 'VALIDATION',
          message: fields.map((f) => [f.field, f.message].filter(Boolean).join(': ')).join('. '),
          fields,
        },
      })
      return
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } })
      return
    }
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      res
        .status(err.status)
        .json({ error: { code: 'INVALID_BODY', message: 'Send a valid JSON body up to 16 KB.' } })
      return
    }
    console.error({ requestId: res.get('X-Request-Id'), message: err.message })
    res
      .status(500)
      .json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } })
  }
  app.use(errors)
  return app
}
