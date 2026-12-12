import { randomUUID } from 'node:crypto'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { Router } from 'express'
import { z } from 'zod'
import { adminOnly } from './auth.ts'
import { HttpError } from './errors.ts'
import { transaction } from './store.ts'

const money = z.number().min(0).max(1_000_000).refine(v => Number(v.toFixed(2)) === v,'Use up to two decimal places.')
export const count = z.number().int().min(1).max(1_000_000)
const boundedText = (max: number) => z.string().trim().min(1).max(max)
const eventFields = z.object({
  code: boundedText(32).toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]*$/),
  name: boundedText(100), venue: boundedText(120), category: boundedText(40),
  startsAt: z.iso.datetime({offset:true}), ticketPrice: money, seatsAvailable: count.min(0)
})
const changes = eventFields.partial().extend({version: z.number().int().positive().optional()})
  .refine(v => Object.keys(v).some(k=>k !== 'version'),'Supply an event field to update.')
const boundary = z.union([z.iso.date(), z.iso.datetime({offset:true})])
const priceFilter = z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number).pipe(money)
const filters = z.object({
  q:z.string().trim().max(120).optional(), name:z.string().trim().max(100).optional(),
  venue:z.string().trim().max(120).optional(), category:z.string().trim().max(40).optional(),
  minPrice:priceFilter.optional(), maxPrice:priceFilter.optional(), dateFrom:boundary.optional(), dateTo:boundary.optional()
})
export type EventRow = {
  id:string, code:string, name:string, venue:string, category:string, startsAt:string,
  priceCents:number, seatsAvailable:number, version:number, archived:number
}
export function eventView({priceCents,archived:_archived,...event}: EventRow) {
  return {...event,ticketPrice:priceCents/100}
}
export function findEvent(db: DatabaseSync,id: string) {
  const event = db.prepare('SELECT * FROM events WHERE id=? AND archived=0').get(id) as EventRow|undefined
  if (!event) throw new HttpError(404,'EVENT_NOT_FOUND','This event is no longer available.')
  return event
}
function uniqueCode(db: DatabaseSync,code:string,id:string) {
  if (db.prepare('SELECT id FROM events WHERE code=? AND id<>?').get(code,id))
    throw new HttpError(409,'EVENT_CODE_TAKEN','An event already uses this code.')
}
function search(db: DatabaseSync,clock:()=>number,input:unknown) {
  const f = filters.parse(input)
  const conditions = ['archived=0','startsAt>?']
  const args: SQLInputValue[] = [new Date(clock()).toISOString()]
  function where(sql:string,...values:SQLInputValue[]) {conditions.push(sql); args.push(...values)}
  if (f.q) where('(instr(lower(name),lower(?)) OR instr(lower(venue),lower(?)))',f.q,f.q)
  if (f.name) where('instr(lower(name),lower(?))>0',f.name)
  if (f.venue) where('instr(lower(venue),lower(?))>0',f.venue)
  if (f.category) where('category=? COLLATE NOCASE',f.category)
  const start = f.dateFrom && new Date(f.dateFrom).toISOString()
  const end = f.dateTo && new Date(f.dateTo.length === 10 ? f.dateTo+'T23:59:59.999Z' : f.dateTo).toISOString()
  if ((start && end && start>end) || (f.minPrice??0)>(f.maxPrice??Infinity))
    throw new HttpError(400,'INVALID_RANGE','The lower bound must precede the upper bound.')
  if (start) where('startsAt>=?',start)
  if (end) where('startsAt<=?',end)
  if (f.minPrice !== undefined) where('priceCents>=?',Math.round(f.minPrice*100))
  if (f.maxPrice !== undefined) where('priceCents<=?',Math.round(f.maxPrice*100))
  return (db.prepare('SELECT * FROM events WHERE '+conditions.join(' AND ')+' ORDER BY startsAt,code')
    .all(...args) as EventRow[]).map(eventView)
}
export function eventRouter(db:DatabaseSync,clock:()=>number) {
  const router = Router()
  router.get(['/','/search'],(req,res)=>res.json(search(db,clock,req.query)))
  router.post('/',adminOnly,(req,res)=>{
    const e = eventFields.parse(req.body)
    const id = randomUUID()
    const created = transaction(db,()=>{
      uniqueCode(db,e.code,id)
      db.prepare(`INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable)
        VALUES(?,?,?,?,?,?,?,?)`).run(id,e.code,e.name,e.venue,e.category,new Date(e.startsAt).toISOString(),Math.round(e.ticketPrice*100),e.seatsAvailable)
      return findEvent(db,id)
    })
    res.status(201).json(eventView(created))
  })
  router.put('/:id',adminOnly,(req,res)=>{
    const patch = changes.parse(req.body)
    const updated = transaction(db,()=>{
      const current = findEvent(db,req.params.id)
      if (patch.version !== undefined && patch.version !== current.version)
        throw new HttpError(409,'STALE_EVENT','Inventory changed. Reload the event before editing.')
      const e = {...eventView(current),...patch}
      uniqueCode(db,e.code,current.id)
      db.prepare(`UPDATE events SET code=?,name=?,venue=?,category=?,startsAt=?,priceCents=?,
        seatsAvailable=?,version=version+1 WHERE id=?`).run(e.code,e.name,e.venue,e.category,
          new Date(e.startsAt).toISOString(),Math.round(e.ticketPrice*100),e.seatsAvailable,current.id)
      return findEvent(db,current.id)
    })
    res.json(eventView(updated))
  })
  router.post('/:id/add-seats',adminOnly,(req,res)=>{
    const {seats} = z.object({seats:count}).parse(req.body)
    const updated = transaction(db,()=>{
      const event = findEvent(db,req.params.id)
      if (event.seatsAvailable + seats > 1_000_000) throw new HttpError(400,'SEAT_LIMIT','Maximum available inventory is one million.')
      db.prepare('UPDATE events SET seatsAvailable=seatsAvailable+?,version=version+1 WHERE id=?').run(seats,event.id)
      return findEvent(db,event.id)
    })
    res.json(eventView(updated))
  })
  router.delete('/:id',adminOnly,(req,res)=>{
    transaction(db,()=>{
      const event = findEvent(db,req.params.id)
      const active = db.prepare("SELECT 1 FROM bookings WHERE eventId=? AND status='confirmed' LIMIT 1").get(event.id)
      if (active && Date.parse(event.startsAt)>clock())
        throw new HttpError(409,'ACTIVE_BOOKINGS','This event has confirmed tickets and cannot be deleted.')
      db.prepare('UPDATE events SET archived=1,version=version+1 WHERE id=?').run(event.id)
    })
    res.sendStatus(204)
  })
  return router
}
