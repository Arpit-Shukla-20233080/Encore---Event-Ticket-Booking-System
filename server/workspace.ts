import type { DatabaseSync } from 'node:sqlite'
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { audit, authorizeEvent, ownerOnly, requireWorkspace, scopedEvents } from './scope.ts'
import { eventView, type EventRow, count, money } from './catalog.ts'
import { eventRouter } from './events.ts'
import { transaction } from './transaction.ts'
import { report } from './reports.ts'
import { HttpError } from './errors.ts'
import { offers } from './commerce.ts'

const missing = () => new HttpError(404, 'NOT_FOUND', 'This item was not found in your workspace.')
export function workspaceRouter(db: DatabaseSync, clock: () => number) {
  const r = Router()
  r.use((_req, res, next) => {
    requireWorkspace(res.locals.user, true)
    next()
  })
  r.get('/events', (_req, res) =>
    res.json(scopedEvents(db, res.locals.user).map((e) => eventView(e as EventRow))),
  )
  r.get('/guests', (req, res) => {
    const u = res.locals.user,
      f = z
        .object({ eventId: z.string().default(''), q: z.string().max(254).default('') })
        .parse(req.query)
    if (f.eventId) authorizeEvent(db, u, f.eventId, true)
    res.json(
      db
        .prepare(
          `SELECT b.id,g.name,g.email,e.name eventName,e.id eventId,b.tickets,b.status,a.admittedAt FROM bookings b JOIN users g ON g.id=b.userId JOIN events e ON e.id=b.eventId LEFT JOIN admissions a ON a.bookingId=b.id WHERE (?='admin' OR e.orgId=? AND (?='owner' OR EXISTS(SELECT 1 FROM assignments x WHERE x.eventId=e.id AND x.userId=?))) AND (?='' OR e.id=?) AND instr(lower(g.name||' '||g.email||' '||b.id),lower(?))>0 ORDER BY b.bookedAt DESC,b.rowid DESC`,
        )
        .all(u.role, u.orgId ?? null, u.workspaceRole ?? null, u.id, f.eventId, f.eventId, f.q),
    )
  })
  r.post('/guests/:id/check-in', (req, res) => {
    const u = res.locals.user,
      at = new Date(clock()).toISOString()
    transaction(db, () => {
      const b = db
        .prepare(
          'SELECT e.orgId,b.eventId,b.status FROM bookings b JOIN events e ON e.id=b.eventId WHERE b.id=?',
        )
        .get(req.params.id)
      if (!b) throw missing()
      authorizeEvent(db, u, String(b.eventId), true)
      if (
        b.status !== 'confirmed' ||
        !db.prepare('INSERT OR IGNORE INTO admissions VALUES(?,?,?)').run(req.params.id, u.id, at)
          .changes
      )
        throw new HttpError(
          409,
          'ADMISSION_UNAVAILABLE',
          'This party is cancelled or already admitted.',
        )
      audit(db, u, 'guest.checkIn', req.params.id, clock(), b.orgId as string)
    })
    res.json({ admittedAt: at })
  })
  r.use(ownerOnly)
  r.get('/report', (req, res) => res.json(report(db, res.locals.user, req.query, clock())))
  r.get('/audit', (_req, res) => {
    const u = res.locals.user
    res.json(
      db
        .prepare(
          "SELECT action,target,occurredAt FROM audit WHERE (?='admin' OR orgId=?) ORDER BY id DESC LIMIT 150",
        )
        .all(u.role, u.orgId ?? null),
    )
  })
  r.get('/organization', (_req, res) => {
    const id = res.locals.user.orgId
    if (!id) throw missing()
    res.json({
      ...db.prepare('SELECT * FROM organizations WHERE id=?').get(id),
      team: db
        .prepare(
          'SELECT u.id,u.name,m.role FROM memberships m JOIN users u ON u.id=m.userId WHERE m.orgId=? ORDER BY u.name',
        )
        .all(id),
      assignments: db
        .prepare(
          'SELECT a.* FROM assignments a JOIN memberships m ON a.userId=m.userId WHERE m.orgId=?',
        )
        .all(id),
    })
  })
  r.put('/organization', (req, res) => {
    const p = z
        .object({
          name: z.string().trim().min(1).max(100),
          description: z.string().max(500),
          contact: z.string().max(160),
        })
        .parse(req.body),
      u = res.locals.user
    if (!u.orgId) throw missing()
    transaction(db, () => {
      db.prepare('UPDATE organizations SET name=?,description=?,contact=? WHERE id=?').run(
        p.name,
        p.description,
        p.contact,
        u.orgId,
      )
      audit(db, u, 'organization.edit', u.orgId, clock())
    })
    res.json(p)
  })
  r.post('/team', (req, res) => {
    const u = res.locals.user
    if (!u.orgId) throw missing()
    const p = z
      .object({ email: z.email().toLowerCase(), events: z.array(z.string()).max(300) })
      .parse(req.body)
    transaction(db, () => {
      const member = db
        .prepare(
          'SELECT u.id,u.role,m.orgId,m.role memberRole FROM users u LEFT JOIN memberships m ON m.userId=u.id WHERE u.email=?',
        )
        .get(p.email)
      if (
        !member ||
        member.role === 'admin' ||
        (member.orgId && member.orgId !== u.orgId) ||
        member.memberRole === 'owner'
      )
        throw new HttpError(
          409,
          'MEMBER_UNAVAILABLE',
          'Choose a registered attendee or a current staff member.',
        )
      for (const id of p.events) authorizeEvent(db, u, id)
      db.prepare("INSERT OR IGNORE INTO memberships VALUES(?,?,'staff')").run(member.id, u.orgId)
      db.prepare('DELETE FROM assignments WHERE userId=?').run(member.id)
      for (const id of new Set(p.events))
        db.prepare('INSERT INTO assignments VALUES(?,?)').run(member.id, id)
      audit(db, u, 'team.assign', String(member.id), clock())
    })
    res.sendStatus(204)
  })
  r.delete('/team/:id', (req, res) => {
    const u = res.locals.user
    transaction(db, () => {
      if (
        !db
          .prepare("DELETE FROM memberships WHERE userId=? AND orgId=? AND role='staff'")
          .run(req.params.id, u.orgId ?? null).changes
      )
        throw missing()
      audit(db, u, 'team.remove', req.params.id, clock())
    })
    res.sendStatus(204)
  })
  r.get('/venues', (_req, res) => {
    const u = res.locals.user
    res.json(
      db
        .prepare(
          "SELECT v.*,d.neighborhood,d.lat,d.lng,d.transit,d.stepFree,(SELECT count(*) FROM events e WHERE e.venue=v.name AND e.archived=0 AND e.startsAt>?) events FROM venues v LEFT JOIN venue_details d ON d.name=v.name WHERE ?='admin' OR d.orgId=? ORDER BY v.name",
        )
        .all(new Date(clock()).toISOString(), u.role, u.orgId ?? null),
    )
  })
  r.put('/venues', (req, res) => {
    const text = z.string().trim().max(500),
      p = z
        .object({
          name: text.min(1),
          address: text,
          arrival: text,
          accessibility: text,
          createOnly: z.boolean().optional(),
          lat: z.number().min(-90).max(90).nullable().optional(),
          lng: z.number().min(-180).max(180).nullable().optional(),
          stepFree: z.boolean().optional(),
          transit: text.optional(),
          neighborhood: text.optional(),
        })
        .parse(req.body),
      u = res.locals.user
    transaction(db, () => {
      const prior = db
        .prepare(
          'SELECT v.name,d.orgId FROM venues v LEFT JOIN venue_details d ON v.name=d.name WHERE v.name=?',
        )
        .get(p.name)
      if (prior && u.role !== 'admin' && prior.orgId !== u.orgId) throw missing()
      if (prior && p.createOnly) throw new HttpError(409, 'VENUE_EXISTS', 'Venue already exists.')
      db.prepare(
        'INSERT INTO venues VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET address=excluded.address,arrival=excluded.arrival,accessibility=excluded.accessibility',
      ).run(p.name, p.address, p.arrival, p.accessibility)
      db.prepare('INSERT OR IGNORE INTO venue_details(name,orgId) VALUES(?,?)').run(
        p.name,
        u.orgId ?? null,
      )
      db.prepare(
        'UPDATE venue_details SET neighborhood=coalesce(?,neighborhood),lat=coalesce(?,lat),lng=coalesce(?,lng),transit=coalesce(?,transit),stepFree=coalesce(?,stepFree) WHERE name=?',
      ).run(
        p.neighborhood ?? null,
        p.lat ?? null,
        p.lng ?? null,
        p.transit ?? null,
        p.stepFree == null ? null : Number(p.stepFree),
        p.name,
      )
      audit(db, u, 'venue.save', p.name, clock())
    })
    res.json(p)
  })
  const offerScope =
    " WHERE (?='admin' OR EXISTS(SELECT 1 FROM events e WHERE e.id=p.eventId AND e.orgId=?))"
  r.get('/promotions', (_req, res) =>
    res.json(
      offers(db, offerScope + ' ORDER BY code', res.locals.user.role, res.locals.user.orgId ?? ''),
    ),
  )
  r.post('/promotions', (req, res) => {
    const u = res.locals.user,
      p = z
        .object({
          code: z
            .string()
            .trim()
            .toUpperCase()
            .regex(/^[A-Z0-9_-]{2,24}$/),
          percent: z.number().int().min(1).max(100),
          minSpend: money.default(0),
          limit: count,
          eventId: z.string().nullable().optional(),
        })
        .parse(req.body)
    if (p.eventId) authorizeEvent(db, u, p.eventId)
    else if (u.role !== 'admin')
      throw new HttpError(400, 'EVENT_REQUIRED', 'Select an event in your organization.')
    transaction(db, () => {
      if (
        !db
          .prepare('INSERT OR IGNORE INTO promotions VALUES(?,?,?,?,?,1)')
          .run(p.code, p.percent, Math.round(p.minSpend * 100), p.limit, p.eventId ?? null).changes
      )
        throw new HttpError(409, 'DUPLICATE', 'Code already exists.')
      audit(db, u, 'promotion.create', p.code, clock())
    })
    res.status(201).json(p)
  })
  r.patch('/promotions/:code', (req, res) => {
    const u = res.locals.user,
      p = z.object({ active: z.boolean() }).parse(req.body)
    transaction(db, () => {
      if (!offers(db, offerScope + ' AND p.code=?', u.role, u.orgId ?? '', req.params.code).length)
        throw missing()
      db.prepare('UPDATE promotions SET active=? WHERE code=?').run(
        Number(p.active),
        req.params.code,
      )
      audit(db, u, 'promotion.change', req.params.code, clock())
    })
    res.json(p)
  })
  r.get('/drafts', (_req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM drafts WHERE ?='admin' OR orgId=? ORDER BY rowid DESC")
        .all(res.locals.user.role, res.locals.user.orgId ?? null),
    ),
  )
  r.post('/events/:id/duplicate', (req, res) => {
    const u = res.locals.user,
      id = randomUUID()
    transaction(db, () => {
      authorizeEvent(db, u, req.params.id)
      if (
        !db
          .prepare(
            'INSERT INTO drafts SELECT ?,id,orgId,name,venue,category,priceCents,description,policy FROM events WHERE id=? AND archived=0',
          )
          .run(id, req.params.id).changes
      )
        throw missing()
      audit(db, u, 'draft.create', id, clock())
    })
    res.status(201).json({ id })
  })
  r.post('/drafts/:id/publish', (req, res) => {
    const u = res.locals.user,
      p = z.object({ startsAt: z.iso.datetime({ offset: true }), capacity: count }).parse(req.body)
    if (Date.parse(p.startsAt) <= clock())
      throw new HttpError(400, 'NEW_DATE', 'Choose a future start time.')
    transaction(db, () => {
      const d = db
        .prepare(
          "SELECT d.*,e.startsAt originalStart FROM drafts d JOIN events e ON e.id=d.sourceId WHERE d.id=? AND (?='admin' OR d.orgId=?)",
        )
        .get(req.params.id, u.role, u.orgId ?? null)
      if (!d) throw missing()
      if (Date.parse(String(d.originalStart)) === Date.parse(p.startsAt))
        throw new HttpError(400, 'NEW_DATE', 'Choose a new start time.')
      db.prepare(
        'INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable,orgId,description,policy) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      ).run(
        d.id,
        'LIVE-' + randomUUID().slice(0, 12).toUpperCase(),
        d.name,
        d.venue,
        d.category,
        new Date(p.startsAt).toISOString(),
        d.priceCents,
        p.capacity,
        d.orgId,
        d.description,
        d.policy,
      )
      db.prepare('DELETE FROM drafts WHERE id=?').run(d.id)
      audit(db, u, 'draft.publish', String(d.id), clock())
    })
    res.status(201).json({ id: req.params.id })
  })
  r.use('/events', eventRouter(db, clock, true))
  return r
}
