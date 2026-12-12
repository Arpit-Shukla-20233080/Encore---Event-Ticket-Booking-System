import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { fixture, eventInput } from './support.ts'
import { openStore } from '../server/store.ts'

async function setup(t: TestContext) {
  const f = await fixture(t)
  const admin = await f.account('admin@example.com', true)
  const buyer = await f.account('buyer@example.com')
  const event = (await f.api('POST', '/events', eventInput, admin)).data
  const path = '/events/' + event.id
  const book = (tickets: unknown, token = buyer, headers?: Record<string, string>) =>
    f.api('POST', path + '/book', { tickets }, token, headers)
  const seats = () =>
    Number(
      f.db.prepare('SELECT seatsAvailable FROM events WHERE id=?').get(event.id)!.seatsAvailable,
    )
  return { ...f, admin, buyer, event, path, book, seats }
}

test('booking captures owner, event, time, quantity and exact price across later edits and a database reopen', async (t) => {
  const f = await setup(t)
  const result = await f.book(3)
  assert.equal(result.status, 201)
  const b = result.data
  assert.equal(b.event.id, f.event.id)
  assert.equal(b.userId, (await f.api('GET', '/auth/me', undefined, f.buyer)).data.user.id)
  assert.deepEqual(
    [b.tickets, b.unitPrice, b.totalPrice, b.status, b.bookedAt],
    [3, 499.95, 1499.85, 'confirmed', '2030-01-01T12:00:00.000Z'],
  )
  assert.equal(f.seats(), 2)
  await f.api('PUT', f.path, { ticketPrice: 10 }, f.admin)
  const mine = await f.api('GET', '/bookings/me', undefined, f.buyer)
  assert.equal(mine.data[0].totalPrice, 1499.85)
  assert.equal(mine.data[0].event.ticketPrice, 10)
  assert.deepEqual((await f.api('GET', '/bookings/me', undefined, f.admin)).data, [])
  const reopened = openStore(join(f.directory, 'test.sqlite'))
  try {
    assert.equal(
      reopened.prepare('SELECT totalCents FROM bookings WHERE id=?').get(b.id)!.totalCents,
      149985,
    )
  } finally {
    reopened.close()
  }
})

test('invalid counts, insufficient stock, missing events and started events cannot consume seats', async (t) => {
  const f = await setup(t)
  for (const value of [0, -1, 1.5, '2', null, undefined])
    assert.equal((await f.book(value)).status, 400)
  assert.equal((await f.book(6)).status, 409)
  assert.equal((await f.api('POST', '/events/missing/book', { tickets: 1 }, f.buyer)).status, 404)
  assert.equal((await f.api('POST', f.path + '/book', { tickets: 1 })).status, 401)
  f.setNow(eventInput.startsAt)
  const renewed = await f.api('POST', '/auth/login', {
    email: 'buyer@example.com',
    password: 'a long test password',
  })
  assert.equal((await f.book(1, renewed.data.token)).data.error.code, 'EVENT_STARTED')
  assert.equal(f.seats(), 5)
})

test('competing checkouts cannot oversell; inventory and records roll back together on an insert failure', async (t) => {
  const f = await setup(t)
  f.db.exec(
    "CREATE TRIGGER fail_insert BEFORE INSERT ON bookings BEGIN SELECT RAISE(ABORT,'simulated write failure'); END",
  )
  assert.equal((await f.book(2)).status, 500)
  assert.equal(f.seats(), 5)
  f.db.exec('DROP TRIGGER fail_insert')
  const outcomes = await Promise.all(Array.from({ length: 12 }, () => f.book(1)))
  assert.equal(outcomes.filter((r) => r.status === 201).length, 5)
  assert.equal(outcomes.filter((r) => r.status === 409).length, 7)
  assert.equal(f.seats(), 0)
})

test('retry keys are scoped to the buyer and reject reuse with different quantities or events', async (t) => {
  const f = await setup(t)
  const key = { 'Idempotency-Key': 'checkout-abcdef' }
  const responses = await Promise.all([f.book(2, f.buyer, key), f.book(2, f.buyer, key)])
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201])
  assert.equal(responses[0].data.id, responses[1].data.id)
  const receipt = '/bookings/checkout/' + key['Idempotency-Key']
  assert.equal((await f.api('GET', receipt, undefined, f.buyer)).data.id, responses[0].data.id)
  assert.equal((await f.api('GET', receipt, undefined, f.admin)).status, 404)
  assert.equal((await f.book(1, f.buyer, key)).status, 409)
  const other = await f.api('POST', '/events', { ...eventInput, code: 'NEW' }, f.admin)
  assert.equal(
    (await f.api('POST', '/events/' + other.data.id + '/book', { tickets: 2 }, f.buyer, key))
      .status,
    409,
  )
  assert.equal((await f.book(1, f.admin, key)).status, 201)
  assert.equal(f.seats(), 2)
})

test('only the owner can cancel once; archive preserves cancelled booking history', async (t) => {
  const f = await setup(t)
  const b = (await f.book(2)).data
  const cancel = '/bookings/' + b.id + '/cancel'
  assert.equal((await f.api('POST', cancel, {}, f.admin)).status, 403)
  assert.equal((await f.api('DELETE', f.path, undefined, f.admin)).status, 409)
  const outcomes = await Promise.all([
    f.api('POST', cancel, {}, f.buyer),
    f.api('POST', cancel, {}, f.buyer),
  ])
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409])
  assert.equal(f.seats(), 5)
  assert.equal((await f.api('DELETE', f.path, undefined, f.admin)).status, 204)
  assert.equal((await f.api('GET', '/bookings/me', undefined, f.buyer)).data[0].status, 'cancelled')
})

test('cancellation closes at the exact start instant', async (t) => {
  const f = await setup(t)
  const b = (await f.book(2)).data
  f.setNow(eventInput.startsAt)
  const renewed = await f.api('POST', '/auth/login', {
    email: 'buyer@example.com',
    password: 'a long test password',
  })
  assert.equal(
    (await f.api('POST', '/bookings/' + b.id + '/cancel', {}, renewed.data.token)).data.error.code,
    'EVENT_STARTED',
  )
  assert.equal(f.seats(), 3)
})
