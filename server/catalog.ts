import type { DatabaseSync } from 'node:sqlite'
import type { Show } from '../shared/contracts.ts'
import { z } from 'zod'
import { HttpError } from './errors.ts'

export const money = z
  .number()
  .min(0)
  .max(1_000_000)
  .refine((v) => Number(v.toFixed(2)) === v, 'Use up to two decimal places.')
export const count = z.number().int().min(1).max(1_000_000)
const boundedText = (max: number) => z.string().trim().min(1).max(max)
export const eventFields = z.object({
  description: z.string().trim().max(1200).optional(),
  code: boundedText(32)
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]*$/),
  name: boundedText(100),
  venue: boundedText(120),
  category: boundedText(40),
  startsAt: z.iso.datetime({ offset: true }),
  ticketPrice: money,
  seatsAvailable: z.number().int().min(0).max(1_000_000),
})

export type EventRow = {
  id: string
  code: string
  name: string
  venue: string
  category: string
  startsAt: string
  priceCents: number
  seatsAvailable: number
  version: number
  orgId?: string | null
  archived: number
}
export function eventView({ priceCents, archived: _archived, ...event }: EventRow): Show {
  return { ...event, ticketPrice: priceCents / 100 }
}
export function findEvent(db: DatabaseSync, id: string) {
  const event = db.prepare('SELECT * FROM events WHERE id=? AND archived=0').get(id) as
    EventRow | undefined
  if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'This event is no longer available.')
  return event
}
