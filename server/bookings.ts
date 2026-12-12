import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { Router } from 'express'
import type { Booking } from '../shared/contracts.ts'
import { z } from 'zod'
import { count, money, eventView, findEvent, type EventRow } from './catalog.ts'
import { HttpError } from './errors.ts'
import { transaction } from './transaction.ts'
import { instrument, validatePayment } from './commerce.ts'

type JoinedBooking = EventRow & {
  paymentJson: string | null
  bookingId: string
  userId: string
  tickets: number
  unitCents: number
  totalCents: number
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}
const joined = `SELECT e.*,b.id AS bookingId,b.userId,b.tickets,b.unitCents,b.totalCents,b.bookedAt,b.status
  ,CASE WHEN p.bookingId IS NOT NULL THEN json_object('reference',p.reference,'instrument',p.instrument,
    'amount',p.amountCents/100.0,'discount',q.discountCents/100.0,'coupon',q.coupon,'status',p.status) END AS paymentJson
  FROM bookings b JOIN events e ON b.eventId=e.id LEFT JOIN payments p ON p.bookingId=b.id LEFT JOIN quotes q ON q.id=p.quoteId`
function view({
  paymentJson,
  bookingId,
  userId,
  tickets,
  unitCents,
  totalCents,
  bookedAt,
  status,
  ...event
}: JoinedBooking): Booking {
  return {
    payment: paymentJson ? JSON.parse(paymentJson) : null,
    id: bookingId,
    userId,
    event: eventView(event),
    tickets,
    unitPrice: unitCents / 100,
    totalPrice: totalCents / 100,
    bookedAt,
    status,
  }
}
function findBooking(db: DatabaseSync, id: string) {
  const row = db.prepare(joined + ' WHERE b.id=?').get(id) as JoinedBooking | undefined
  if (!row) throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking could not be found.')
  return row
}
function beforeStart(startsAt: string, now: number) {
  if (Date.parse(startsAt) <= now)
    throw new HttpError(409, 'EVENT_STARTED', 'This event has already started.')
}

export function bookingRouter(db: DatabaseSync, clock: () => number) {
  const router = Router()
  router.post('/events/:id/book', (req, res) => {
    const {
      tickets,
      expectedUnitPrice,
      quoteId,
      instrument: method,
    } = z
      .object({
        tickets: count,
        expectedUnitPrice: money.optional(),
        quoteId: z.uuid().optional(),
        instrument: instrument.optional(),
      })
      .refine(
        (v) => Boolean(v.quoteId) === Boolean(v.instrument),
        'A payment requires a quote and a test instrument.',
      )
      .parse(req.body)
    const key = z.string().min(1).max(128).optional().parse(req.get('Idempotency-Key')) ?? null
    const userId: string = res.locals.user.id
    const eventId = req.params.id
    const result = transaction(db, () => {
      if (key) {
        const prior = db
          .prepare(
            'SELECT b.id,b.eventId,b.tickets,p.quoteId FROM bookings b LEFT JOIN payments p ON p.bookingId=b.id WHERE b.userId=? AND b.retryKey=?',
          )
          .get(userId, key)
        if (prior) {
          if (
            prior.tickets !== tickets ||
            prior.eventId !== eventId ||
            prior.quoteId !== (quoteId ?? null)
          )
            throw new HttpError(
              409,
              'RETRY_KEY_REUSED',
              'This checkout key already belongs to another request.',
            )
          return { status: 200, booking: view(findBooking(db, String(prior.id))) }
        }
      }
      const event = findEvent(db, eventId)
      const now = clock()
      beforeStart(event.startsAt, now)
      if (
        expectedUnitPrice !== undefined &&
        Math.round(expectedUnitPrice * 100) !== event.priceCents
      )
        throw new HttpError(
          409,
          'PRICE_CHANGED',
          'The ticket price changed. Review the updated total and confirm again.',
        )
      const charge =
        quoteId && method ? validatePayment(db, quoteId, userId, event, tickets, method, now) : null
      if (
        quoteId &&
        charge &&
        charge.amount > 0 &&
        ['test_timeout', 'test_cancel', 'test_decline'].includes(charge.method)
      ) {
        const failures = {
          test_timeout: [408, 'timeout', 'The demo bank timed out. Retry this payment.'],
          test_cancel: [409, 'cancelled', 'Authorization cancelled. Choose a method to retry.'],
          test_decline: [
            402,
            'declined',
            'The demo bank declined this card. Choose another payment method.',
          ],
        } as const
        const [status, outcome, message] = failures[charge.method as keyof typeof failures]
        db.prepare(
          'INSERT INTO payment_attempts(quoteId,method,outcome,occurredAt) VALUES(?,?,?,?)',
        ).run(quoteId, charge.method, outcome, new Date(now).toISOString())
        return { error: new HttpError(status, 'PAYMENT_' + outcome.toUpperCase(), message) }
      }
      const debit = db
        .prepare(
          `UPDATE events SET seatsAvailable=seatsAvailable-?,version=version+1
        WHERE id=? AND seatsAvailable>=?`,
        )
        .run(tickets, eventId, tickets)
      if (!debit.changes)
        throw new HttpError(409, 'INSUFFICIENT_SEATS', 'There are not enough tickets available.')
      const id = randomUUID()
      db.prepare(
        `INSERT INTO bookings(id,userId,eventId,tickets,unitCents,totalCents,bookedAt,retryKey)
        VALUES(?,?,?,?,?,?,?,?)`,
      ).run(
        id,
        userId,
        eventId,
        tickets,
        event.priceCents,
        tickets * event.priceCents,
        new Date(now).toISOString(),
        key,
      )
      if (charge && quoteId)
        db.prepare(
          "INSERT INTO payments(bookingId,quoteId,reference,instrument,amountCents,status) VALUES(?,?,?,?,?,'captured')",
        ).run(id, quoteId, 'EP-' + randomUUID(), charge.method, charge.amount)
      if (charge && quoteId)
        db.prepare(
          "INSERT INTO payment_attempts(quoteId,method,outcome,occurredAt) VALUES(?,?,'captured',?)",
        ).run(quoteId, charge.method, new Date(now).toISOString())
      return { status: 201, booking: view(findBooking(db, id)) }
    })
    if (result.error) throw result.error
    res.status(result.status!).json(result.booking)
  })
  router.get('/bookings/me', (_req, res) => {
    const rows = db
      .prepare(joined + ' WHERE b.userId=? ORDER BY b.bookedAt DESC,b.rowid DESC')
      .all(res.locals.user.id)
    res.json((rows as JoinedBooking[]).map(view))
  })
  router.get('/bookings/checkout/:key', (req, res) => {
    const row = db
      .prepare(joined + ' WHERE b.userId=? AND b.retryKey=?')
      .get(res.locals.user.id, req.params.key) as JoinedBooking | undefined
    if (!row)
      throw new HttpError(404, 'RECEIPT_NOT_FOUND', 'No booking was found for this checkout.')
    res.json(view(row))
  })
  router.post('/bookings/:id/cancel', (req, res) => {
    const result = transaction(db, () => {
      const b = findBooking(db, req.params.id)
      if (b.userId !== res.locals.user.id)
        throw new HttpError(403, 'NOT_OWNER', 'Only the booking owner can cancel.')
      if (b.status === 'cancelled')
        throw new HttpError(409, 'ALREADY_CANCELLED', 'This booking was already cancelled.')
      beforeStart(b.startsAt, clock())
      const instant = new Date(clock()).toISOString()
      db.prepare('INSERT INTO cancellations VALUES(?,?)').run(b.bookingId, instant)
      db.prepare(
        'INSERT INTO notifications(userId,eventId,createdAt) SELECT userId,eventId,? FROM waitlist WHERE eventId=?',
      ).run(instant, b.id)
      db.prepare('DELETE FROM waitlist WHERE eventId=?').run(b.id)
      db.prepare("UPDATE payments SET status='refunded' WHERE bookingId=?").run(b.bookingId)
      db.prepare('DELETE FROM admissions WHERE bookingId=?').run(b.bookingId)
      db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(b.bookingId)
      db.prepare(
        'UPDATE events SET seatsAvailable=seatsAvailable+?,version=version+1 WHERE id=?',
      ).run(b.tickets, b.id)
      return view(findBooking(db, b.bookingId))
    })
    res.json(result)
  })
  return router
}
