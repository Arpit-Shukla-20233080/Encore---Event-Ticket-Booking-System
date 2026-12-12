import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, eventInput } from './support.ts'

test('all catalog reads require a session and all inventory mutations require an administrator', async (t) => {
  const { api, account } = await fixture(t)
  const user = await account('user@demo.test')
  for (const path of ['/events', '/events/search'])
    assert.equal((await api('GET', path)).status, 401)
  for (const [method, path] of [
    ['POST', '/events'],
    ['PUT', '/events/missing'],
    ['DELETE', '/events/missing'],
    ['POST', '/events/missing/add-seats'],
  ]) {
    assert.equal((await api(method, path, {}, user)).status, 403)
  }
})

test('unique codes survive case differences, partial updates and collision attempts', async (t) => {
  const { api, account } = await fixture(t)
  const admin = await account('admin@demo.test', true)
  const first = await api('POST', '/events', eventInput, admin)
  assert.equal(first.status, 201)
  const dup = await api('POST', '/events', { ...eventInput, code: ' live-01 ' }, admin)
  assert.equal(dup.status, 409)
  assert.equal(dup.data.error.code, 'EVENT_CODE_TAKEN')
  const second = await api('POST', '/events', { ...eventInput, code: 'LIVE-02' }, admin)
  const url = '/events/' + second.data.id
  assert.equal((await api('PUT', url, { code: eventInput.code }, admin)).status, 409)
  const changed = await api('PUT', url, { name: 'Encore', version: 1 }, admin)
  assert.equal(changed.data.name, 'Encore')
  assert.equal(changed.data.ticketPrice, 499.95)
  assert.equal((await api('PUT', url, { name: 'Stale', version: 1 }, admin)).status, 409)
  assert.equal((await api('POST', url + '/add-seats', { seats: 3 }, admin)).data.seatsAvailable, 8)
  assert.equal((await api('DELETE', url, undefined, admin)).status, 204)
  assert.equal((await api('PUT', url, { name: 'Missing' }, admin)).status, 404)
})

test('search combines literal case-insensitive text, category, inclusive date and price limits', async (t) => {
  const { api, account, setNow } = await fixture(t)
  const admin = await account('admin@demo.test', true)
  await api('POST', '/events', eventInput, admin)
  await api(
    'POST',
    '/events',
    {
      ...eventInput,
      code: 'OTHER',
      name: 'Another show',
      venue: 'Gallery',
      category: 'Theatre',
      ticketPrice: 50,
    },
    admin,
  )
  await api(
    'POST',
    '/events',
    { ...eventInput, code: 'EARLY', startsAt: '2030-01-02T12:00:00Z' },
    admin,
  )
  setNow('2030-01-02T12:00:00Z')
  const list = await api('GET', '/events', undefined, admin)
  assert.equal(list.data.length, 2)
  const query =
    'name=glow&venue=found&category=music&dateFrom=2030-03-01&dateTo=2030-03-01&minPrice=499.95&maxPrice=499.95'
  const matches = await api('GET', '/events/search?' + query, undefined, admin)
  assert.deepEqual(
    matches.data.map((e: { code: string }) => e.code),
    ['LIVE-01'],
  )
  for (const filter of [
    'name=absent',
    'venue=absent',
    'category=Sports',
    'dateTo=2030-02-28',
    'dateFrom=2030-03-02',
    'minPrice=500',
    'maxPrice=49',
    'name=%25',
  ])
    assert.deepEqual((await api('GET', '/events/search?' + filter, undefined, admin)).data, [])
  for (const filter of [
    'dateFrom=nope',
    'dateFrom=2030-02-30',
    'minPrice=10&maxPrice=5',
    'minPrice=-1',
    'dateTo=2030-01-01&dateFrom=2030-01-02',
  ])
    assert.equal((await api('GET', '/events/search?' + filter, undefined, admin)).status, 400)
})

test('inventory rejects malformed event fields and invalid seat additions without mutation', async (t) => {
  const { api, account } = await fixture(t)
  const admin = await account('admin@demo.test', true)
  for (const invalid of [
    { seatsAvailable: -1 },
    { seatsAvailable: 1.5 },
    { ticketPrice: 1.234 },
    { startsAt: '2030-01-01' },
    { startsAt: '2030-02-30T12:00:00Z' },
    { name: ' ' },
  ])
    assert.equal((await api('POST', '/events', { ...eventInput, ...invalid }, admin)).status, 400)
  const created = await api('POST', '/events', eventInput, admin)
  for (const seats of [0, -1, 1.2, '2'])
    assert.equal(
      (await api('POST', '/events/' + created.data.id + '/add-seats', { seats }, admin)).status,
      400,
    )
  const list = await api('GET', '/events', undefined, admin)
  assert.equal(list.data[0].seatsAvailable, 5)
})

test('a sold-out free event remains discoverable and can be restocked', async (t) => {
  const { api, account } = await fixture(t)
  const admin = await account('admin@demo.test', true)
  const result = await api(
    'POST',
    '/events',
    { ...eventInput, seatsAvailable: 0, ticketPrice: 0 },
    admin,
  )
  assert.equal(result.status, 201)
  assert.equal((await api('GET', '/events/search?maxPrice=0', undefined, admin)).data.length, 1)
  assert.equal(
    (await api('POST', '/events/' + result.data.id + '/add-seats', { seats: 1 }, admin)).data
      .seatsAvailable,
    1,
  )
})
