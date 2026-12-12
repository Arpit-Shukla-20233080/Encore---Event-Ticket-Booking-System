import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { openStore } from '../server/store.ts'
import { seedDemo } from '../server/bootstrap.ts'

const output = resolve('dist-pages')
const temp = mkdtempSync(join(tmpdir(), 'encore-pages-'))
try {
  const db = openStore(join(temp, 'seed.sqlite'))
  try {
    await seedDemo(db, '2030-01-01')
    db.exec("UPDATE users SET passwordHash=''; VACUUM")
    await build({ mode: 'pages', base: './', build: { outDir: output, emptyOutDir: true } })
    db.prepare('VACUUM INTO ?').run(join(output, 'demo.sqlite'))
  } finally {
    db.close()
  }
  writeFileSync(join(output, '.nojekyll'), '')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
