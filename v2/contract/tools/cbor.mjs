// Deterministic CBOR subset of CHARACTER-PACK-V2.md 1.2. Maps are JS Maps with uint keys.
export class Raw { constructor(bytes) { this.bytes = Buffer.from(bytes); } }
export class DecodeError extends Error {}

export function head(major, n) {
  const m = major << 5;
  if (n < 24) return Buffer.from([m | n]);
  if (n < 0x100) return Buffer.from([m | 24, n]);
  if (n < 0x10000) return Buffer.from([m | 25, n >> 8, n & 255]);
  if (n > 0xffffffff) throw new Error('integer too large');
  const b = Buffer.alloc(5);
  b[0] = m | 26;
  b.writeUInt32BE(n, 1);
  return b;
}

// opts.keepOrder writes map entries in insertion order (only for building bad test input).
export function encode(v, opts = {}) {
  if (v instanceof Raw) return v.bytes;
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) throw new Error('no floats');
    return v >= 0 ? head(0, v) : head(1, -1 - v);
  }
  if (typeof v === 'string') {
    const b = Buffer.from(v, 'utf8');
    return Buffer.concat([head(3, b.length), b]);
  }
  if (v instanceof Uint8Array) return Buffer.concat([head(2, v.length), v]);
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map((x) => encode(x, opts))]);
  if (v instanceof Map) {
    const entries = [...v];
    if (!opts.keepOrder) entries.sort((a, b) => a[0] - b[0]);
    return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, x]) => [encode(k, opts), encode(x, opts)])]);
  }
  throw new Error('cannot encode ' + v);
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

// One item, no trailing bytes. maxDepth counts containers, the top one being 1 (0 for a BUNDLE array).
export function decode(bytes, { bundle = false } = {}) {
  const buf = Buffer.from(bytes);
  let pos = 0;
  const fail = (why) => { throw new DecodeError(why + ' at ' + pos); };
  const need = (n) => { if (pos + n > buf.length) fail('truncated'); };
  function item(depth) {
    need(1);
    const first = buf[pos++];
    const major = first >> 5;
    const info = first & 31;
    if (major >= 6) fail('tag, float or simple value');
    let n = info;
    if (info >= 24) {
      if (info > 26) fail(info === 31 ? 'indefinite length' : '64-bit or reserved head');
      const size = 1 << (info - 24);
      need(size);
      n = buf.readUIntBE(pos, size);
      pos += size;
      if (n < [24, 0x100, 0x10000][info - 24]) fail('not the shortest form');
    }
    if (major === 0) return n;
    if (major === 1) { if (n > 0x7fffffff) fail('negative out of range'); return -1 - n; }
    if (major === 2 || major === 3) {
      need(n);
      const slice = buf.subarray(pos, pos + n);
      pos += n;
      if (major === 2) return Buffer.from(slice);
      try { return utf8.decode(slice); } catch { return fail('bad UTF-8'); }
    }
    const level = depth + 1;
    if (level > 4) fail('too deep');
    if (major === 4) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(item(level));
      return out;
    }
    const map = new Map();
    let last = -1;
    for (let i = 0; i < n; i++) {
      const at = pos;
      need(1);
      if (buf[at] >> 5 !== 0) fail('map key is not an unsigned integer');
      const key = item(level);
      if (key <= last) fail('keys not ascending and unique');
      last = key;
      map.set(key, item(level));
    }
    return map;
  }
  const value = item(bundle ? -1 : 0);
  if (pos !== buf.length) fail('trailing bytes');
  return value;
}
