import { identity } from './scope.ts'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { DatabaseSync } from 'node:sqlite'
import { Router, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { HttpError } from './errors.ts'
import { transaction } from './store.ts'
import type { User } from '../shared/contracts.ts'

const derive = promisify(scrypt)
const email = z.string().trim().toLowerCase().email().max(254)
const login = z.object({ email, password: z.string().min(1).max(128) })
const registration = login.extend({
  name: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(128),
})
const lifetime = 7 * 86400_000
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const cookie = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = (await derive(password, salt, 64)) as Buffer
  return salt + '.' + key.toString('hex')
}

export async function matches(password: string, encoded: string) {
  const [salt, hex] = encoded.split('.')
  return timingSafeEqual((await derive(password, salt, 64)) as Buffer, Buffer.from(hex, 'hex'))
}

export function authGuard(db: DatabaseSync, clock: () => number): RequestHandler {
  return (req, res, next) => {
    const bearer = req.headers.authorization?.match(/^Bearer ([\w-]+)$/i)?.[1]
    const token =
      bearer ?? req.headers.cookie?.match(/(?:^|;\s*)encore_session=([\w-]+)(?:;|$)/)?.[1]
    const session = token && digest(token)
    const user =
      session &&
      db
        .prepare(
          `SELECT u.id,u.name,u.email,u.role FROM sessions s
      JOIN users u ON u.id=s.userId WHERE s.digest=? AND s.expiresAt>?`,
        )
        .get(session, clock())
    if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.')
    res.locals.user = identity(db, user as User)
    res.locals.session = session
    next()
  }
}

export const adminOnly: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'admin')
    throw new HttpError(403, 'ADMIN_REQUIRED', 'An administrator account is required.')
  next()
}

export function authRouter(db: DatabaseSync, clock: () => number) {
  const router = Router()
  const throttle = rateLimit({
    windowMs: 15 * 60_000,
    limit: 90,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: { code: 'RATE_LIMIT', message: 'Too many attempts. Please try again later.' },
    },
  })
  function issue(user: User) {
    const token = randomBytes(32).toString('base64url')
    db.prepare('DELETE FROM sessions WHERE expiresAt<=?').run(clock())
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(
      digest(token),
      user.id,
      clock() + lifetime,
    )
    return { user: identity(db, user), token }
  }
  router.post('/register', throttle, async (req, res) => {
    const { name, email, password } = registration.parse(req.body)
    const encoded = await hashPassword(password)
    const user: User = { id: randomUUID(), name, email, role: 'user' }
    const result = transaction(db, () => {
      const inserted = db
        .prepare('INSERT INTO users VALUES (?,?,?,?,?) ON CONFLICT(email) DO NOTHING')
        .run(user.id, name, email, encoded, 'user')
      if (!inserted.changes)
        throw new HttpError(409, 'EMAIL_TAKEN', 'An account already uses this email.')
      return issue(user)
    })
    res
      .cookie('encore_session', result.token, { ...cookie, maxAge: lifetime })
      .status(201)
      .json(result)
  })
  router.post('/login', throttle, async (req, res) => {
    const input = login.parse(req.body)
    const row = db.prepare('SELECT * FROM users WHERE email=?').get(input.email) as
      (User & { passwordHash: string }) | undefined
    // Run the same password derivation for unknown accounts.
    const ok = await matches(
      input.password,
      row?.passwordHash ?? '00000000000000000000000000000000.' + '0'.repeat(128),
    )
    if (
      !ok ||
      !row ||
      db.prepare('SELECT passwordHash FROM users WHERE id=?').get(row.id)?.passwordHash !==
        row.passwordHash
    )
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    const { passwordHash: _hash, ...user } = row
    const result = issue(user)
    res.cookie('encore_session', result.token, { ...cookie, maxAge: lifetime }).json(result)
  })
  router.use(authGuard(db, clock))
  router.get('/me', (_req, res) => res.json({ user: res.locals.user }))
  router.post('/logout', (_req, res) => {
    db.prepare('DELETE FROM sessions WHERE digest=?').run(res.locals.session)
    res.clearCookie('encore_session', cookie).sendStatus(204)
  })
  return router
}
