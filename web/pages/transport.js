import { get, set } from 'idb-keyval'
import { ZodError } from 'zod'
import { Router, dispatch } from './router.js'
import { openDemoStore } from './sqlite.js'
import { identity, adminOnly } from '../../server/scope.ts'
import { eventView } from '../../server/catalog.ts'
import { eventRouter } from '../../server/events.ts'
import { bookingRouter } from '../../server/bookings.ts'
import { commerceRouter } from '../../server/commerce.ts'
import { discoveryRouter } from '../../server/discovery.ts'
import { studioRouter } from '../../server/studio.ts'
import { workspaceRouter } from '../../server/workspace.ts'
import { ticketRouter } from '../../server/tickets.ts'
import { assistantRouter } from '../../server/assistant.ts'
import { profileRouter } from '../../server/profile.ts'
import { HttpError } from '../../server/errors.ts'

const key = 'encore-pages-v1:' + new URL('.', document.baseURI).pathname
const profiles = new Set(
  ['guest', 'owner', 'second', 'staff', 'admin'].map((role) => role + '@encore.test'),
)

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

function routes(db) {
  const router = Router()
  router.get('/admin/events', adminOnly, (_req, res) =>
    res.json(
      db
        .prepare('SELECT * FROM events WHERE archived=0 ORDER BY startsAt,code')
        .all()
        .map(eventView),
    ),
  )
  const clock = Date.now
  router.use('/workspace', workspaceRouter(db, clock))
  router.use('', ticketRouter(db, clock))
  router.use('/events', eventRouter(db, clock))
  for (const group of [
    bookingRouter,
    commerceRouter,
    discoveryRouter,
    studioRouter,
    assistantRouter,
  ]) {
    router.use('', group(db, clock))
  }
  router.use(
    '',
    profileRouter(db, (_req, _res, next) => next()),
  )
  return router
}

async function request(db, url, options) {
  if (url.pathname === '/auth/login' && options.method === 'POST') {
    const { email } = JSON.parse(options.body)
    if (!profiles.has(email)) throw new HttpError(400, 'ROLE', 'Choose a demo role.')
    db.prepare("INSERT OR REPLACE INTO settings VALUES('pages.user',?)").run(email)
  }
  if (url.pathname === '/auth/logout' && options.method === 'POST') {
    db.exec("DELETE FROM settings WHERE key='pages.user'")
    return new Response(null, { status: 204 })
  }
  const row = db
    .prepare(
      "SELECT id,name,email,role FROM users WHERE email=(SELECT value FROM settings WHERE key='pages.user')",
    )
    .get()
  if (!row) throw new HttpError(401, 'LOGIN', 'Choose a demo role to continue.')
  const user = identity(db, row)
  if (['/auth/me', '/auth/login'].includes(url.pathname)) return Response.json({ user })
  return dispatch(routes(db), url, options, user)
}

export async function demoFetch(path, options = {}) {
  if (path === '/config') return Response.json({ demo: true, model: false, ollama: null })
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
      if (firstVisit) {
        dateSeason(db)
        await set(key, db.export())
        db.exec('PRAGMA foreign_keys=ON')
      }
      let response
      try {
        response = await request(db, new URL(path, location.origin), options)
      } catch (error) {
        if (!(error instanceof HttpError || error instanceof ZodError)) throw error
        response = Response.json(
          { error: { message: error.message } },
          { status: error.status || 400 },
        )
      }
      if (options.method && options.method !== 'GET') await set(key, db.export())
      return response
    } finally {
      db.close()
    }
  })
}
