import { Router } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { adminOnly } from './scope.ts'
import { HttpError } from './errors.ts'
import { transaction } from './transaction.ts'
import type { Overview } from '../shared/contracts.ts'

export function studioRouter(db: DatabaseSync, clock: () => number) {
  const r = Router()
  r.get('/venues', (_req, res) => {
    const rows = db
      .prepare(
        `WITH names AS (SELECT venue AS name FROM events WHERE archived=0 UNION SELECT name FROM venues)
   SELECT n.name,d.lat,d.lng,d.neighborhood,d.stepFree,d.transit,coalesce(v.address,'') AS address,coalesce(v.arrival,'') AS arrival,coalesce(v.accessibility,'') AS accessibility,
   (SELECT count(*) FROM events WHERE venue=n.name AND archived=0 AND startsAt>?) AS events
   FROM names n LEFT JOIN venues v ON v.name=n.name LEFT JOIN venue_details d ON d.name=n.name ORDER BY n.name`,
      )
      .all(new Date(clock()).toISOString())
    res.json(rows)
  })
  r.put('/admin/venues', adminOnly, (req, res) => {
    const field = z.string().trim().max(500)
    const v = z
      .object({
        name: z.string().trim().min(1).max(120),
        address: field,
        arrival: field,
        accessibility: field,
        createOnly: z.boolean().optional(),
      })
      .parse(req.body)
    const conflict = v.createOnly
      ? 'DO NOTHING'
      : 'DO UPDATE SET address=excluded.address,arrival=excluded.arrival,accessibility=excluded.accessibility'
    const changed = db
      .prepare('INSERT INTO venues VALUES(?,?,?,?) ON CONFLICT(name) ' + conflict)
      .run(v.name, v.address, v.arrival, v.accessibility)
    if (!changed.changes)
      throw new HttpError(
        409,
        'VENUE_EXISTS',
        'This venue already has a guide. Open it to edit the details.',
      )
    res.json(v)
  })
  r.get('/admin/guests', adminOnly, (req, res) => {
    const { eventId, q } = z
      .object({ eventId: z.string().default(''), q: z.string().max(254).default('') })
      .parse(req.query)
    res.json(
      db
        .prepare(
          `SELECT b.id,u.name,u.email,e.name AS eventName,e.id AS eventId,b.tickets,b.status,a.admittedAt
   FROM bookings b JOIN users u ON u.id=b.userId JOIN events e ON e.id=b.eventId LEFT JOIN admissions a ON a.bookingId=b.id
   WHERE (?='' OR e.id=?) AND (instr(lower(u.name||' '||u.email||' '||b.id),lower(?))>0 OR ?='')
   ORDER BY b.bookedAt DESC,b.rowid DESC`,
        )
        .all(eventId, eventId, q, q),
    )
  })
  r.post('/admin/guests/:id/check-in', adminOnly, (req, res) => {
    const admittedAt = new Date(clock()).toISOString()
    transaction(db, () => {
      const b = db.prepare('SELECT status FROM bookings WHERE id=?').get(req.params.id)
      if (!b) throw new HttpError(404, 'NOT_FOUND', 'Booking was not found.')
      if (b.status !== 'confirmed')
        throw new HttpError(409, 'CANCELLED', 'Cancelled tickets cannot be admitted.')
      const added = db
        .prepare('INSERT OR IGNORE INTO admissions VALUES(?,?,?)')
        .run(req.params.id, res.locals.user.id, admittedAt)
      if (!added.changes)
        throw new HttpError(409, 'ALREADY_ADMITTED', 'This party is already checked in.')
    })
    res.json({ admittedAt })
  })
  r.get('/admin/overview', adminOnly, (req, res) => {
    const period = z.enum(['current', 'previous']).default('current').parse(req.query.period)
    const offset = period === 'previous' ? 7 : 0
    const now = clock(),
      instant = new Date(now).toISOString()
    const totals = db
      .prepare(
        `SELECT coalesce(sum(b.tickets),0) confirmedTickets,coalesce(sum(coalesce(p.amountCents,b.totalCents)),0)/100.0 bookedValue,
    coalesce(sum(CASE WHEN a.bookingId IS NULL THEN 0 ELSE tickets END),0) admittedTickets FROM bookings b
    LEFT JOIN payments p ON p.bookingId=b.id LEFT JOIN admissions a ON a.bookingId=b.id WHERE b.status='confirmed'`,
      )
      .get()!
    const upcoming = db
      .prepare('SELECT count(*) n FROM events WHERE archived=0 AND startsAt>?')
      .get(instant)!.n
    const performance = db
      .prepare(
        `SELECT e.id,e.name,e.seatsAvailable AS available,coalesce(sum(b.tickets),0) AS sold,
    coalesce(sum(coalesce(p.amountCents,b.totalCents)),0)/100.0 AS value FROM events e LEFT JOIN bookings b ON b.eventId=e.id AND b.status='confirmed'
    LEFT JOIN payments p ON p.bookingId=b.id WHERE e.archived=0 AND e.startsAt>? GROUP BY e.id ORDER BY e.startsAt,e.code`,
      )
      .all(instant)
    const day = (n: number) => new Date(now + 19800000 - n * 86400000).toISOString().slice(0, 10)
    const series = db
      .prepare(
        `SELECT date(b.bookedAt,'+330 minutes') AS day,sum(coalesce(p.amountCents,b.totalCents))/100.0 AS value
   FROM bookings b LEFT JOIN payments p ON p.bookingId=b.id WHERE b.status='confirmed' AND b.bookedAt>=? AND b.bookedAt<? GROUP BY day`,
      )
      .all(
        new Date(day(6 + offset) + 'T00:00:00+05:30').toISOString(),
        new Date(day(offset - 1) + 'T00:00:00+05:30').toISOString(),
      )
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = day(6 + offset - i)
      return { day: d, value: Number(series.find((row) => row.day === d)?.value ?? 0) }
    })
    res.json({ ...totals, upcoming, performance, days } as Overview)
  })
  return r
}
