import { createHash } from 'node:crypto'
import {
  createWriteStream,
  mkdirSync,
  renameSync,
  existsSync,
  createReadStream,
  rmSync,
} from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { resolve } from 'node:path'
const name = 'SmolLM2-360M-Instruct-Q4_K_M.gguf',
  sha = '2fa3f013dcdd7b99f9b237717fa0b12d75bbb89984cc1274be1471a465bac9c2'
mkdirSync('.cache', { recursive: true })
const path = resolve('.cache', name),
  temp = path + '.' + process.pid + '.tmp'
async function verify(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  if (hash.digest('hex') !== sha) throw Error('Model checksum mismatch.')
}
if (existsSync(path)) await verify(path)
else
  try {
    const res = await fetch(
      'https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/' + name,
    )
    if (!res.ok) throw Error('Download failed: ' + res.status)
    await pipeline(Readable.fromWeb(res.body), createWriteStream(temp, { flags: 'wx' }))
    await verify(temp)
    renameSync(temp, path)
  } finally {
    rmSync(temp, { force: true })
  }
console.log('Verified local model at ' + path)
