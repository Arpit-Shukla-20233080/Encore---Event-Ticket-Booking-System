import { database, provisionAdmin, seedDemo } from '../server/bootstrap.ts'
const db = database()
try {
  if (process.argv.includes('--admin')) {
    await provisionAdmin(db, process.env.ADMIN_EMAIL || '', process.env.ADMIN_PASSWORD || '')
    console.log('Organizer account created.')
  } else {
    await seedDemo(db)
    console.log('Local demo lineup and accounts are ready.')
  }
} finally {
  db.close()
}
