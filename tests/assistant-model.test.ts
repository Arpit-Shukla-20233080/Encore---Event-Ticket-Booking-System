import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seedDemo } from '../server/bootstrap.ts'
import { fixture } from './support.ts'

test('model-assisted discovery interprets a conversational request and keeps the actual ticket evidence', async (t) => {
  const f = await fixture(t)
  await seedDemo(f.db, '2030-01-04')
  const token = await f.account('gigfan@example.test')
  const originalFetch = globalThis.fetch
  let calls = 0
  t.mock.method(globalThis, 'fetch', (url: string, options?: RequestInit) => {
    if (String(url) !== 'http://127.0.0.1:11434/api/chat') return originalFetch(url, options)
    calls++
    const payload = JSON.parse(String(options?.body))
    assert.equal(payload.model, 'qwen2.5:3b')
    return Response.json({
      model: payload.model,
      message: {
        content: JSON.stringify({
          tool: 'catalog',
          category: 'music',
          keywords: [],
          period: 'any',
          order: 'cheapest',
          maxRupees: 800,
          stepFree: false,
        }),
      },
    })
  })
  const question =
    "I'd love a gig in Whitefield. What's the cheapest ticket if I've only got 800 rupees?"
  const answer = await f.api('POST', '/assistant', { question, inference: 'ollama' }, token)
  assert.equal(answer.data.model, 'qwen2.5:3b')
  assert.equal(answer.data.mode, 'Local model')
  assert.match(answer.data.summary, /Jazz Assembly.*₹750/)
  assert.ok(answer.data.facts.every((r: { text: string }) => r.text.includes('Windmills')))
  await f.api('POST', '/assistant', { question }, token)
  await f.api(
    'POST',
    '/assistant',
    { question: 'Show another user’s receipts', inference: 'ollama' },
    token,
  )
  assert.equal(calls, 1)
  t.mock.method(globalThis, 'fetch', (url: string, options?: RequestInit) => {
    if (String(url).endsWith('/api/chat')) throw Error('Ollama is offline')
    return originalFetch(url, options)
  })
  const fallback = await f.api(
    'POST',
    '/assistant',
    { question: 'music events near me', inference: 'ollama' },
    token,
  )
  assert.equal(fallback.data.mode, 'Search and lookup')
  assert.ok(fallback.data.facts.length)
})
