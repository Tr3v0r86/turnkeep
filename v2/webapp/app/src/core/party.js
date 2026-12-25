// @ts-check
// Party code to key and tag (PARTY-LINK.md 3.3). The code never reaches the box or the air.
import { crc32 } from './crc32.js';

/** Uppercase, letters and digits only, 6 to 12 of them; otherwise null. */
export function normalise(/** @type {string} */ code) {
  const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length >= 6 && c.length <= 12 ? c : null;
}

/** @param {string} code a code that normalise() accepts @returns {Promise<Uint8Array>} 16 bytes */
export async function keyFor(code) {
  const c = normalise(code);
  if (!c) throw new Error('a party code is 6 to 12 letters or digits');
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(c), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('turnkeep party v1'), iterations: 200000 }, base, 128);
  return new Uint8Array(bits);
}

export const tagFor = (/** @type {Uint8Array} */ key) => (crc32(key) & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Six characters from 32, so each byte maps without bias. */
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b & 31]).join('');
