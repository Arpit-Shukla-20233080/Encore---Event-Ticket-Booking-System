import type { DatabaseSync } from 'node:sqlite'
import type { RequestHandler } from 'express'
import { HttpError } from './errors.ts'
import type { User } from '../shared/contracts.ts'

export function identity(db: DatabaseSync, user: User): User {
  const member = db
    .prepare(
      'SELECT m.orgId,m.role AS workspaceRole,o.name AS orgName FROM memberships m JOIN organizations o ON o.id=m.orgId WHERE m.userId=?',
    )
    .get(user.id)
  return { ...user, ...member }
}
export function requireWorkspace(user: User, staff = false) {
  if (
    user.role === 'admin' ||
    user.workspaceRole === 'owner' ||
    (staff && user.workspaceRole === 'staff')
  )
    return
  throw new HttpError(403, 'WORKSPACE_REQUIRED', 'This operation requires organizer access.')
}
export const ownerOnly: RequestHandler = (_req, res, next) => {
  requireWorkspace(res.locals.user)
  next()
}
export function scopedEvents(db: DatabaseSync, user: User) {
  requireWorkspace(user, true)
  if (user.role === 'admin')
    return db.prepare('SELECT * FROM events WHERE archived=0 ORDER BY startsAt').all()
  return db
    .prepare(
      `SELECT e.* FROM events e WHERE archived=0 AND orgId=? AND (?='owner' OR EXISTS(SELECT 1 FROM assignments a WHERE a.eventId=e.id AND a.userId=?)) ORDER BY startsAt`,
    )
    .all(user.orgId!, user.workspaceRole!, user.id)
}
export function authorizeEvent(db: DatabaseSync, user: User, id: string, staff = false) {
  requireWorkspace(user, staff)
  if (user.role === 'admin') return
  const allowed = db
    .prepare(
      `SELECT 1 FROM events e WHERE id=? AND orgId=? AND (?='owner' OR EXISTS(SELECT 1 FROM assignments a WHERE a.eventId=e.id AND a.userId=?))`,
    )
    .get(id, user.orgId!, user.workspaceRole!, user.id)
  if (!allowed) throw new HttpError(404, 'NOT_FOUND', 'Event was not found in this workspace.')
}
export function audit(
  db: DatabaseSync,
  user: User,
  action: string,
  target: string,
  now: number,
  orgId = user.orgId,
) {
  db.prepare('INSERT INTO audit(orgId,actor,action,target,occurredAt) VALUES(?,?,?,?,?)').run(
    orgId ?? null,
    user.id,
    action,
    target,
    new Date(now).toISOString(),
  )
}

export const adminOnly: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'admin')
    throw new HttpError(403, 'ADMIN_REQUIRED', 'An administrator account is required.')
  next()
}
