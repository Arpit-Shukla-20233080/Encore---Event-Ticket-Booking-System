import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { openStore } from '../server/store.ts'
import { seedDemo } from '../server/bootstrap.ts'

test('upgrade preserves existing booking IDs, stock and purchase prices; backup and restore survive restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'legacy.sqlite'),
    backup = join(dir, 'backup.sqlite'),
    restore = join(dir, 'restored.sqlite')
  const old = new DatabaseSync(path)
  old.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,passwordHash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'user') STRICT;
 CREATE TABLE events(id TEXT PRIMARY KEY,code TEXT UNIQUE NOT NULL,name TEXT NOT NULL,venue TEXT NOT NULL,category TEXT NOT NULL,startsAt TEXT NOT NULL,priceCents INTEGER NOT NULL,seatsAvailable INTEGER NOT NULL,version INTEGER NOT NULL DEFAULT 1,archived INTEGER NOT NULL DEFAULT 0) STRICT;
 CREATE TABLE bookings(id TEXT PRIMARY KEY,userId TEXT REFERENCES users(id),eventId TEXT REFERENCES events(id),tickets INTEGER NOT NULL,unitCents INTEGER NOT NULL,totalCents INTEGER NOT NULL,bookedAt TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'confirmed',retryKey TEXT,UNIQUE(userId,retryKey)) STRICT;
 INSERT INTO users VALUES('original','Old guest','old@example.test','unused','user');
 INSERT INTO events VALUES('show','LEGACY','First show','Hall','Theatre','2030-02-03T10:00:00.000Z',9900,3,2,0);
 INSERT INTO bookings VALUES('receipt','original','show',2,9900,19800,'2029-12-12T12:00:00.000Z','confirmed','original-key');`)
  old.close()
  const db = openStore(path)
  try {
    await seedDemo(db, '2030-01-04')
    assert.equal(db.prepare('PRAGMA user_version').get()!.user_version, 2)
    execFileSync(process.execPath, ['scripts/database.mjs', 'backup', path, backup])
    execFileSync(process.execPath, ['scripts/database.mjs', 'restore', backup, restore])
  } finally {
    db.close()
  }
  const restored = openStore(restore)
  try {
    assert.equal(
      restored.prepare("SELECT totalCents FROM bookings WHERE id='receipt'").get()!.totalCents,
      19800,
    )
    assert.equal(
      restored.prepare("SELECT seatsAvailable FROM events WHERE id='show'").get()!.seatsAvailable,
      3,
    )
    assert.ok(Number(restored.prepare('SELECT count(*) n FROM payments').get()!.n) > 1000)
    assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(), [])
  } finally {
    restored.close()
  }
})
