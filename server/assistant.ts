import type { DatabaseSync } from 'node:sqlite'
import { Router } from 'express'
import { z } from 'zod'
import type { User } from '../shared/contracts.ts'
import type { SearchLocation } from '../shared/assistant.ts'

import { report, localDay } from './reports.ts'
import { interpret, modelName, type SearchPlan } from './ollama.ts'

type Evidence = { text: string; href: string; title?: string }
const nearbyPhrase =
  /\b(?:near\s+me|nearby|around\s+me|clos(?:e|est)\s+to\s+me|near\s+my\s+location)\b/i
const showTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const money = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const priceWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
}
const numberWord =
  '(?:' + [...Object.keys(priceWords), 'hundred', 'thousand', 'lakh'].join('|') + ')'
const rupeeAmount = new RegExp(
  '\\b' + numberWord + '(?:(?:[ -]+and)?[ -]+' + numberWord + ')*(?=\\s+rupees?\\b)',
  'gi',
)
function numericRupees(text: string) {
  return text.replace(rupeeAmount, (amount) => {
    let total = 0,
      part = 0
    for (const word of amount.toLowerCase().split(/[ -]+/)) {
      if (word === 'hundred') part = (part || 1) * 100
      else if (word === 'thousand' || word === 'lakh') {
        total += (part || 1) * (word === 'thousand' ? 1000 : 100000)
        part = 0
      } else part += priceWords[word] ?? 0
    }
    return String(total + part)
  })
}
const categories: Record<string, string> = {
  comedy: 'Comedy',
  concert: 'Concert',
  concerts: 'Concert',
  jazz: 'Music',
  music: 'Music',
  theatre: 'Theatre',
  theater: 'Theatre',
  workshop: 'Workshop',
  sports: 'Sports',
  family: 'Family',
  kids: 'Family',
  kid: 'Family',
  children: 'Family',
  gigs: 'Music',
  gig: 'Music',
  band: 'Music',
  bands: 'Music',
  'stand-up': 'Comedy',
  standup: 'Comedy',
}
function intent(q: string) {
  if (/\b(sales|revenue|collections|analytics|refunds this week)\b/i.test(q)) return 'report'
  if (/\b(paid|pay|receipt|bookings?|my tickets|wallet|coupon savings)\b/i.test(q)) return 'wallet'
  if (/\b(entrance|transit|venue|address|reach|directions)\b/i.test(q)) return 'venue'
  if (
    nearbyPhrase.test(q) ||
    /\b(kids?|children|gigs?|bands?|today|tomorrow|tonight|stand.up)\b/i.test(q) ||
    /event|weekend|under|accessible|show|concert|music|comedy|workshop|theatre|sports|family|find/i.test(
      q,
    )
  )
    return 'catalog'
  return 'clarify'
}
// Straight-line distance on a sphere, in km. Venue coordinates are stored in degrees.
function distanceKm(origin: SearchLocation, latitude: number, longitude: number) {
  const radians = Math.PI / 180
  const a =
    Math.sin(((latitude - origin.latitude) * radians) / 2) ** 2 +
    Math.cos(origin.latitude * radians) *
      Math.cos(latitude * radians) *
      Math.sin(((longitude - origin.longitude) * radians) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)))
}

function lookup(
  db: DatabaseSync,
  user: User,
  tool: string,
  q: string,
  now: number,
  location?: SearchLocation,
  neighborhood?: string,
  plan?: SearchPlan,
) {
  let summary = '',
    facts: Evidence[] = []
  if (tool === 'wallet') {
    const rows = db
      .prepare(
        `SELECT e.name,b.id,p.reference,p.amountCents,p.status,q.discountCents FROM bookings b JOIN events e ON e.id=b.eventId JOIN payments p ON p.bookingId=b.id JOIN quotes q ON q.id=p.quoteId WHERE b.userId=? ORDER BY b.bookedAt DESC,b.rowid DESC LIMIT 3`,
      )
      .all(user.id)
    facts = rows.map((r) => ({
      text:
        r.name +
        ' · ' +
        money(Number(r.amountCents)) +
        (r.status === 'refunded' ? ' refunded' : ' paid') +
        ' after ' +
        money(Number(r.discountCents)) +
        ' savings · ' +
        r.reference,
      href: '#bookings/' + r.id,
    }))
    summary = facts.length
      ? 'Your latest payment receipts.'
      : 'Your wallet has no payment receipts.'
    if (plan && rows.length) {
      const r = rows[0]
      const total = money(Number(r.amountCents))
      summary =
        r.status === 'refunded'
          ? 'Your latest receipt shows a refund of ' + total + ' for ' + r.name + '.'
          : 'You paid ' +
            total +
            ' for ' +
            r.name +
            ' after saving ' +
            money(Number(r.discountCents)) +
            '.'
    }
  } else if (tool === 'report') {
    const r = report(db, user, {}, now),
      a = r.current,
      b = r.previous
    summary =
      'Net collections ' +
      money(a.net) +
      ' versus ' +
      money(b.net) +
      ' in the preceding seven days.'
    facts = [
      {
        text:
          'Collected ' +
          money(a.collected) +
          ' versus ' +
          money(b.collected) +
          '. Refunds ' +
          money(a.refunds) +
          ' versus ' +
          money(b.refunds) +
          '.',
        href: '#organizer/reports',
      },
    ]
    if (r.undatedRefunds.length)
      facts.push({
        text:
          r.undatedRefunds.length +
          ' legacy refunds have no posting date and cannot be assigned to these periods.',
        href: '#organizer/reports',
      })
    const deltas = new Map<string, number>()
    for (const [rows, sign] of [
      [r.rows, 1],
      [r.previousRows, -1],
    ] as const)
      for (const x of rows)
        deltas.set(
          x.event,
          (deltas.get(x.event) || 0) + sign * (x.kind === 'sale' ? 1 : -1) * x.collected,
        )
    const driver = [...deltas].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]
    if (driver)
      facts.push({
        text: driver[0] + ' contributed a change of ' + money(driver[1]) + '.',
        href: '#organizer/reports',
      })
  } else if (tool === 'venue') {
    const rows = db
      .prepare('SELECT v.*,d.transit FROM venues v LEFT JOIN venue_details d ON d.name=v.name')
      .all()
    const v = rows.find((v) => q.toLowerCase().includes(String(v.name).split(',')[0].toLowerCase()))
    if (v)
      facts = [
        {
          text: [v.name, v.address, v.transit, v.arrival, v.accessibility]
            .filter(Boolean)
            .join(' · '),
          href: '#venue/' + encodeURIComponent(String(v.name)),
        },
      ]
    summary = v
      ? 'Venue guide.'
      : 'Which venue do you mean? Include its name to look up the entrance and transit.'
    if (plan && v)
      summary = v.transit
        ? 'For ' + v.name + ', the nearby transit stop is ' + v.transit + '.'
        : String(v.name) + ' is at ' + v.address + '.'
  } else if (tool === 'catalog') {
    q = numericRupees(q)
    const nearby = nearbyPhrase.test(q)
    const literalCategory = q
      .toLowerCase()
      .match(/[a-z-]+/g)
      ?.find((word) => Object.hasOwn(categories, word))
    const cat = literalCategory ?? (plan?.category === 'any' ? undefined : plan?.category)
    const category = cat ? categories[cat] : null
    const wheel = /wheelchair|accessible|step.free/i.test(q) || plan?.stepFree
    const max = q.match(
      /(under|below|less than|up to|at most)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    )
    const statedPrice =
      q.match(/(?:₹|\brs\.?\s*|\binr\s*)([\d,]+(?:\.\d{1,2})?)/i)?.[1] ??
      q.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rs\b|inr\b)/i)?.[1]
    const budget = max
      ? Math.round(Number(max[2].replaceAll(',', '')) * 100) -
        (/up to|at most/i.test(max[1]) ? 0 : 1)
      : statedPrice
        ? Math.round(Number(statedPrice.replaceAll(',', '')) * 100)
        : plan && plan.maxRupees >= 0
          ? Math.round(plan.maxRupees * 100)
          : null
    const date = localDay(now),
      mid = Date.parse(date + 'T00:00:00+05:30'),
      weekday = new Date(date + 'T12:00Z').getUTCDay()
    const day = 86400000
    const period = /next weekend/i.test(q)
      ? 'next_weekend'
      : /weekend/i.test(q)
        ? 'weekend'
        : /\b(today|tonight)\b/i.test(q)
          ? 'today'
          : /\btomorrow\b/i.test(q)
            ? 'tomorrow'
            : /\bthis week\b/i.test(q)
              ? 'week'
              : plan?.period
    const weekend = period === 'weekend' || period === 'next_weekend'
    const sat =
      mid + ((weekday === 0 ? -1 : 6 - weekday) + (period === 'next_weekend' ? 7 : 0)) * day
    const start = weekend ? sat : period === 'tomorrow' ? mid + day : now
    const end = weekend
      ? sat + 2 * day
      : period === 'today'
        ? mid + day
        : period === 'tomorrow'
          ? mid + 2 * day
          : period === 'week'
            ? mid + (7 - ((weekday + 6) % 7)) * day
            : null
    const daily = period === 'today' || period === 'tomorrow'
    const shows = db
      .prepare(
        `SELECT e.*,v.stepFree,v.neighborhood,v.lat,v.lng FROM events e LEFT JOIN venue_details v ON v.name=e.venue WHERE archived=0 AND seatsAvailable>0 AND startsAt>? AND (? IS NULL OR category=? COLLATE NOCASE OR (?='music' AND category='Concert' COLLATE NOCASE)) AND (? IS NULL OR priceCents<=?) AND (?=0 OR stepFree=1) AND startsAt>=? AND (?=0 OR startsAt<?) ORDER BY startsAt,code`,
      )
      .all(
        new Date(now).toISOString(),
        category,
        category,
        category?.toLowerCase() ?? null,
        budget,
        budget,
        Number(Boolean(wheel)),
        new Date(start).toISOString(),
        Number(end !== null && !daily),
        end === null ? null : new Date(end).toISOString(),
      )
    const venues = db.prepare('SELECT name,neighborhood FROM venue_details').all()
    const area = venues.find(
      (v) => v.neighborhood && q.toLowerCase().includes(String(v.neighborhood).toLowerCase()),
    )?.neighborhood
    const exact = shows.filter(
      (e) =>
        (!area || area === e.neighborhood) &&
        q.toLowerCase().includes(String(e.name).toLowerCase()),
    )
    const literalTerms = q
      .replace(nearbyPhrase, ' ')
      .replace(
        /\b(?:today|tonight|tomorrow|week|next|cheapest|lowest|cheap|budget|live|hear|catch(?:ing)?|love|feel|like|could|would|should|take|bring|my|only|got|have|spend|but|if|and|ticket|want|looking|get|happen|happens|on|showing|suggest|recommend|recommendations|tell|do|does|that|go|going|right|now)\b/gi,
        ' ',
      )
      .replace(/(?:['’](?:d|s|ve|re))\b/gi, ' ')
      .replace(
        /\b(which|what|are|there|any|events?|shows?|find|me|happening|upcoming|this|weekend|under|below|less|than|at|most|up|to|wheelchair|accessible|step|free|in|bengaluru|the|some|please|for|can|you|a|an|with|i|see|list|is|tickets?|available|cost|price|rupees|rs|inr)\b/gi,
        ' ',
      )
      .replace(/[₹\d.,?!-]/g, ' ')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(
        (w) =>
          w &&
          !Object.keys(categories).includes(w) &&
          !String(area ?? '')
            .toLowerCase()
            .includes(w),
      )
    const terms = plan
      ? plan.keywords
          .flatMap((k) => k.toLowerCase().trim().split(/\s+/))
          .filter(
            (w) =>
              w &&
              !/^(?:wheelchair|accessible|accessibility|step-free|events?|shows?|tickets?|gigs?|nearby|bengaluru|weekend|today|tomorrow)$/.test(
                w,
              ) &&
              (w === 'jazz' || !(w in categories)),
          )
      : literalTerms
    const matched = exact.length
      ? exact
      : shows.filter(
          (e) =>
            (!area || e.neighborhood === area) &&
            terms.every((w) =>
              [e.name, e.venue, e.category, e.neighborhood, e.description]
                .join(' ')
                .toLowerCase()
                .includes(w),
            ),
        )
    const inPeriod = daily ? matched.filter((e) => Date.parse(String(e.startsAt)) < end!) : matched
    const neighborhoods = [
      ...new Set(
        inPeriod
          .map((e) => e.neighborhood)
          .filter((s): s is string => typeof s === 'string' && !!s),
      ),
    ].sort()
    const ranked = inPeriod
      .filter(
        (e) =>
          !nearby ||
          !neighborhood ||
          String(e.neighborhood).toLowerCase() === neighborhood.toLowerCase(),
      )
      .map((e) => ({
        event: e,
        km:
          nearby && location && typeof e.lat === 'number' && typeof e.lng === 'number'
            ? distanceKm(location, e.lat, e.lng)
            : null,
      }))
    const byDistance = nearby && !!location
    const cheapest =
      /cheap|budget|afford|lowest|least|less expensive|low.cost|inexpensive|value|save/i.test(q)
    const results = byDistance
      ? ranked.filter((r) => r.km !== null).sort((a, b) => a.km! - b.km!)
      : cheapest
        ? ranked.sort((a, b) => Number(a.event.priceCents) - Number(b.event.priceCents))
        : ranked
    facts = results.slice(0, 5).map(({ event: e, km }) => ({
      title: String(e.name),
      text:
        e.name +
        ' · ' +
        showTime.format(new Date(String(e.startsAt))) +
        ' · ' +
        e.venue +
        ' · ' +
        money(Number(e.priceCents)) +
        ' · ' +
        e.seatsAvailable +
        ' available' +
        (km === null ? '' : ' · ' + km.toFixed(1) + ' km away'),
      href: '#event/' + e.id,
    }))
    summary = facts.length
      ? 'Available events matching your question.'
      : 'No available event matches those filters in the catalog.'
    if (plan && !facts.length && budget !== null) {
      const place = neighborhood || area
      const cap = money(max ? Math.round(Number(max[2].replaceAll(',', '')) * 100) : budget)
      const price =
        max && /under|below|less than/i.test(max[1]) ? 'under ' + cap : 'at ' + cap + ' or less'
      summary =
        'No available event matches your filters' +
        (place ? ' in ' + place : '') +
        ' ' +
        price +
        '. Try a higher budget or a different neighborhood.'
    }
    if ((plan || cheapest) && !nearby && results.length) {
      const first = results[0].event
      summary =
        String(first.name) +
        (cheapest ? ' has the lowest ticket price' : ' is the next match') +
        ' at ' +
        money(Number(first.priceCents)) +
        ' per ticket.'
    }
    if (daily) {
      const kind = category ? category.toLowerCase() + ' events' : 'events'
      summary = facts.length
        ? 'Available ' + kind + ' ' + period + ' in Bengaluru.'
        : 'No bookable ' + kind + ' match your search ' + period + ' in Bengaluru.'
      if (!facts.length) {
        const next = matched.find(
          (e) =>
            Date.parse(String(e.startsAt)) >= end! &&
            (!neighborhood || e.neighborhood === neighborhood),
        )
        return {
          summary,
          facts,
          nextEvent: next
            ? {
                text:
                  String(next.name) +
                  ' · ' +
                  showTime.format(new Date(String(next.startsAt))) +
                  ' · ' +
                  money(Number(next.priceCents)),
                href: '#attendee/event/' + next.id,
              }
            : undefined,
        }
      }
    }
    if (nearby) {
      if (facts.length) {
        if (byDistance)
          summary = plan
            ? String(results[0].event.name) +
              ' is the closest match, ' +
              results[0].km!.toFixed(1) +
              ' km away by straight-line distance.'
            : 'Closest matching Bengaluru events, by straight-line distance.'
        else if (neighborhood) summary = 'Available events in ' + neighborhood + '.'
        else if (plan)
          summary =
            String(results[0].event.name) +
            ' is coming up at ' +
            String(results[0].event.venue) +
            '. Tickets are ' +
            money(Number(results[0].event.priceCents)) +
            ' each.'
        else
          summary =
            'Upcoming Bengaluru events. Use your location to sort by distance, or choose a neighborhood.'
      } else if (byDistance && ranked.length)
        summary =
          'The matching venues have no map coordinates. Choose a neighborhood to see their events.'
      return { summary, facts, neighborhoods }
    }
  } else summary = 'Which event, venue, receipt or sales period would you like to look up?'
  return { summary, facts }
}
export function assistantRouter(db: DatabaseSync, clock: () => number, planQuestion = interpret) {
  const r = Router()
  r.post('/assistant', async (req, res) => {
    const {
      question: q,
      tool: requested,
      location,
      neighborhood,
      inference,
    } = z
      .object({
        tool: z.enum(['catalog', 'wallet', 'venue', 'report', 'clarify']).optional(),
        question: z.string().trim().min(1).max(500),
        location: z
          .object({
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
          })
          .optional(),
        neighborhood: z.string().trim().min(1).max(120).optional(),
        inference: z.literal('ollama').optional(),
      })
      .parse(req.body)
    const u: User = res.locals.user
    let tool = intent(q)
    if (
      /another (user|account|attendee|org)|other (user|org|account)|someone else|[\w.+-]+@[\w.-]+|\b(private|password|phone number)\b/i.test(
        q,
      )
    ) {
      res.json({
        mode: 'Account boundary',
        summary: 'I can only look up your own receipts and authorized workspace records.',
        facts: [],
      })
      return
    }
    if (tool === 'clarify' && requested === 'catalog' && /recommend|lineup|gig/i.test(q))
      tool = requested
    if (tool === 'clarify' && requested === 'venue' && /where|arrive/i.test(q)) tool = requested
    if (tool === 'clarify' && requested === 'wallet' && /my|mine/i.test(q)) tool = requested
    if (tool === 'clarify' && requested === 'report' && /turnover|income/i.test(q)) tool = requested
    const plan = inference === 'ollama' ? await planQuestion(q) : undefined
    const explicitDirections =
      tool === 'venue' && /\b(reach|directions|entrance|transit|address)\b/i.test(q)
    if (plan && tool !== 'report' && tool !== 'wallet' && !explicitDirections) tool = plan.tool
    const result = lookup(db, u, tool, q, clock(), location, neighborhood, plan)
    res.json({
      mode: plan ? 'Local model' : 'Search and lookup',
      model: plan ? modelName : undefined,
      ...result,
    })
  })
  return r
}
