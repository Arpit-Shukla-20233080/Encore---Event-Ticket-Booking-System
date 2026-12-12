import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './transaction.ts'
import { z } from 'zod'
import { HttpError } from './errors.ts'
import type { User } from '../shared/contracts.ts'
import { requireWorkspace, authorizeEvent } from './scope.ts'

const day = 86400000
export const localDay = (n: number) => new Date(n + 19800000).toISOString().slice(0, 10)
const range = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  eventId: z.string().optional(),
})
export function report(db: DatabaseSync, user: User, query: unknown, now: number) {
  requireWorkspace(user)
  return transaction(db, () => readReport(db, user, query, now), 'read')
}
function readReport(db: DatabaseSync, user: User, query: unknown, now: number) {
  const f = range.parse(query),
    to = f.to || localDay(now),
    from = f.from || localDay(Date.parse(to + 'T12:00Z') - 6 * day)
  const start = Date.parse(from + 'T00:00:00+05:30'),
    end = Date.parse(to + 'T00:00:00+05:30') + day,
    length = end - start
  if (length <= 0 || length > 732 * day)
    throw new HttpError(400, 'DATE_RANGE', 'Choose a range of one to 732 days.')
  if (f.eventId) authorizeEvent(db, user, f.eventId)
  const org = user.role === 'admin' ? null : user.orgId!
  const scope = '(? IS NULL OR e.orgId=?) AND (? IS NULL OR e.id=?)'
  const args = [org, org, f.eventId || null, f.eventId || null]
  function period(a: number, b: number) {
    const bounds = [new Date(a).toISOString(), new Date(b).toISOString()]
    const fields = `e.id AS eventId,e.name AS event,b.id AS bookingId,p.reference,b.tickets,b.totalCents AS gross,coalesce(q.discountCents,0) AS discounts,coalesce(p.amountCents,0) AS collected,q.coupon,b.bookedAt,e.startsAt`
    const joins =
      ' FROM bookings b JOIN events e ON e.id=b.eventId LEFT JOIN payments p ON p.bookingId=b.id LEFT JOIN quotes q ON q.id=p.quoteId '
    const rows = db
      .prepare(
        `SELECT ${fields},b.bookedAt AS occurredAt,'sale' AS kind ${joins}WHERE ${scope} AND b.bookedAt>=? AND b.bookedAt<? UNION ALL SELECT ${fields},c.cancelledAt,'refund' ${joins} JOIN cancellations c ON c.bookingId=b.id WHERE ${scope} AND c.cancelledAt>=? AND c.cancelledAt<? ORDER BY occurredAt DESC,bookingId`,
      )
      .all(...args, ...bounds, ...args, ...bounds) as unknown as LedgerRow[]
    const cohorts = db
      .prepare(
        `SELECT e.id,e.name,e.seatsAvailable+coalesce(sum(b.tickets),0) capacity,coalesce(sum(b.tickets),0) sold,coalesce(sum(CASE WHEN ad.bookingId IS NOT NULL THEN b.tickets ELSE 0 END),0) admitted FROM events e LEFT JOIN bookings b ON b.eventId=e.id AND b.status='confirmed' LEFT JOIN admissions ad ON ad.bookingId=b.id WHERE ${scope} AND e.startsAt>=? AND e.startsAt<? GROUP BY e.id ORDER BY e.startsAt`,
      )
      .all(...args, ...bounds) as unknown as {
      id: string
      name: string
      capacity: number
      sold: number
      admitted: number
    }[]
    const totals = {
      gross: 0,
      discounts: 0,
      collected: 0,
      refunds: 0,
      net: 0,
      tickets: 0,
      orders: 0,
      redemptions: 0,
      averagePaid: 0,
      leadDays: 0,
      sellThrough: 0,
      checkIn: 0,
      capacity: 0,
      sold: 0,
      admitted: 0,
    }
    let lead = 0,
      sales = 0
    for (const r of rows) {
      if (r.kind === 'refund') {
        totals.refunds += r.collected
        continue
      }
      totals.gross += r.gross
      totals.discounts += r.discounts
      totals.collected += r.collected
      totals.orders += Number(r.collected > 0)
      totals.tickets += r.tickets
      totals.redemptions += Number(!!r.coupon)
      lead += (Date.parse(r.startsAt) - Date.parse(r.bookedAt)) / day
      sales++
    }
    for (const e of cohorts) {
      totals.capacity += e.capacity
      totals.sold += e.sold
      totals.admitted += e.admitted
    }
    totals.net = totals.collected - totals.refunds
    totals.averagePaid = totals.orders ? Math.round(totals.collected / totals.orders) : 0
    totals.leadDays = sales ? lead / sales : 0
    totals.sellThrough = totals.capacity ? (100 * totals.sold) / totals.capacity : 0
    totals.checkIn = totals.sold ? (100 * totals.admitted) / totals.sold : 0
    return { totals, rows, cohorts }
  }
  const current = period(start, end),
    previous = period(start - length, start)
  const undatedRefunds = db
    .prepare(
      `SELECT e.name AS event,p.reference,p.amountCents AS paise FROM payments p JOIN bookings b ON b.id=p.bookingId JOIN events e ON e.id=b.eventId LEFT JOIN cancellations c ON c.bookingId=b.id WHERE p.status='refunded' AND c.bookingId IS NULL AND ${scope} ORDER BY b.bookedAt DESC`,
    )
    .all(...args) as unknown as { event: string; reference: string; paise: number }[]
  return {
    undatedRefunds,
    from,
    to,
    previousFrom: localDay(start - length),
    previousTo: localDay(start - 1),
    current: current.totals,
    previous: previous.totals,
    rows: current.rows,
    previousRows: previous.rows,
    cohorts: current.cohorts,
    previousCohorts: previous.cohorts,
  }
}
export type LedgerRow = {
  eventId: string
  event: string
  bookingId: string
  reference: string | null
  tickets: number
  gross: number
  discounts: number
  collected: number
  coupon: string | null
  bookedAt: string
  startsAt: string
  occurredAt: string
  kind: 'sale' | 'refund'
}
