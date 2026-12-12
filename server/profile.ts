import { Router, type RequestHandler } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { transaction } from './transaction.ts'
import { getPreferences, savePreferences } from './preferences.ts'
import { money } from './catalog.ts'

export function profileRouter(db: DatabaseSync, guard: RequestHandler) {
  const r = Router()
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
  return r
}
