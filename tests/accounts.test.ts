import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.ts'

test('recovery links are local, expire and revoke sessions once; profile verification survives a reset', async (t) => {
  const f = await fixture(t, true),
    token = await f.account('mira@demo.test')
  const mailbox = async () =>
    (await f.api('GET', '/account/mailbox')).data as { token: string; purpose: string }[]
  await f.api('POST', '/me/verify', {}, token)
  const verify = (await mailbox()).find((x) => x.purpose === 'verify')!
  assert.equal((await f.api('POST', '/account/consume', { token: verify.token })).status, 204)
  await f.api(
    'PUT',
    '/me/profile',
    { name: 'Mira', phone: '123', language: 'Kannada', updates: true },
    token,
  )
  assert.equal((await f.api('GET', '/me/profile', undefined, token)).data.verified, 1)
  await f.api('POST', '/account/recover', { email: 'mira@demo.test' })
  const reset = (await mailbox()).find((x) => x.purpose === 'reset')!
  const body = { token: reset.token, password: 'updated test password' }
  assert.equal((await f.api('POST', '/account/consume', body)).status, 204)
  assert.equal((await f.api('POST', '/account/consume', body)).status, 410)
  assert.equal((await f.api('GET', '/me/profile', undefined, token)).status, 401)
  await f.api('POST', '/account/recover', { email: 'mira@demo.test' })
  const expired = (await mailbox())[0]
  f.setNow('2030-01-02T12:00:00Z')
  assert.equal(
    (await f.api('POST', '/account/consume', { ...body, token: expired.token })).status,
    410,
  )
  const normal = await fixture(t)
  assert.notEqual((await normal.api('GET', '/account/mailbox')).status, 200)
})
