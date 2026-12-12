import { database, provisionAdmin, seedDemo, seedPublicCatalog } from '../server/bootstrap.ts'
const db = database()
try {
  if (process.argv.includes('--admin')) {
    await provisionAdmin(db, process.env.ADMIN_EMAIL || '', process.env.ADMIN_PASSWORD || '')
    console.log('Organizer account created.')
  } else if (process.argv.includes('--public-catalog')) {
    seedPublicCatalog(db)
  } else {
    await seedDemo(db)
    console.log('Local demo lineup and accounts are ready.')
  }
} finally {
  db.close()
}
