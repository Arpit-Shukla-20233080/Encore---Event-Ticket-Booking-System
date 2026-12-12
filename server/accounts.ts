import { Router, type RequestHandler } from 'express'
import { createToken, digest } from './credentials.ts'
import { rateLimit } from 'express-rate-limit'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { authGuard, hashPassword, matches } from './auth.ts'
import { transaction } from './transaction.ts'
import { profileRouter } from './profile.ts'
import { HttpError } from './errors.ts'
const password = z.string().min(10).max(128)
const loopback: RequestHandler = (req, _res, next) => {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? ''))
    throw new HttpError(403, 'LOCAL_ONLY', 'Local demo mailbox only.')
  next()
}

export function accounts(db: DatabaseSync, clock: () => number, demo: boolean) {
  return accountRoutes(
    db,
    clock,
    demo && process.env.NODE_ENV !== 'production' ? loopback : undefined,
  )
}

export function accountRoutes(db: DatabaseSync, clock: () => number, mailbox?: RequestHandler) {
  const r = Router()
  const guard = authGuard(db, clock)
  const throttle = rateLimit({
    limit: 30,
    windowMs: 900000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  })
  function issue(id: string, purpose: string) {
    const token = createToken()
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
  if (mailbox) {
    r.get('/account/mailbox', mailbox, (_req, res) =>
      res.json(
        db
          .prepare(
            'SELECT m.token,u.email,l.purpose,l.expires FROM demo_mail m JOIN account_links l ON l.digest=m.digest JOIN users u ON u.id=l.userId WHERE expires>? ORDER BY l.rowid DESC',
          )
          .all(clock()),
      ),
    )
    r.post('/me/verify', mailbox, guard, throttle, (_req, res) => {
      transaction(db, () => issue(res.locals.user.id, 'verify'))
      res.sendStatus(204)
    })
    r.post('/account/recover', mailbox, throttle, (req, res) => {
      const email = z.email().toLowerCase().parse(req.body.email)
      const user = db.prepare('SELECT id FROM users WHERE email=?').get(email)
      if (user) transaction(db, () => issue(String(user.id), 'reset'))
      res.sendStatus(204)
    })
    r.post('/account/consume', mailbox, throttle, async (req, res) => {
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
  r.use(profileRouter(db, guard))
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
