import { sha256 } from '@noble/hashes/sha2.js'
import { scryptAsync } from '@noble/hashes/scrypt.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

export const digest = (value) => bytesToHex(sha256(utf8ToBytes(value)))
export const createToken = () => bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
const derive = (password, salt) => scryptAsync(password, salt, { N: 16384, r: 8, p: 1, dkLen: 64 })
export async function hashPassword(password) {
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)))
  return salt + '.' + bytesToHex(await derive(password, salt))
}
export async function matches(password, encoded) {
  const [salt, hex] = encoded.split('.')
  return Boolean(hex) && bytesToHex(await derive(password, salt)) === hex
}
