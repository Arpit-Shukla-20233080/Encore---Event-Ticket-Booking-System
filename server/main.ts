import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp } from './app.ts'
import { database, seedDemo } from './bootstrap.ts'

const demo = process.env.ENCORE_DEMO === '1' && process.env.NODE_ENV !== 'production'
const db = database()
if (
  process.env.NODE_ENV === 'production' &&
  db.prepare("SELECT 1 FROM settings WHERE key='demoSeeded'").get()
)
  throw Error('Production requires a database without local demo accounts.')
if (demo) await seedDemo(db)
const app = createApp(db, { demo })
const dist = resolve('dist')
if (existsSync(resolve(dist, 'index.html'))) {
  app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(dist, { index: false }))
  app.get('/{*path}', (req, res) => {
    if (req.accepts('html') && !req.path.split('/').pop()?.includes('.'))
      res.sendFile(resolve(dist, 'index.html'))
    else res.sendStatus(404)
  })
}
const port = Number(process.env.PORT || 3001)
const host = process.env.HOST || '127.0.0.1'
const server = app.listen(port, host, () =>
  console.log('Encore listening at http://' + host + ':' + port),
)
function shutdown() {
  server.close(() => {
    db.close()
    process.exit(0)
  })
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
