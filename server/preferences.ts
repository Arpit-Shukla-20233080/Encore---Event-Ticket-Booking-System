import type { DatabaseSync } from 'node:sqlite'
import type { Preferences } from '../shared/contracts.ts'
export function getPreferences(db: DatabaseSync, userId: string): Preferences {
  const p = db.prepare('SELECT categories,maxPaise FROM preferences WHERE userId=?').get(userId)
  return {
    categories: p ? JSON.parse(String(p.categories)) : [],
    maxPrice: p?.maxPaise == null ? null : Number(p.maxPaise) / 100,
  }
}
export function savePreferences(db: DatabaseSync, userId: string, p: Preferences) {
  db.prepare(
    'INSERT INTO preferences VALUES(?,?,?) ON CONFLICT(userId) DO UPDATE SET categories=excluded.categories,maxPaise=excluded.maxPaise',
  ).run(
    userId,
    JSON.stringify([...new Set(p.categories)]),
    p.maxPrice === null ? null : Math.round(p.maxPrice * 100),
  )
}
