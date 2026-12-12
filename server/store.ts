import { DatabaseSync } from 'node:sqlite'

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = work()
    db.exec('COMMIT')
    return value
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openStore(filename: string) {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('admin','user'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expiresAt INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiresAt);
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, venue TEXT NOT NULL,
      category TEXT NOT NULL, startsAt TEXT NOT NULL, priceCents INTEGER NOT NULL CHECK(priceCents>=0),
      seatsAvailable INTEGER NOT NULL CHECK(seatsAvailable>=0), version INTEGER NOT NULL DEFAULT 1,
      archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS upcoming_events ON events(startsAt,code) WHERE archived=0;
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), eventId TEXT NOT NULL REFERENCES events(id),
      tickets INTEGER NOT NULL CHECK(tickets>0), unitCents INTEGER NOT NULL CHECK(unitCents>=0),
      totalCents INTEGER NOT NULL CHECK(totalCents=tickets*unitCents), bookedAt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled')), retryKey TEXT,
      UNIQUE(userId,retryKey)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS bookings_owner ON bookings(userId,bookedAt DESC);
    CREATE INDEX IF NOT EXISTS bookings_event ON bookings(eventId,status);
  `)
  return db
}
