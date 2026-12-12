import { Router } from 'express'
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import type { Feed, Preferences } from '../shared/contracts.ts'
import { eventView, findEvent, money, type EventRow } from './catalog.ts'

export function discoveryRouter(db: DatabaseSync, clock: () => number) {
  const r = Router()
  r.put('/me/preferences', (req, res) => {
    const p = z
      .object({
        categories: z.array(z.string().trim().min(1).max(40)).max(20),
        maxPrice: money.nullable(),
      })
      .parse(req.body)
    p.categories = [...new Set(p.categories)]
    db.prepare(
      'INSERT INTO preferences VALUES(?,?,?) ON CONFLICT(userId) DO UPDATE SET categories=excluded.categories,maxPrice=excluded.maxPrice',
    ).run(res.locals.user.id, JSON.stringify(p.categories), p.maxPrice)
    res.json(p)
  })
  r.put('/me/saved/:id', (req, res) => {
    findEvent(db, req.params.id)
    db.prepare('INSERT OR IGNORE INTO saved_events VALUES(?,?)').run(
      res.locals.user.id,
      req.params.id,
    )
    res.sendStatus(204)
  })
  r.delete('/me/saved/:id', (req, res) => {
    db.prepare('DELETE FROM saved_events WHERE userId=? AND eventId=?').run(
      res.locals.user.id,
      req.params.id,
    )
    res.sendStatus(204)
  })
  r.get('/discovery', (_req, res) => {
    const uid = res.locals.user.id,
      now = clock()
    const prefs = db.prepare('SELECT * FROM preferences WHERE userId=?').get(uid)
    const preferences: Preferences = {
      categories: prefs ? JSON.parse(String(prefs.categories)) : [],
      maxPrice: prefs?.maxPrice == null ? null : Number(prefs.maxPrice),
    }
    const saved = db
      .prepare(
        'SELECT s.eventId FROM saved_events s JOIN events e ON e.id=s.eventId WHERE userId=? AND archived=0 AND startsAt>?',
      )
      .all(uid, new Date(now).toISOString())
      .map((row) => String(row.eventId))
    const rows = db
      .prepare(
        `SELECT e.*,COALESCE(t.recent,0) AS recent FROM events e LEFT JOIN
   (SELECT eventId,SUM(tickets) AS recent FROM bookings WHERE status='confirmed' AND bookedAt>=? GROUP BY eventId) t ON t.eventId=e.id
   WHERE e.archived=0 AND e.startsAt>? AND e.seatsAvailable>0 ORDER BY recent DESC,e.startsAt,e.code`,
      )
      .all(new Date(now - 7 * 86400000).toISOString(), new Date(now).toISOString()) as (EventRow & {
      recent: number
    })[]
    const ranked = rows.map(({ recent, ...row }) => ({ event: eventView(row), tickets: recent }))
    const trending = ranked.filter((e) => e.tickets > 0).slice(0, 3)
    const recommended = ranked
      .filter(
        ({ event }) => preferences.maxPrice === null || event.ticketPrice <= preferences.maxPrice,
      )
      .map(({ event, tickets }) => ({
        event,
        matched: preferences.categories.some(
          (c) => c.toLowerCase() === event.category.toLowerCase(),
        ),
        tickets,
      }))
      .sort((a, b) => Number(b.matched) - Number(a.matched))
      .slice(0, 3)
      .map(({ event, matched, tickets }) => ({
        event,
        reason: matched
          ? event.category + ' matches your interests'
          : tickets
            ? 'Popular with local audiences'
            : 'Coming up in Bengaluru',
      }))
    res.json({ preferences, saved, recommended, trending } satisfies Feed)
  })
  return r
}
