import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { Router } from 'express'
import type { Booking } from '../shared/contracts.ts'
import { z } from 'zod'
import { count, money, eventView, findEvent, type EventRow } from './catalog.ts'
import { HttpError } from './errors.ts'
import { transaction } from './store.ts'

type JoinedBooking = EventRow & {
  bookingId: string
  userId: string
  tickets: number
  unitCents: number
  totalCents: number
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}
const joined = `SELECT e.*,b.id AS bookingId,b.userId,b.tickets,b.unitCents,b.totalCents,b.bookedAt,b.status
  FROM bookings b JOIN events e ON b.eventId=e.id`
function view({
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
    const { tickets, expectedUnitPrice } = z
      .object({ tickets: count, expectedUnitPrice: money.optional() })
      .parse(req.body)
    const key = z.string().min(1).max(128).optional().parse(req.get('Idempotency-Key')) ?? null
    const userId: string = res.locals.user.id
    const eventId = req.params.id
    const result = transaction(db, () => {
      if (key) {
        const prior = db
          .prepare('SELECT id,eventId,tickets FROM bookings WHERE userId=? AND retryKey=?')
          .get(userId, key)
        if (prior) {
          if (prior.tickets !== tickets || prior.eventId !== eventId)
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
      return { status: 201, booking: view(findBooking(db, id)) }
    })
    res.status(result.status).json(result.booking)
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
