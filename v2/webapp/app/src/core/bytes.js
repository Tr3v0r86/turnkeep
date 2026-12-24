// @ts-check
// Byte helpers and the one error type shared by the codecs.

export class PackError extends Error {
  /** @param {string} code @param {number} [detail] */
  constructor(code, detail = 0) {
    super(`${code} ${detail}`);
    this.name = 'PackError';
    this.code = code;
    this.detail = detail;
  }
}

/** @param {Uint8Array} u8 */
export const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');

/** @param {string} str */
export function fromHex(str) {
  if (str.length % 2 || /[^0-9a-fA-F]/.test(str)) throw new Error('bad hex');
  const out = new Uint8Array(str.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(str.substr(i * 2, 2), 16);
  return out;
}

/** @param {Uint8Array} a @param {Uint8Array} b */
export function equal(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** @param {...(Uint8Array|number[])} parts */
export function concat(...parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** @param {Uint8Array} u8 */
export function toBase64Url(u8) {
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @param {string} str */
export function fromBase64Url(str) {
  if (/[^A-Za-z0-9_-]/.test(str)) throw new Error('bad base64url');
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
