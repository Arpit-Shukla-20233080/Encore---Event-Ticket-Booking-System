import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { openStore, transaction } from './store.ts'
import { hashPassword } from './auth.ts'
import { seedSeason } from './season.ts'
import { seedStudio } from './demo-studio.ts'

export function database() {
  const path = resolve(process.env.DATABASE_PATH || 'data/encore.sqlite')
  mkdirSync(dirname(path), { recursive: true })
  return openStore(path)
}

const lineup = [
  ['JAZZ-01', 'The Jazz Assembly', 'Windmills, Whitefield', 'Music', 3, 19, 750, 84],
  ['FORM-02', 'Form & Future', 'Bangalore International Centre', 'Conference', 5, 10, 1200, 48],
  ['OFF-03', 'Off Script', 'Ranga Shankara', 'Theatre', 7, 19, 550, 18],
  ['GLOW-04', 'Afterglow Sessions', 'The Humming Tree, Indiranagar', 'Music', 9, 20, 999, 126],
  ['RUN-05', 'City Stride 10K', 'Cubbon Park', 'Sports', 10, 6, 450, 36],
  ['PRINT-06', 'Print Club Social', 'Museum of Art & Photography', 'Arts', 12, 15, 0, 0],
] as const

function insertLineup(db: DatabaseSync, date: string, weekSpacing = 0) {
  const insert = db.prepare(
    'INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable) VALUES(?,?,?,?,?,?,?,?)',
  )
  lineup.forEach(([code, name, venue, category, days, hour, price, seats], index) => {
    const startsAt = new Date(date + 'T' + String(hour).padStart(2, '0') + ':00:00+05:30')
    startsAt.setUTCDate(startsAt.getUTCDate() + days + 7 * weekSpacing * index)
    insert.run(
      'encore-' + code,
      code,
      name,
      venue,
      category,
      startsAt.toISOString(),
      price * 100,
      seats,
    )
  })
}

export function seedPublicCatalog(db: DatabaseSync) {
  transaction(db, () => {
    if (db.prepare("SELECT 1 FROM settings WHERE key='publicCatalog.v1'").get()) return
    if (!db.prepare('SELECT 1 FROM events LIMIT 1').get()) {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      insertLineup(db, today, 1)
    }
    db.prepare('INSERT INTO settings VALUES(?,?)').run('publicCatalog.v1', '1')
  })
}

export async function seedDemo(
  db: DatabaseSync,
  date = process.env.ENCORE_REFERENCE_DATE ||
    new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
) {
  if (process.env.NODE_ENV === 'production')
    throw Error('Demo credentials are available only in local mode.')
  z.iso.date().parse(date)
  // The marker makes restarting safe even if an organizer deleted a seeded show.
  if (db.prepare('SELECT 1 FROM settings WHERE key=?').get('demoSeeded')) {
    await seedStudio(db, date)
    return seedSeason(db, date)
  }
  const hash = await hashPassword('EncoreLocal2026!')
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM settings WHERE key=?').get('demoSeeded')) return
    const insertUser = db.prepare(
      'INSERT INTO users(id,name,email,passwordHash,role) VALUES(?,?,?,?,?)',
    )
    insertUser.run('demo-guest', 'Alex Morgan', 'guest@encore.test', hash, 'user')
    insertUser.run('demo-admin', 'Alex Morgan', 'admin@encore.test', hash, 'admin')
    insertLineup(db, date)
    db.prepare('INSERT INTO settings VALUES(?,?)').run('demoSeeded', '1')
  })
  await seedStudio(db, date)
  await seedSeason(db, date)
}

export async function provisionAdmin(db: DatabaseSync, email: string, password: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128)
    throw Error('Provide an admin email and a password between 12 and 128 characters.')
  db.prepare('INSERT INTO users(id,name,email,passwordHash,role) VALUES(?,?,?,?,?)').run(
    randomUUID(),
    'Event organizer',
    email.trim().toLowerCase(),
    await hashPassword(password),
    'admin',
  )
}
