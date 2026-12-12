import { Router } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { authGuard, hashPassword, matches } from './auth.ts'
import { transaction } from './store.ts'
import { getPreferences, savePreferences } from './preferences.ts'
import { money } from './catalog.ts'
import { HttpError } from './errors.ts'
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const password = z.string().min(10).max(128)
export function accounts(db: DatabaseSync, clock: () => number, demo: boolean) {
  const r = Router()
  const guard = authGuard(db, clock)
  const throttle = rateLimit({
    limit: 30,
    windowMs: 900000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  })
  function issue(id: string, purpose: string) {
    const token = randomBytes(32).toString('base64url')
    db.prepare('DELETE FROM account_links WHERE expires<=? OR (userId=? AND purpose=?)').run(
      clock(),
      id,
      purpose,
    )
    db.prepare('INSERT INTO account_links VALUES(?,?,?,?)').run(
      digest(token),
      id,
      purpose,
      clock() + 900000,
    )
    db.prepare('INSERT INTO demo_mail VALUES(?,?)').run(digest(token), token)
  }
  if (demo && process.env.NODE_ENV !== 'production') {
    r.use(['/account', '/me/verify'], (req, _res, next) => {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? ''))
        throw new HttpError(403, 'LOCAL_ONLY', 'Local demo mailbox only.')
      next()
    })
    r.get('/account/mailbox', (_req, res) =>
      res.json(
        db
          .prepare(
            'SELECT m.token,u.email,l.purpose,l.expires FROM demo_mail m JOIN account_links l ON l.digest=m.digest JOIN users u ON u.id=l.userId WHERE expires>? ORDER BY l.rowid DESC',
          )
          .all(clock()),
      ),
    )
    r.post('/me/verify', guard, throttle, (_req, res) => {
      transaction(db, () => issue(res.locals.user.id, 'verify'))
      res.sendStatus(204)
    })
    r.post('/account/recover', throttle, (req, res) => {
      const email = z.email().toLowerCase().parse(req.body.email)
      const user = db.prepare('SELECT id FROM users WHERE email=?').get(email)
      if (user) transaction(db, () => issue(String(user.id), 'reset'))
      res.sendStatus(204)
    })
    r.post('/account/consume', throttle, async (req, res) => {
      const body = z
        .object({ token: z.string().max(128), password: password.optional() })
        .parse(req.body)
      const hash = body.password ? await hashPassword(body.password) : null
      transaction(db, () => {
        const d = digest(body.token),
          link = db
            .prepare('SELECT * FROM account_links WHERE digest=? AND expires>?')
            .get(d, clock())
        if (!link) throw new HttpError(410, 'EXPIRED', 'This link has expired or was already used.')
        if (link.purpose === 'reset') {
          if (!hash) throw new HttpError(400, 'PASSWORD', 'Enter your new password.')
          db.prepare('UPDATE users SET passwordHash=? WHERE id=?').run(hash, link.userId)
          db.prepare('DELETE FROM sessions WHERE userId=?').run(link.userId)
        } else
          db.prepare(
            'INSERT INTO profiles(userId,verified) VALUES(?,1) ON CONFLICT(userId) DO UPDATE SET verified=1',
          ).run(link.userId)
        db.prepare('DELETE FROM account_links WHERE digest=?').run(d)
      })
      res.sendStatus(204)
    })
  }
  r.get('/me/profile', guard, (_req, res) => {
    const u = res.locals.user,
      p = db
        .prepare('SELECT phone,language,neighborhood,updates,verified FROM profiles WHERE userId=?')
        .get(u.id)
    res.json({
      name: u.name,
      email: u.email,
      phone: '',
      language: '',
      neighborhood: '',
      updates: 0,
      verified: 0,
      ...p,
      ...getPreferences(db, u.id),
    })
  })
  r.put('/me/profile', guard, (req, res) => {
    const text = z.string().trim().max(100).default(''),
      p = z
        .object({
          name: z.string().trim().min(1).max(80),
          phone: text,
          language: text,
          neighborhood: text,
          updates: z.boolean().default(false),
          categories: z.array(z.string().max(40)).max(20).optional(),
          maxPrice: money.nullable().optional(),
        })
        .parse(req.body),
      u = res.locals.user
    transaction(db, () => {
      db.prepare('UPDATE users SET name=? WHERE id=?').run(p.name, u.id)
      db.prepare(
        'INSERT INTO profiles(userId,phone,language,neighborhood,updates) VALUES(?,?,?,?,?) ON CONFLICT(userId) DO UPDATE SET phone=excluded.phone,language=excluded.language,neighborhood=excluded.neighborhood,updates=excluded.updates',
      ).run(u.id, p.phone, p.language, p.neighborhood, Number(p.updates))
      if (p.categories !== undefined)
        savePreferences(db, u.id, { categories: p.categories, maxPrice: p.maxPrice ?? null })
    })
    res.sendStatus(204)
  })
  r.post('/me/password', guard, throttle, async (req, res) => {
    const p = z.object({ current: z.string().max(128), password }).parse(req.body),
      u = res.locals.user
    const old = String(
      db.prepare('SELECT passwordHash FROM users WHERE id=?').get(u.id)!.passwordHash,
    )
    if (!(await matches(p.current, old)))
      throw new HttpError(400, 'PASSWORD', 'Current password is incorrect.')
    const updated = await hashPassword(p.password)
    transaction(db, () => {
      if (
        !db
          .prepare('UPDATE users SET passwordHash=? WHERE id=? AND passwordHash=?')
          .run(updated, u.id, old).changes
      )
        throw new HttpError(409, 'PASSWORD_CHANGED', 'Sign in again.')
      db.prepare('DELETE FROM sessions WHERE userId=? AND digest<>?').run(u.id, res.locals.session)
      db.prepare("DELETE FROM account_links WHERE userId=? AND purpose='reset'").run(u.id)
    })
    res.sendStatus(204)
  })
  return r
}
