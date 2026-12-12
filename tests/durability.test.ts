import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker } from 'node:worker_threads'
import { once } from 'node:events'
import { join } from 'node:path'
import { fixture, eventInput } from './support.ts'
import { seedDemo, provisionAdmin } from '../server/bootstrap.ts'

test('independent API workers with their own SQLite connections compete for the same final seat', async (t) => {
  const f = await fixture(t)
  const user = await f.account('buyer@example.test', true)
  const created = await f.api('POST', '/events', { ...eventInput, seatsAvailable: 1 }, user)
  const worker = new Worker(new URL('./listener.worker.ts', import.meta.url), {
    workerData: { path: join(f.directory, 'test.sqlite') },
  })
  try {
    const [port] = await once(worker, 'message')
    const path = '/events/' + created.data.id + '/book'
    const [a, b] = await Promise.all([
      f.api('POST', path, { tickets: 1 }, user),
      fetch('http://127.0.0.1:' + port + '/api' + path, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + user, 'Content-Type': 'application/json' },
        body: '{"tickets":1}',
      }),
    ])
    assert.deepEqual([a.status, b.status].sort(), [201, 409])
    assert.equal((await f.api('GET', '/events', undefined, user)).data[0].seatsAvailable, 0)
    assert.equal((await f.api('GET', '/bookings/me', undefined, user)).data.length, 1)
  } finally {
    const exited = once(worker, 'exit')
    worker.postMessage('close')
    await exited
  }
})

test('an old checkout quote cannot silently charge a changed price; replay keeps the original receipt', async (t) => {
  const f = await fixture(t)
  const admin = await f.account('admin@example.test', true)
  const event = (await f.api('POST', '/events', eventInput, admin)).data
  const path = '/events/' + event.id
  await f.api('PUT', path, { ticketPrice: 600 }, admin)
  const key = { 'Idempotency-Key': 'stale-quote' }
  const stale = await f.api(
    'POST',
    path + '/book',
    { tickets: 2, expectedUnitPrice: 499.95 },
    admin,
    key,
  )
  assert.equal(stale.status, 409)
  assert.equal(stale.data.error.code, 'PRICE_CHANGED')
  assert.equal((await f.api('GET', '/events', undefined, admin)).data[0].seatsAvailable, 5)
  const confirmed = await f.api(
    'POST',
    path + '/book',
    { tickets: 2, expectedUnitPrice: 600 },
    admin,
    key,
  )
  await f.api('PUT', path, { ticketPrice: 700 }, admin)
  const replay = await f.api(
    'POST',
    path + '/book',
    { tickets: 2, expectedUnitPrice: 600 },
    admin,
    key,
  )
  assert.equal(replay.data.id, confirmed.data.id)
  assert.equal(replay.data.totalPrice, 1200)
})

test('configuration, privacy headers, admin catalog and error responses have stable contracts', async (t) => {
  const f = await fixture(t)
  assert.equal((await f.api('GET', '/health')).data.status, 'ok')
  assert.equal((await f.api('GET', '/config')).data.demo, false)
  const buyer = await f.account('buyer@example.test')
  const admin = await f.account('admin@example.test', true)
  assert.equal((await f.api('GET', '/admin/events', undefined, buyer)).status, 403)
  await f.api('POST', '/events', { ...eventInput, startsAt: '2029-01-01T12:00:00Z' }, admin)
  assert.equal((await f.api('GET', '/admin/events', undefined, admin)).data.length, 1)
  const missing = await f.api('GET', '/missing', undefined, buyer)
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('cache-control'), 'no-store')
  assert.ok(missing.headers.get('x-request-id'))
  assert.equal(
    (await f.api('POST', '/auth/logout', {}, buyer, { 'Sec-Fetch-Site': 'cross-site' })).status,
    403,
  )
  assert.equal((await f.api('POST', '/bookings/missing/cancel', {}, buyer)).status, 404)
})

test('seeding is repeatable and genuine organizer provisioning does not elevate existing accounts', async (t) => {
  const f = await fixture(t)
  await Promise.all([seedDemo(f.db), seedDemo(f.db)])
  const events = f.db.prepare('SELECT COUNT(*) AS n FROM events').get()
  assert.ok(Number(events?.n) >= 90)
  await f.account('owner@example.test')
  await assert.rejects(provisionAdmin(f.db, 'owner@example.test', 'valid-password-123'))
  await assert.rejects(provisionAdmin(f.db, 'invalid', 'tiny'))
  await provisionAdmin(f.db, 'new@example.test', 'valid-password-123')
  assert.equal(
    f.db.prepare('SELECT role FROM users WHERE email=?').get('new@example.test')?.role,
    'admin',
  )
})
