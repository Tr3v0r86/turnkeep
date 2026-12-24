// @ts-check
// Deterministic CBOR profile (pack document 1.2). Maps are JS Maps with unsigned integer keys.
import { PackError, concat } from './bytes.js';

const utf8 = new TextEncoder();
const utf8d = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** @param {number} major @param {number} n */
function head(major, n) {
  const m = major << 5;
  if (n < 24) return Uint8Array.of(m | n);
  if (n < 0x100) return Uint8Array.of(m | 24, n);
  if (n < 0x10000) return Uint8Array.of(m | 25, n >> 8, n & 255);
  if (n > 0xffffffff) throw new PackError('E_DECODE', 0);
  return Uint8Array.of(m | 26, n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
}

/** @param {any} v @returns {Uint8Array} */
export function encode(v) {
  if (typeof v === 'number') {
    if (!Number.isInteger(v) || v < -0x80000000 || v > 0xffffffff) throw new PackError('E_DECODE', 0);
    return v >= 0 ? head(0, v) : head(1, -1 - v);
  }
  if (typeof v === 'string') {
    const b = utf8.encode(v);
    return concat(head(3, b.length), b);
  }
  if (v instanceof Uint8Array) return concat(head(2, v.length), v);
  if (Array.isArray(v)) return concat(head(4, v.length), ...v.map(encode));
  if (v instanceof Map) {
    const entries = [...v].sort((a, b) => a[0] - b[0]);
    return concat(head(5, entries.length), ...entries.flatMap(([k, x]) => [encode(k), encode(x)]));
  }
  throw new PackError('E_DECODE', 0);
}

/**
 * Exactly one item, no trailing bytes. maxDepth counts containers, the top one being 1.
 * With bundle true the outer array is not counted.
 * @param {Uint8Array} u8
 */
export function decode(u8, { maxDepth = 4, bundle = false } = {}) {
  let pos = 0;
  /** @returns {never} */
  const fail = () => { throw new PackError('E_DECODE', 0); };
  const need = (/** @type {number} */ n) => { if (pos + n > u8.length) fail(); };

  /** @param {number} depth @returns {any} */
  function item(depth) {
    need(1);
    const first = u8[pos++];
    const major = first >> 5;
    const info = first & 31;
    if (major >= 6) fail();
    let n = info;
    if (info >= 24) {
      if (info > 26) fail();
      const size = 1 << (info - 24);
      need(size);
      n = 0;
      for (let i = 0; i < size; i++) n = n * 256 + u8[pos++];
      if (n < [24, 0x100, 0x10000][info - 24]) fail();
    }
    if (major === 0) return n;
    if (major === 1) return n > 0x7fffffff ? fail() : -1 - n;
    if (major === 2 || major === 3) {
      need(n);
      const slice = u8.slice(pos, pos + n);
      pos += n;
      if (major === 2) return slice;
      try { return utf8d.decode(slice); } catch { return fail(); }
    }
    const level = depth + 1;
    if (level > maxDepth) fail();
    if (major === 4) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(item(level));
      return out;
    }
    const map = new Map();
    let last = -1;
    for (let i = 0; i < n; i++) {
      need(1);
      if (u8[pos] >> 5 !== 0) fail();
      const key = item(level);
      if (key <= last) fail();
      last = key;
      map.set(key, item(level));
    }
    return map;
  }

  const value = item(bundle ? -1 : 0);
  if (pos !== u8.length) fail();
  return value;
}
