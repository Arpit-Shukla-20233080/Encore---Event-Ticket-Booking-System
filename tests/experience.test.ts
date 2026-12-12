import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, eventInput } from './support.ts'

test('two approved quotes compete for one redemption and a zero-due order gets a free receipt', async (t) => {
  const f = await setup(t)
  await f.api('POST', '/admin/promotions', { ...f.offer, percent: 100 }, f.admin)
  const [one, two] = await Promise.all([f.quote(2, 'FAN15'), f.quote(2, 'FAN15')])
  const results = await Promise.all([
    f.pay(one.data.id, 'test_card', 'first'),
    f.pay(two.data.id, 'test_wallet', 'second'),
  ])
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
  const receipt = results.find((r) => r.status === 201)!.data.payment
  assert.equal(receipt.amount, 0)
  assert.equal(receipt.instrument, 'free')
  assert.equal((await f.api('GET', '/events', undefined, f.buyer)).data[0].seatsAvailable, 3)
})

test('reporting can compare the two seven-day periods and venue creation detects duplicate names', async (t) => {
  const f = await setup(t)
  await f.api('POST', '/events/' + f.event.id + '/book', { tickets: 1 }, f.buyer)
  f.setNow('2030-01-09T12:00:00Z')
  const admin = (
    await f.api('POST', '/auth/login', {
      email: 'ops@test.example',
      password: 'a long test password',
    })
  ).data.token
  const get = async (period: string) =>
    (await f.api('GET', '/admin/overview?period=' + period, undefined, admin)).data
  assert.equal(
    (await get('current')).days.reduce((n: number, d: { value: number }) => n + d.value, 0),
    0,
  )
  assert.equal(
    (await get('previous')).days.reduce((n: number, d: { value: number }) => n + d.value, 0),
    499.95,
  )
  const v = {
    name: 'Studio 6',
    address: 'The arts district',
    arrival: 'West door',
    accessibility: 'Ask at reception',
    createOnly: true,
  }
  assert.equal((await f.api('PUT', '/admin/venues', v, admin)).status, 200)
  assert.equal(
    (await f.api('PUT', '/admin/venues', { ...v, address: 'Second address' }, admin)).status,
    409,
  )
})

async function setup(t: TestContext) {
  const f = await fixture(t),
    admin = await f.account('ops@test.example', true),
    buyer = await f.account('fan@test.example'),
    other = await f.account('two@test.example')
  const event = (await f.api('POST', '/events', eventInput, admin)).data
  const quote = (tickets: number, coupon?: string) =>
    f.api('POST', '/events/' + event.id + '/quote', { tickets, coupon }, buyer)
  const pay = (
    quoteId: string,
    instrument = 'test_card',
    key = 'checkout-1',
    token = buyer,
    tickets = 2,
  ) =>
    f.api('POST', '/events/' + event.id + '/book', { tickets, quoteId, instrument }, token, {
      'Idempotency-Key': key,
    })
  const offer = { code: 'FAN15', percent: 15, minSpend: 500, limit: 1, eventId: event.id }
  return { ...f, admin, buyer, other, event, quote, pay, offer }
}

test('priced quotes bind an owner and inventory; approved charges replay once and refund the discounted amount', async (t) => {
  const f = await setup(t)
  assert.equal((await f.api('POST', '/admin/promotions', f.offer, f.admin)).status, 201)
  const q = await f.quote(2, ' fan15 ')
  assert.equal(q.status, 201)
  assert.deepEqual([q.data.subtotal, q.data.discount, q.data.due], [999.9, 149.99, 849.91])
  assert.equal((await f.pay(q.data.id, 'test_card', 'other', f.other)).status, 404)
  assert.equal((await f.pay(q.data.id, 'test_decline')).status, 402)
  const paid = await f.pay(q.data.id, 'test_upi')
  assert.equal(paid.status, 201)
  assert.equal(paid.data.totalPrice, 999.9)
  assert.equal(paid.data.payment.amount, 849.91)
  assert.equal(paid.data.payment.status, 'captured')
  assert.equal((await f.pay(q.data.id, 'test_upi')).data.id, paid.data.id)
  assert.equal((await f.pay(q.data.id, 'test_upi', 'new-key')).status, 409)
  assert.equal((await f.quote(2, 'FAN15')).status, 409)
  const refund = await f.api('POST', '/bookings/' + paid.data.id + '/cancel', {}, f.buyer)
  assert.equal(refund.data.payment.status, 'refunded')
  assert.equal(refund.data.payment.amount, 849.91)
  assert.equal((await f.api('GET', '/events', undefined, f.buyer)).data[0].seatsAvailable, 5)
})

test('quotes expire and recheck price, promotion state, redemption cap and available seats at settlement', async (t) => {
  const f = await setup(t)
  await f.api('POST', '/admin/promotions', f.offer, f.admin)
  assert.equal((await f.quote(1, 'FAN15')).status, 409)
  assert.equal((await f.quote(2, 'INVALID')).status, 409)
  const q = (await f.quote(2, 'FAN15')).data
  await f.api('PATCH', '/admin/promotions/FAN15', { active: false }, f.admin)
  assert.equal((await f.pay(q.id)).status, 409)
  await f.api('PATCH', '/admin/promotions/FAN15', { active: true }, f.admin)
  const second = (await f.quote(2, 'FAN15')).data
  assert.equal((await f.pay(second.id)).status, 201)
  assert.equal((await f.pay(q.id, 'test_card', 'key2')).status, 409)
  const stale = (await f.quote(2)).data
  await f.api('PUT', '/events/' + f.event.id, { ticketPrice: 10 }, f.admin)
  assert.equal((await f.pay(stale.id, 'test_card', 'key3')).status, 409)
  const fresh = (await f.quote(2)).data
  f.setNow('2030-01-01T12:16:00Z')
  assert.equal((await f.pay(fresh.id, 'test_card', 'key4')).status, 409)
  assert.equal((await f.quote(4)).status, 409)
})

test('saved interests, budget and bookmarks shape discovery; trends count only recent confirmed tickets', async (t) => {
  const f = await setup(t)
  const other = (
    await f.api(
      'POST',
      '/events',
      { ...eventInput, code: 'RUN', category: 'Sports', name: 'City Run', ticketPrice: 100 },
      f.admin,
    )
  ).data
  assert.equal(
    (await f.api('PUT', '/me/preferences', { categories: ['Sports'], maxPrice: 150 }, f.buyer))
      .status,
    200,
  )
  await f.api('PUT', '/me/saved/' + other.id, {}, f.buyer)
  const booking = await f.api('POST', '/events/' + f.event.id + '/book', { tickets: 2 }, f.other)
  const feed = (await f.api('GET', '/discovery', undefined, f.buyer)).data
  assert.equal(feed.recommended[0].event.id, other.id)
  assert.match(feed.recommended[0].reason, /Sports/)
  assert.equal(feed.trending[0].tickets, 2)
  assert.deepEqual(feed.saved, [other.id])
  assert.deepEqual((await f.api('GET', '/discovery', undefined, f.other)).data.saved, [])
  await f.api('POST', '/bookings/' + booking.data.id + '/cancel', {}, f.other)
  assert.deepEqual((await f.api('GET', '/discovery', undefined, f.buyer)).data.trending, [])
  await f.api('DELETE', '/me/saved/' + other.id, undefined, f.buyer)
  assert.deepEqual((await f.api('GET', '/discovery', undefined, f.buyer)).data.saved, [])
})

test('organizer workspace reports net sales, searchable admission, and published venue details', async (t) => {
  const f = await setup(t),
    get = (path: string) => f.api('GET', path, undefined, f.admin)
  for (const path of ['/admin/overview', '/admin/guests', '/admin/promotions'])
    assert.equal((await f.api('GET', path, undefined, f.buyer)).status, 403)
  const venue = {
    name: f.event.venue,
    address: '12 Studio Lane',
    arrival: 'North gate',
    accessibility: 'Level entry',
  }
  assert.equal((await f.api('PUT', '/admin/venues', venue, f.admin)).status, 200)
  assert.equal((await get('/venues')).data[0].arrival, 'North gate')
  const q = (await f.quote(2)).data,
    b = (await f.pay(q.id)).data
  assert.equal((await get('/admin/overview')).data.confirmedTickets, 2)
  assert.equal((await get('/admin/overview')).data.bookedValue, 999.9)
  const guests = await get('/admin/guests?eventId=' + f.event.id + '&q=fan')
  assert.equal(guests.data[0].id, b.id)
  assert.deepEqual((await get('/admin/guests?q=absent')).data, [])
  assert.equal(
    (await f.api('POST', '/admin/guests/' + b.id + '/check-in', {}, f.buyer)).status,
    403,
  )
  assert.equal(
    (await f.api('POST', '/admin/guests/' + b.id + '/check-in', {}, f.admin)).status,
    200,
  )
  assert.equal(
    (await f.api('POST', '/admin/guests/' + b.id + '/check-in', {}, f.admin)).status,
    409,
  )
  assert.equal((await get('/admin/overview')).data.admittedTickets, 2)
  await f.api('POST', '/bookings/' + b.id + '/cancel', {}, f.buyer)
  assert.equal((await get('/admin/overview')).data.bookedValue, 0)
  assert.equal((await get('/admin/overview')).data.admittedTickets, 0)
  assert.equal(
    (await f.api('POST', '/admin/guests/' + b.id + '/check-in', {}, f.admin)).status,
    409,
  )
})
