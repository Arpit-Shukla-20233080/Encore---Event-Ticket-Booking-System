import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.ts'
import { seedDemo } from '../server/bootstrap.ts'

test('nearby music includes concerts and ranks available shows before limiting the results', async (t) => {
  const f = await fixture(t)
  await seedDemo(f.db, '2030-01-04')
  f.setNow('2030-01-04T06:30:00Z')
  const token = await f.account('listener@example.test')
  const ask = (options: Record<string, unknown> = {}) =>
    f.api('POST', '/assistant', { question: 'music events near me', ...options }, token)
  const city = (await ask()).data
  assert.ok(city.facts.length > 0)
  assert.ok(city.neighborhoods.includes('Koramangala'))
  assert.match(city.summary, /Bengaluru/)
  const ranked = (await ask({ location: { latitude: 12.9341, longitude: 77.6129 } })).data
  assert.match(ranked.facts[0].text, /Monsoon Brass Club.*Koramangala/)
  assert.match(ranked.facts[0].text, /0\.0 km/)
  const distances = ranked.facts.map((r: { text: string }) =>
    Number(r.text.match(/([\d.]+) km/)![1]),
  )
  assert.deepEqual(
    distances,
    [...distances].sort((a, b) => a - b),
  )
  const area = (await ask({ neighborhood: 'Whitefield' })).data
  assert.ok(area.facts.length > 0)
  assert.ok(area.facts.every((r: { text: string }) => r.text.includes('Windmills')))
  assert.equal((await ask({ location: { latitude: 91, longitude: 0 } })).status, 400)
  const cheap = (await ask({ question: 'music events near me under ₹100' })).data
  assert.equal(cheap.facts.length, 0)
  const add = f.db.prepare(
    "INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable) VALUES(?,?,?,'Windmills, Whitefield','Music','2030-01-08T12:00:00.000Z',?,2)",
  )
  add.run('evening', 'EVENING', 'Evening Jazz', 60000)
  add.run('limit', 'LIMIT', 'At the budget limit', 70000)
  const spoken = await ask({
    question: 'What music is on in Whitefield for under seven hundred rupees?',
  })
  const numeric = await ask({ question: 'What music is on in Whitefield for under 700 rupees?' })
  assert.deepEqual(spoken.data.facts, numeric.data.facts)
  assert.deepEqual(
    spoken.data.facts.map((event: { title: string }) => event.title),
    ['Evening Jazz'],
  )
})
