import type { DatabaseSync } from 'node:sqlite'

export function transaction<T>(
  db: DatabaseSync,
  work: () => T,
  mode: 'read' | 'write' = 'write',
): T {
  db.exec(mode === 'read' ? 'BEGIN' : 'BEGIN IMMEDIATE')
  try {
    const value = work()
    db.exec('COMMIT')
    return value
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
