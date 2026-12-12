import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { Router } from 'express'
import { z } from 'zod'
import { adminOnly } from './scope.ts'
import { count, money, findEvent, type EventRow } from './catalog.ts'
import { HttpError } from './errors.ts'
import { transaction } from './transaction.ts'
import type { Promotion, Quote } from '../shared/contracts.ts'

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,24}$/)
export const instrument = z.enum([
  'test_card',
  'test_upi',
  'test_wallet',
  'test_decline',
  'test_bank',
  'test_cancel',
  'test_timeout',
])
type QuoteRow = {
  id: string
  userId: string
  eventId: string
  tickets: number
  unitCents: number
  discountCents: number
  coupon: string | null
  expiresAt: number
}
const promotionSelect = `SELECT p.code,p.percent,p.minCents/100.0 AS minSpend,p.maxUses AS "limit",p.active,p.eventId,
  (SELECT count(*) FROM payments pay JOIN quotes q ON q.id=pay.quoteId WHERE q.coupon=p.code) AS used FROM promotions p`
export function offers(db: DatabaseSync, where: string, ...args: string[]): Promotion[] {
  return db
    .prepare(promotionSelect + where)
    .all(...args)
    .map((row) => ({ ...row, active: !!row.active })) as Promotion[]
}
function discount(db: DatabaseSync, coupon: string | null, eventId: string, subtotal: number) {
  if (!coupon) return 0
  const p = offers(db, ' WHERE p.code=?', coupon)[0]
  if (
    !p ||
    !p.active ||
    (p.eventId && p.eventId !== eventId) ||
    p.used >= p.limit ||
    subtotal < Math.round(p.minSpend * 100)
  )
    throw new HttpError(
      409,
      'OFFER_UNAVAILABLE',
      'This offer is unavailable for the selected tickets.',
    )
  return Number((BigInt(subtotal) * BigInt(p.percent) + 50n) / 100n)
}
function quoteView(q: QuoteRow): Quote {
  const subtotal = q.unitCents * q.tickets
  return {
    id: q.id,
    tickets: q.tickets,
    subtotal: subtotal / 100,
    discount: q.discountCents / 100,
    due: (subtotal - q.discountCents) / 100,
    coupon: q.coupon,
    expiresAt: new Date(q.expiresAt).toISOString(),
  }
}
export function validatePayment(
  db: DatabaseSync,
  id: string,
  userId: string,
  e: EventRow,
  tickets: number,
  method: string,
  now: number,
) {
  const q = db.prepare('SELECT * FROM quotes WHERE id=? AND userId=?').get(id, userId) as
    QuoteRow | undefined
  if (!q) throw new HttpError(404, 'QUOTE_NOT_FOUND', 'Checkout was not found.')
  if (db.prepare('SELECT 1 FROM payments WHERE quoteId=?').get(id))
    throw new HttpError(409, 'QUOTE_USED', 'This checkout already has a receipt.')
  if (
    q.eventId !== e.id ||
    q.tickets !== tickets ||
    q.expiresAt <= now ||
    q.unitCents !== e.priceCents
  )
    throw new HttpError(
      409,
      'QUOTE_CHANGED',
      'Review the latest ticket price and start a new checkout.',
    )
  if (discount(db, q.coupon, e.id, tickets * e.priceCents) !== q.discountCents)
    throw new HttpError(409, 'QUOTE_CHANGED', 'The discount changed. Request a fresh quote.')
  const due = tickets * q.unitCents - q.discountCents

  return { amount: due, method: due === 0 ? 'free' : method }
}
export function commerceRouter(db: DatabaseSync, clock: () => number) {
  const r = Router()
  r.get('/events/:id/offers', (req, res) => {
    findEvent(db, req.params.id)
    res.json(
      offers(
        db,
        ' WHERE p.active=1 AND (p.eventId IS NULL OR p.eventId=?) ORDER BY p.percent DESC,p.code',
        req.params.id,
      ).filter((p) => p.used < p.limit),
    )
  })
  r.post('/events/:id/quote', (req, res) => {
    const { tickets, coupon } = z
      .object({ tickets: count, coupon: code.optional() })
      .parse(req.body)
    const q = transaction(db, () => {
      const now = clock(),
        e = findEvent(db, req.params.id)
      if (Date.parse(e.startsAt) <= now || tickets > e.seatsAvailable)
        throw new HttpError(409, 'UNAVAILABLE', 'These tickets are no longer available.')
      const row: QuoteRow = {
        id: randomUUID(),
        userId: res.locals.user.id,
        eventId: e.id,
        tickets,
        unitCents: e.priceCents,
        discountCents: discount(db, coupon ?? null, e.id, e.priceCents * tickets),
        coupon: coupon ?? null,
        expiresAt: Math.min(now + 15 * 60000, Date.parse(e.startsAt)),
      }
      db.prepare(
        'DELETE FROM quotes WHERE expiresAt<=? AND NOT EXISTS (SELECT 1 FROM payments WHERE quoteId=quotes.id) AND NOT EXISTS(SELECT 1 FROM payment_attempts WHERE quoteId=quotes.id)',
      ).run(now)
      db.prepare(
        'INSERT INTO quotes(id,userId,eventId,tickets,unitCents,discountCents,coupon,expiresAt) VALUES(?,?,?,?,?,?,?,?)',
      ).run(
        row.id,
        row.userId,
        row.eventId,
        row.tickets,
        row.unitCents,
        row.discountCents,
        row.coupon,
        row.expiresAt,
      )
      return quoteView(row)
    })
    res.status(201).json(q)
  })
  r.get('/admin/promotions', adminOnly, (_req, res) => res.json(offers(db, ' ORDER BY p.code')))
  r.post('/admin/promotions', adminOnly, (req, res) => {
    const p = z
      .object({
        code,
        percent: z.number().int().min(1).max(100),
        minSpend: money.default(0),
        limit: count,
        eventId: z.string().optional().nullable(),
      })
      .parse(req.body)
    if (p.eventId) findEvent(db, p.eventId)
    const result = db
      .prepare(
        'INSERT INTO promotions(code,percent,minCents,maxUses,eventId) VALUES(?,?,?,?,?) ON CONFLICT(code) DO NOTHING',
      )
      .run(p.code, p.percent, Math.round(p.minSpend * 100), p.limit, p.eventId ?? null)
    if (!result.changes)
      throw new HttpError(409, 'DUPLICATE_OFFER', 'That coupon code already exists.')
    res.status(201).json(offers(db, ' WHERE p.code=?', p.code)[0])
  })
  r.patch('/admin/promotions/:code', adminOnly, (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body)
    if (
      !db
        .prepare('UPDATE promotions SET active=? WHERE code=?')
        .run(Number(active), req.params.code).changes
    )
      throw new HttpError(404, 'OFFER_NOT_FOUND', 'Offer was not found.')
    res.json({ active })
  })
  return r
}
