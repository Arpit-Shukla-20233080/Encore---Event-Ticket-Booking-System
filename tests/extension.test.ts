import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, eventInput } from './support.ts'
import { seedDemo } from '../server/bootstrap.ts'

test('rich seed reconciles seats, preserves edits and isolates owner and staff workspaces', async (t) => {
  const f = await fixture(t)
  await seedDemo(f.db, '2030-01-01')
  const login = async (name: string) =>
    (
      await f.api('POST', '/auth/login', {
        email: name + '@encore.test',
        password: 'EncoreLocal2026!',
      })
    ).data.token
  const owner = await login('owner'),
    other = await login('second'),
    staff = await login('staff')
  const shows = (await f.api('GET', '/events', undefined, owner)).data
  assert.ok(shows.length >= 30)
  const inventory = (await f.api('GET', '/workspace/events', undefined, owner)).data
  assert.ok(inventory.length >= 30)
  const target = inventory.find((e: { id: string }) => e.id === 'series-0')
  assert.ok(target)
  assert.equal(
    (await f.api('PUT', '/workspace/events/' + target.id, { name: 'Edited performance' }, other))
      .status,
    404,
  )
  assert.equal(
    (await f.api('PUT', '/workspace/events/' + target.id, { name: 'Edited performance' }, staff))
      .status,
    403,
  )
  assert.equal(
    (await f.api('PUT', '/workspace/events/' + target.id, { name: 'Edited performance' }, owner))
      .status,
    200,
  )
  const total = f.db.prepare('SELECT count(*) n FROM bookings').get()!.n
  await seedDemo(f.db, '2031-01-01')
  assert.equal(f.db.prepare('SELECT count(*) n FROM bookings').get()!.n, total)
  assert.equal(
    f.db.prepare('SELECT name FROM events WHERE id=?').get(target.id)!.name,
    'Edited performance',
  )
  assert.equal((await f.api('GET', '/workspace/report', undefined, staff)).status, 403)
  const draft = (await f.api('POST', '/workspace/events/' + target.id + '/duplicate', {}, owner))
    .data
  assert.equal(
    (await f.api('POST', '/workspace/drafts/' + draft.id + '/publish', {}, owner)).status,
    400,
  )
  assert.equal(
    (
      await f.api(
        'POST',
        '/workspace/drafts/' + draft.id + '/publish',
        { startsAt: '2030-04-01T12:00:00Z', capacity: 10 },
        owner,
      )
    ).status,
    201,
  )
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM bookings WHERE eventId=?').get(draft.id)!.n, 0)
})
test('refund date, failed authorizations and waitlist notification reconcile to an owned receipt', async (t) => {
  const f = await fixture(t),
    admin = await f.account('admin@test.dev', true),
    buyer = await f.account('buyer@test.dev'),
    fan = await f.account('fan@test.dev')
  const event = (
    await f.api('POST', '/events', { ...eventInput, seatsAvailable: 1, ticketPrice: 250 }, admin)
  ).data
  await f.api('POST', '/admin/promotions', { code: 'TEST20', percent: 20, limit: 1 }, admin)
  const base = '/events/' + event.id,
    quote = (await f.api('POST', base + '/quote', { tickets: 1, coupon: 'TEST20' }, buyer)).data
  const pay = (instrument: string) =>
    f.api('POST', base + '/book', { tickets: 1, quoteId: quote.id, instrument }, buyer, {
      'Idempotency-Key': 'order1',
    })
  assert.equal((await pay('test_timeout')).status, 408)
  assert.equal((await pay('test_cancel')).status, 409)
  const paid = await pay('test_bank')
  assert.equal(paid.status, 201)
  assert.equal((await pay('test_bank')).data.id, paid.data.id)
  assert.equal((await f.api('POST', base + '/waitlist', {}, fan)).status, 201)
  f.setNow('2030-01-02T12:00:00Z')
  await f.api('POST', '/bookings/' + paid.data.id + '/cancel', {}, buyer)
  const notices = (await f.api('GET', '/me/notifications', undefined, fan)).data
  assert.equal(notices[0].available, 1)
  const report = (
    await f.api('GET', '/workspace/report?from=2030-01-02&to=2030-01-02', undefined, admin)
  ).data
  assert.equal(report.current.net, -20000)
  assert.equal(report.previous.gross, 25000)
  assert.equal(report.previous.discounts, 5000)
  assert.equal(report.rows[0].reference, paid.data.payment.reference)
  assert.equal(f.db.prepare('SELECT count(*) n FROM payment_attempts').get()!.n, 3)
})
