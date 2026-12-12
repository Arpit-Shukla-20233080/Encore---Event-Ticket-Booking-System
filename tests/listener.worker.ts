import { parentPort, workerData } from 'node:worker_threads'
import { createApp } from '../server/app.ts'
import { openStore } from '../server/store.ts'
const db = openStore(workerData.path)
const server = createApp(db, { clock: () => Date.parse('2030-01-01T12:00:00Z') }).listen(
  0,
  '127.0.0.1',
  () => {
    const address = server.address()
    if (address && typeof address !== 'string') parentPort?.postMessage(address.port)
  },
)
parentPort?.once('message', () =>
  server.close(() => {
    db.close()
    parentPort?.close()
  }),
)
