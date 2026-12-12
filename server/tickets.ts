import { Router } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { findEvent, eventView } from './catalog.ts'
import { HttpError } from './errors.ts'
import { transaction } from './transaction.ts'
const icsText = (s: string) =>
  s
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
const utc = (s: string) =>
  new Date(s)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
function fold(line: string) {
  let result = '',
    len = 0
  const encoder = new TextEncoder()
  for (const ch of line) {
    const size = encoder.encode(ch).length
    if (len + size > 75) {
      result += '\r\n '
      len = 1
    }
    result += ch
    len += size
  }
  return result
}
export function ticketRouter(db: DatabaseSync, clock: () => number) {
  const r = Router()
  r.get('/events/:id/guide', (req, res) => {
    const e = findEvent(db, req.params.id)
    const organization = e.orgId
      ? db.prepare('SELECT name,description,contact FROM organizations WHERE id=?').get(e.orgId)
      : null
    const venue =
      db
        .prepare(
          'SELECT v.*,d.lat,d.lng,d.neighborhood,d.transit,d.stepFree FROM venues v LEFT JOIN venue_details d ON v.name=d.name WHERE v.name=?',
        )
        .get(e.venue) ?? null
    const waiting = !!db
      .prepare('SELECT 1 FROM waitlist WHERE userId=? AND eventId=?')
      .get(res.locals.user.id, e.id)
    res.json({ event: eventView(e), organization, venue, waiting })
  })
  r.post('/events/:id/waitlist', (req, res) => {
    transaction(db, () => {
      const e = findEvent(db, req.params.id)
      if (e.seatsAvailable || Date.parse(e.startsAt) <= clock())
        throw new HttpError(409, 'WAITLIST_CLOSED', 'Waitlists open for sold-out upcoming events.')
      db.prepare('INSERT OR IGNORE INTO waitlist VALUES(?,?)').run(res.locals.user.id, e.id)
    })
    res.status(201).json({ joined: true })
  })
  r.get('/me/notifications', (_req, res) =>
    res.json(
      db
        .prepare(
          'SELECT n.id,e.id eventId,e.name,e.seatsAvailable available,e.startsAt,n.createdAt,e.archived FROM notifications n JOIN events e ON e.id=n.eventId WHERE n.userId=? ORDER BY n.id DESC',
        )
        .all(res.locals.user.id),
    ),
  )
  r.get('/bookings/:id/calendar', (req, res) => {
    const b = db
      .prepare(
        "SELECT e.id,e.name,e.venue,e.startsAt,b.bookedAt FROM bookings b JOIN events e ON e.id=b.eventId WHERE b.id=? AND b.userId=? AND b.status='confirmed'",
      )
      .get(req.params.id, res.locals.user.id)
    if (!b) throw new HttpError(404, 'NOT_FOUND', 'A confirmed booking is required.')
    res
      .attachment('encore-event.ics')
      .type('text/calendar')
      .send(
        [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//Encore//Tickets//EN',
          'BEGIN:VEVENT',
          'UID:' + icsText(String(b.id)) + '@encore.local',
          'DTSTAMP:' + utc(String(b.bookedAt)),
          'DTSTART:' + utc(String(b.startsAt)),
          'SUMMARY:' + icsText(String(b.name)),
          'LOCATION:' + icsText(String(b.venue)),
          'END:VEVENT',
          'END:VCALENDAR',
        ]
          .map(fold)
          .join('\r\n') + '\r\n',
      )
  })
  return r
}
