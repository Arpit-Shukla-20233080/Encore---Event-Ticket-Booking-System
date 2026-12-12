import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync, linkSync, unlinkSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
const [command, source, destination] = process.argv.slice(2)
if (!['backup', 'restore'].includes(command) || !source || !destination)
  throw Error('Usage: node scripts/database.mjs backup|restore SOURCE DESTINATION')
const output = resolve(destination)
if (existsSync(output)) throw Error('Choose a new destination file.')
const original = new DatabaseSync(resolve(source), { readOnly: true })
mkdirSync(dirname(output), { recursive: true })
const tmp = output + '.' + randomUUID() + '.tmp'
try {
  original.prepare('VACUUM INTO ?').run(tmp)
  const copy = new DatabaseSync(tmp, { readOnly: true })
  try {
    if (
      copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      copy.prepare('PRAGMA foreign_key_check').all().length
    )
      throw Error('Database validation failed.')
    if (
      !copy.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='bookings'").get()
    )
      throw Error('Expected an Encore database.')
  } finally {
    copy.close()
  }
  linkSync(tmp, output)
  console.log(command + ' verified: ' + output)
} finally {
  original.close()
  if (existsSync(tmp)) unlinkSync(tmp)
}
