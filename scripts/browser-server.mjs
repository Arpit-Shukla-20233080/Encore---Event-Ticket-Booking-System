import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const directory = mkdtempSync(join(tmpdir(), 'encore-browser-'))
Object.assign(process.env, {
  DATABASE_PATH: join(directory, 'test.sqlite'),
  PORT: '4317',
  HOST: '127.0.0.1',
  NODE_ENV: 'test',
  ENCORE_DEMO: '1',
})
process.on('exit', () => rmSync(directory, { recursive: true, force: true, maxRetries: 3 }))
await import('../server/main.ts')
