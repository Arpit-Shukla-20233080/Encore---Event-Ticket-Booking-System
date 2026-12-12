import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
const derive = promisify(scrypt)
export const createToken = () => randomBytes(32).toString('base64url')
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = (await derive(password, salt, 64)) as Buffer
  return salt + '.' + key.toString('hex')
}

export async function matches(password: string, encoded: string) {
  const [salt, hex] = encoded.split('.')
  return timingSafeEqual((await derive(password, salt, 64)) as Buffer, Buffer.from(hex, 'hex'))
}
