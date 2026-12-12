import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.ts'

test('music today observes Bengaluru midnight and keeps the next available concert separate', async (t) => {
  const f = await fixture(t)
  const insert = f.db.prepare(
    "INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable) VALUES(?,?,?,'Test Hall',?,?,10000,5)",
  )
  insert.run('early', 'A', 'Earlier performance', 'Music', '2030-01-01T16:00:00.000Z')
  insert.run('now', 'B', 'Late jazz', 'Music', '2030-01-01T18:29:00.000Z')
  insert.run('next', 'C', 'Midnight brass', 'Concert', '2030-01-01T18:30:00.000Z')
  insert.run('other', 'D', 'Play', 'Theatre', '2030-01-01T18:28:00.000Z')
  const token = await f.account('listener@example.test')
  const ask = async (question: string) =>
    (await f.api('POST', '/assistant', { question }, token)).data
  f.setNow('2030-01-01T18:00:00Z')
  const today = await ask('music event today')
  assert.deepEqual(
    today.facts.map((x: { title: string }) => x.title),
    ['Late jazz'],
  )
  assert.match(today.summary, /today in Bengaluru/)
  assert.equal((await ask('music events tomorrow')).facts[0].title, 'Midnight brass')
  f.setNow('2030-01-01T18:29:30Z')
  const empty = await ask('any music events today?')
  assert.equal(empty.facts.length, 0)
  assert.match(empty.summary, /No bookable music events.*today/)
  assert.equal(empty.nextEvent.href, '#attendee/event/next')
})
