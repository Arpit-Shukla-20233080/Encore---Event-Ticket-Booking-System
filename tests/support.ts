import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TestContext } from 'node:test'
import { createApp } from '../server/app.ts'
import { openStore } from '../server/store.ts'

export async function fixture(t: TestContext, demo = false) {
  const directory = mkdtempSync(join(tmpdir(), 'encore-test-'))
  const db = openStore(join(directory, 'test.sqlite'))
  let now = Date.parse('2030-01-01T12:00:00Z')
  const server = createApp(db, { clock: () => now, demo }).listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Expected a local TCP port')
  const origin = 'http://127.0.0.1:' + address.port
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  async function api(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
    extra: Record<string, string> = {},
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...extra }
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await fetch(origin + '/api' + path, {
      method,
      headers,
      body: JSON.stringify(body),
    })
    const data = response.status === 204 ? null : await response.json()
    return { status: response.status, data, headers: response.headers }
  }
  async function account(email: string, admin = false) {
    const { data } = await api('POST', '/auth/register', {
      name: 'Alex',
      email,
      password: 'a long test password',
    })
    if (admin) db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email)
    return data.token as string
  }
  return {
    db,
    directory,
    api,
    account,
    setNow: (iso: string) => {
      now = Date.parse(iso)
    },
  }
}

export const eventInput = {
  code: 'LIVE-01',
  name: 'Afterglow Sessions',
  venue: 'The Foundry',
  category: 'Music',
  startsAt: '2030-03-01T18:00:00Z',
  ticketPrice: 499.95,
  seatsAvailable: 5,
}
