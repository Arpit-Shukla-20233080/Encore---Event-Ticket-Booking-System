import { get, set } from 'idb-keyval'
import { pagesChanges } from '../src/pagesChanges'
import { ZodError } from 'zod'
import { Router, dispatch } from './router.js'
import { openDemoStore } from './sqlite.js'
import { adminOnly } from '../../server/scope.ts'
import { eventView } from '../../server/catalog.ts'
import { eventRouter } from '../../server/events.ts'
import { bookingRouter } from '../../server/bookings.ts'
import { commerceRouter } from '../../server/commerce.ts'
import { discoveryRouter } from '../../server/discovery.ts'
import { studioRouter } from '../../server/studio.ts'
import { workspaceRouter } from '../../server/workspace.ts'
import { ticketRouter } from '../../server/tickets.ts'
import { assistantRouter } from '../../server/assistant.ts'
import { accountRoutes } from '../../server/accounts.ts'
import { authGuard, authRouter } from '../../server/auth.ts'
import { createToken, digest, hashPassword } from './credentials.js'
import { HttpError } from '../../server/errors.ts'

const key = 'encore-pages-v1:' + new URL('.', document.baseURI).pathname
// The first Pages release stored role selections and blank hashes for synthetic accounts.
async function migrateAccounts(db) {
  if (db.prepare("SELECT 1 FROM settings WHERE key='pages.accounts.v2'").get()) return false
  if (db.prepare("SELECT 1 FROM users WHERE passwordHash='' LIMIT 1").get()) {
    const hash = await hashPassword('EncoreLocal2026!')
    db.prepare(
      "UPDATE users SET passwordHash=? WHERE passwordHash='' AND id IN ('demo-guest','demo-owner','demo-second','demo-staff','demo-admin')",
    ).run(hash)
  }
  const prior = db
    .prepare("SELECT id FROM users WHERE email=(SELECT value FROM settings WHERE key='pages.user')")
    .get()
  if (prior) {
    const token = createToken()
    db.prepare('INSERT INTO sessions(digest,userId,expiresAt) VALUES(?,?,?)').run(
      digest(token),
      prior.id,
      Date.now() + 7 * 86400000,
    )
    db.prepare("INSERT OR REPLACE INTO settings VALUES('pages.token',?)").run(token)
  }
  db.exec(
    "DELETE FROM settings WHERE key='pages.user'; INSERT INTO settings VALUES('pages.accounts.v2','1')",
  )
  return true
}

// Anchor the synthetic season to the visitor's first visit, including sales history.
function dateSeason(db) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const anchor = db.prepare("SELECT value FROM settings WHERE key='season.v1'").get().value
  const days = (Date.parse(today) - Date.parse(anchor)) / 86400000
  for (const [table, column] of [
    ['events', 'startsAt'],
    ['bookings', 'bookedAt'],
    ['cancellations', 'cancelledAt'],
    ['admissions', 'admittedAt'],
    ['payment_attempts', 'occurredAt'],
  ]) {
    db.prepare(`UPDATE ${table} SET ${column}=strftime('%Y-%m-%dT%H:%M:%fZ',${column},?)`).run(
      days + ' days',
    )
  }
  db.prepare('UPDATE quotes SET expiresAt=expiresAt+?').run(days * 86400000)
}

function routes(db, plan) {
  const router = Router()
  const clock = Date.now
  router.use('/auth', authRouter(db, clock))
  router.use(
    '',
    accountRoutes(db, clock, (_req, _res, next) => next()),
  )
  router.use(authGuard(db, clock))
  router.get('/admin/events', adminOnly, (_req, res) =>
    res.json(
      db
        .prepare('SELECT * FROM events WHERE archived=0 ORDER BY startsAt,code')
        .all()
        .map(eventView),
    ),
  )
  router.use(
    '',
    assistantRouter(db, clock, async () => plan),
  )
  router.use('/workspace', workspaceRouter(db, clock))
  router.use('', ticketRouter(db, clock))
  router.use('/events', eventRouter(db, clock))
  for (const group of [bookingRouter, commerceRouter, discoveryRouter, studioRouter]) {
    router.use('', group(db, clock))
  }
  return router
}

async function request(db, url, options, plan) {
  const prior = db.prepare("SELECT value FROM settings WHERE key='pages.token'").get()?.value
  const session = { token: prior }
  const response = await dispatch(routes(db, plan), url, options, session)
  if (prior !== session.token)
    db.prepare("INSERT OR REPLACE INTO settings VALUES('pages.token',?)").run(session.token)
  return response
}

export async function demoFetch(path, options = {}) {
  if (path === '/config')
    return Response.json({ demo: true, model: true, ollama: null, browserModel: true })
  let plan
  if (path === '/assistant' && options.body) {
    const input = JSON.parse(options.body)
    if (input.inference === 'ollama') {
      const { planQuestion } = await import('./qwen')
      plan = await planQuestion(input.question)
    }
  }
  return navigator.locks.request(key, async () => {
    let bytes = await get(key)
    const firstVisit = !bytes
    if (firstVisit) {
      const seed = await fetch(new URL('demo.sqlite', document.baseURI))
      if (!seed.ok) throw Error('Could not load the demo lineup. Reload to try again.')
      bytes = new Uint8Array(await seed.arrayBuffer())
    }
    const db = await openDemoStore(bytes)
    try {
      const migrated = await migrateAccounts(db)
      if (firstVisit) dateSeason(db)
      if (firstVisit || migrated) {
        await set(key, db.export())
        db.exec('PRAGMA foreign_keys=ON')
      }
      let response
      try {
        response = await request(db, new URL(path, location.origin), options, plan)
      } catch (error) {
        if (!(error instanceof HttpError || error instanceof ZodError)) throw error
        response = Response.json(
          { error: { message: error.message } },
          { status: error.status || 400 },
        )
      }
      if (options.method && options.method !== 'GET') {
        const changed = db.prepare('SELECT total_changes() AS count').get().count > 0
        if (changed) {
          await set(key, db.export())
          pagesChanges?.postMessage('updated')
        }
      }
      return response
    } finally {
      db.close()
    }
  })
}
