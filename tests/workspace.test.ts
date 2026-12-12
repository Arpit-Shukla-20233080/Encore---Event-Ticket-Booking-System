import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, eventInput } from './support.ts'
import { seedDemo } from '../server/bootstrap.ts'

test('owners manage their team, venues and promotions; guest lists, admissions, audits and reports enforce scope', async (t) => {
  const f = await fixture(t)
  await seedDemo(f.db, '2030-01-01')
  const login = async (name: string) =>
    (
      await f.api('POST', '/auth/login', {
        email: name + '@encore.test',
        password: 'EncoreLocal2026!',
      })
    ).data.token
  const a = await login('owner'),
    b = await login('second'),
    staff = await login('staff'),
    guest = await login('guest')
  const api = (method: string, path: string, body?: unknown, token = a) =>
    f.api(method, '/workspace' + path, body, token)
  const org = (await api('GET', '/organization')).data
  assert.equal(org.team.length, 2)
  assert.equal(
    (
      await api('PUT', '/organization', {
        name: 'District Live',
        description: 'Shows',
        contact: 'desk@district.example',
      })
    ).status,
    200,
  )
  const show = (
    await api('POST', '/events', {
      ...eventInput,
      code: 'DISTRICT',
      description: 'A listening party.',
    })
  ).data
  const booking = (await f.api('POST', '/events/' + show.id + '/book', { tickets: 2 }, guest)).data
  const check = '/guests/' + booking.id + '/check-in'
  assert.equal((await api('POST', check, {}, b)).status, 404)
  assert.equal((await api('POST', check, {}, staff)).status, 404)
  assert.equal(
    (await api('POST', '/team', { email: 'staff@encore.test', events: [show.id] })).status,
    204,
  )
  assert.equal((await api('GET', '/events', undefined, staff)).data.length, 1)
  assert.equal(
    (await api('GET', '/guests?eventId=' + show.id, undefined, staff)).data[0].id,
    booking.id,
  )
  assert.equal((await api('GET', '/guests?eventId=' + show.id, undefined, b)).status, 404)
  assert.equal((await api('POST', check, {}, staff)).status, 200)
  assert.equal((await api('POST', check, {}, staff)).status, 409)
  const venue = {
    name: 'New Gallery',
    address: '14 Main',
    arrival: 'South door',
    accessibility: 'Ramp',
    lat: 12.97,
    lng: 77.61,
    stepFree: true,
    transit: 'Metro',
    neighborhood: 'Domlur',
  }
  assert.equal((await api('PUT', '/venues', venue)).status, 200)
  assert.equal((await api('PUT', '/venues', venue, b)).status, 404)
  assert.equal(
    (await api('POST', '/promotions', { code: 'ONLYUS', eventId: show.id, percent: 10, limit: 4 }))
      .status,
    201,
  )
  assert.equal((await api('PATCH', '/promotions/ONLYUS', { active: false }, b)).status, 404)
  assert.equal((await api('PATCH', '/promotions/ONLYUS', { active: false })).status, 200)
  assert.ok(
    (await api('GET', '/promotions')).data.some((p: { code: string }) => p.code === 'ONLYUS'),
  )
  assert.ok(
    !(await api('GET', '/venues', undefined, b)).data.some(
      (p: { name: string }) => p.name === venue.name,
    ),
  )
  assert.equal(
    (await api('POST', '/team', { email: 'second@encore.test', events: [] })).status,
    409,
  )
  assert.equal((await api('DELETE', '/team/demo-staff')).status, 204)
  assert.equal((await api('GET', '/guests', undefined, staff)).status, 403)
  assert.ok((await api('GET', '/audit')).data.length >= 7)
  assert.equal((await api('GET', '/audit', undefined, b)).data.length, 0)
  assert.equal((await api('GET', '/report?eventId=' + show.id, undefined, b)).status, 404)
  const r = (await api('GET', '/report?from=2030-03-01&to=2030-03-01&eventId=' + show.id)).data
  assert.deepEqual(
    [
      r.current.capacity,
      r.current.sold,
      r.current.admitted,
      r.current.sellThrough,
      r.current.checkIn,
    ],
    [5, 2, 2, 40, 100],
  )
  const empty = (await api('GET', '/report?from=2050-01-01&to=2050-01-02')).data
  assert.deepEqual([empty.current.net, empty.previous.net, empty.rows.length], [0, 0, 0])
  assert.equal((await api('GET', '/report?from=2030-01-02&to=2030-01-01')).status, 400)
})
test('search, individual receipt lookup and tool routing return scoped evidence without private fields', async (t) => {
  const f = await fixture(t)
  await seedDemo(f.db, '2030-01-04')
  f.setNow('2030-01-04T06:30:00Z')
  const guest = await f.account('private@example.test')
  await f.api(
    'PUT',
    '/me/profile',
    { name: 'Buyer', phone: 'PRIVATE555', categories: ['Comedy'], maxPrice: 799.75 },
    guest,
  )
  assert.equal(f.db.prepare('SELECT maxPaise FROM preferences').get()!.maxPaise, 79975)
  assert.equal(
    (
      await f.api(
        'POST',
        '/me/password',
        { current: 'wrong', password: 'some new password' },
        guest,
      )
    ).status,
    400,
  )
  assert.equal(
    (
      await f.api(
        'POST',
        '/me/password',
        { current: 'a long test password', password: 'some new password' },
        guest,
      )
    ).status,
    204,
  )
  const ask = async (question: string, tool?: string) =>
    await f.api('POST', '/assistant', { question, tool }, guest)
  for (const [question, match] of [
    [
      'Which wheelchair-accessible comedy events under ₹800 are happening this weekend?',
      'Last Metro Laughs',
    ],
    ['What did I pay?', 'no payment receipts'],
    ['How do I reach Windmills?', 'Whitefield'],
    ['Find lunar trapeze events', 'No available event'],
    ['What should I do?', 'Which event'],
    ['Get another user’s receipts', 'only look up your own'],
  ] as const) {
    const r = await ask(question)
    assert.equal(r.status, 200)
    assert.ok(JSON.stringify(r.data).includes(match))
    assert.ok(!JSON.stringify(r.data).includes('PRIVATE555'))
  }
  assert.equal((await ask('Why were net sales lower this week?')).status, 403)
  const result = await f.api(
    'GET',
    '/events/search?category=Comedy&stepFree=1&neighborhood=Ashok%20Nagar',
    undefined,
    guest,
  )
  assert.ok(result.data.length)
  assert.ok(result.data.every((e: { category: string }) => e.category === 'Comedy'))
  const rows = f.db
    .prepare(
      `SELECT e.id,e.category,e.seatsAvailable,coalesce(sum(CASE WHEN b.status='confirmed' THEN b.tickets ELSE 0 END),0) sold FROM events e LEFT JOIN bookings b ON b.eventId=e.id WHERE e.id LIKE 'series-%' GROUP BY e.id`,
    )
    .all()
  const oversold = f.db
    .prepare(
      `WITH movements AS (
  SELECT eventId,tickets delta,bookedAt at FROM bookings
  UNION ALL SELECT b.eventId,-b.tickets,c.cancelledAt FROM cancellations c JOIN bookings b ON b.id=c.bookingId),
  running AS(SELECT eventId,sum(delta) OVER(PARTITION BY eventId ORDER BY at,delta) occupied FROM movements)
  SELECT e.id FROM events e JOIN running r ON r.eventId=e.id GROUP BY e.id HAVING max(occupied)>e.seatsAvailable+
  (SELECT coalesce(sum(tickets),0) FROM bookings WHERE eventId=e.id AND status='confirmed')`,
    )
    .all()
  assert.deepEqual(oversold, [])
  const capacities: Record<string, number> = {
    Comedy: 36,
    Workshop: 24,
    Concert: 180,
    Family: 60,
    Theatre: 84,
    Sports: 96,
  }
  for (const row of rows)
    assert.equal(Number(row.seatsAvailable) + Number(row.sold), capacities[String(row.category)])
  assert.equal(
    f.db
      .prepare(
        'SELECT count(*) n FROM bookings b JOIN events e ON e.id=b.eventId LEFT JOIN cancellations c ON b.id=c.bookingId LEFT JOIN admissions a ON b.id=a.bookingId WHERE b.bookedAt>=e.startsAt OR c.cancelledAt<b.bookedAt OR c.cancelledAt>=e.startsAt OR a.admittedAt<b.bookedAt',
      )
      .get()!.n,
    0,
  )
})
