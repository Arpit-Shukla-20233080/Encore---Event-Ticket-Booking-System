import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import express from 'express'
import { mountFrontend } from '../server/frontend.ts'

test('a built SPA serves deep links under a hidden checkout directory and missing assets return 404', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-static-'))
  const dist = join(dir, '.checkout', 'dist')
  mkdirSync(join(dist, 'assets'), { recursive: true })
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Encore</title>')
  writeFileSync(join(dist, 'assets', 'app.js'), 'export const ready=true')
  const app = express()
  mountFrontend(app, dist)
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw Error('Expected a local server')
    const origin = 'http://127.0.0.1:' + addr.port
    for (const path of ['/', '/discover']) {
      const page = await fetch(origin + path, { headers: { Accept: 'text/html' } })
      assert.equal(page.status, 200)
      assert.match(await page.text(), /<title>Encore/)
    }
    const asset = await fetch(origin + '/assets/app.js')
    assert.match(asset.headers.get('cache-control') ?? '', /immutable/)
    assert.equal((await fetch(origin + '/assets/missing.js')).status, 404)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  }
})
