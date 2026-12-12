import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.ts'

test('registration normalizes email, hashes passwords and never grants a requested admin role', async (t) => {
  const { api, db } = await fixture(t)
  const body = {
    name: 'Alex',
    email: ' ALEX@example.com ',
    password: 'long passphrase 123',
    role: 'admin',
  }
  const result = await api('POST', '/auth/register', body)
  assert.equal(result.status, 201)
  assert.equal(result.data.user.role, 'user')
  assert.equal(result.data.user.email, 'alex@example.com')
  assert.ok(result.data.token.length >= 32)
  assert.ok(result.headers.get('set-cookie')?.includes('HttpOnly'))
  assert.equal(JSON.stringify(result.data).includes(body.password), false)
  const record = db.prepare('SELECT passwordHash FROM users').get()!
  assert.notEqual(record.passwordHash, body.password)
  assert.equal((await api('POST', '/auth/register', body)).status, 409)
})

test('login issues a revocable session and expires it at the time boundary', async (t) => {
  const { api, account, setNow } = await fixture(t)
  await account('alex@example.com')
  const login = await api('POST', '/auth/login', {
    email: 'alex@example.com',
    password: 'a long test password',
  })
  assert.equal(login.status, 200)
  assert.equal((await api('GET', '/auth/me', undefined, login.data.token)).data.user.name, 'Alex')
  assert.equal((await api('POST', '/auth/logout', {}, login.data.token)).status, 204)
  assert.equal((await api('GET', '/auth/me', undefined, login.data.token)).status, 401)
  const second = await api('POST', '/auth/login', {
    email: 'alex@example.com',
    password: 'a long test password',
  })
  setNow('2030-01-10T12:00:00Z')
  assert.equal((await api('GET', '/auth/me', undefined, second.data.token)).status, 401)
})

test('bad credentials, invalid email and short passwords return actionable errors', async (t) => {
  const { api, account } = await fixture(t)
  await account('alex@example.com')
  for (const email of ['alex@example.com', 'missing@example.com']) {
    assert.equal(
      (await api('POST', '/auth/login', { email, password: 'wrong password' })).status,
      401,
    )
  }
  const bad = await api('POST', '/auth/register', {
    name: 'A',
    email: 'invalid',
    password: 'short',
  })
  assert.equal(bad.status, 400)
  assert.ok(bad.data.error.message)
  assert.equal((await api('GET', '/auth/me')).status, 401)
})
