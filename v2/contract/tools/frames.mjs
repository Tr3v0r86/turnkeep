// Frame codec (TRANSFER-PROTOCOL.md 2) and the USB serial wrap (1.3).
import { crc32 } from './crc32.mjs';

export const T = {
  HELLO: 0x01, HELLO_ACK: 0x81, BEGIN: 0x02, BEGIN_ACK: 0x82, DATA: 0x03, ACK: 0x83, COMMIT: 0x04, COMMIT_ACK: 0x84,
  ABORT: 0x05, ABORT_ACK: 0x85, STAT: 0x06, STAT_ACK: 0x86, GET: 0x07, ROLLBACK: 0x08, ROLLBACK_ACK: 0x88, BYE: 0x09,
  PROMPT: 0x8a, ERROR: 0x7f,
  PARTY: 0x0b, PARTY_ACK: 0x8b, SETUP: 0x0c, SETUP_ACK: 0x8c,
};
export const E = {
  E_NOT_AUTHORISED: 1, E_BUSY: 2, E_PROTOCOL: 3, E_BAD_FRAME: 4, E_BAD_STATE: 5, E_REV_CONFLICT: 6, E_TOO_LARGE: 7,
  E_LENGTH: 8, E_CRC: 9, E_DECODE: 10, E_PACK_VERSION: 11, E_PACK_INVALID: 12, E_CID_MISMATCH: 13, E_SEQ_CONFLICT: 14,
  E_STORAGE: 15, E_TIMEOUT: 16, E_NO_OBJECT: 17, E_UNSUPPORTED: 18, E_USER_DECLINED: 19, E_LOW_BATTERY: 20,
  E_PROMPT_TIMEOUT: 21,
};

// Body layout: [field, type]. Types: u8, u16, u32, b<n> fixed bytes, rest.
const LAYOUT = {
  HELLO: [['protocol', 'u8'], ['flags', 'u8']],
  HELLO_ACK: [['protocol', 'u8'], ['frame_max', 'u16'], ['obj_max', 'u16'], ['link', 'u8'], ['window_left', 'u8'],
    ['firmware', 'b3'], ['pack_major', 'u8'], ['caps', 'u8'], ['epoch', 'u16']],
  BEGIN: [['object', 'u8'], ['flags', 'u8'], ['length', 'u16'], ['crc32', 'u32'], ['expect_rev', 'u32'], ['base_seq', 'u32']],
  BEGIN_ACK: [['next_offset', 'u16'], ['ack_every', 'u8']],
  DATA: [['offset', 'u16'], ['data', 'rest']],
  ACK: [['next_offset', 'u16'], ['status', 'u8']],
  COMMIT: [],
  COMMIT_ACK: [['rev', 'u32'], ['seq', 'u32'], ['result', 'u8']],
  ABORT: [['mode', 'u8'], ['reason', 'u8']],
  ABORT_ACK: [], STAT: [],
  STAT_ACK: [['slots', 'u8'], ['cid', 'b8'], ['rev', 'u32'], ['seq', 'u32']],
  GET: [['object', 'u8']],
  ROLLBACK: [],
  ROLLBACK_ACK: [['rev', 'u32'], ['seq', 'u32']],
  BYE: [],
  PROMPT: [['reasons', 'u8'], ['seconds', 'u8']],
  ERROR: [['code', 'u8'], ['detail', 'u8']],
  PARTY: [['op', 'u8'], ['key', 'b16']],
  PARTY_ACK: [['state', 'u8'], ['tag', 'u16']],
  SETUP: [['op', 'u8'], ['role', 'u8']],
  SETUP_ACK: [['features', 'u8'], ['role', 'u8'], ['art_crc32', 'u32'], ['log_next', 'u32']],
};
export const NAME = Object.fromEntries(Object.entries(T).map(([n, v]) => [v, n]));
const SIZE = { u8: 1, u16: 2, u32: 4, b3: 3, b8: 8, b16: 16 };

export function encodeFrame(type, txn, f = {}) {
  const parts = [Buffer.from([T[type], txn])];
  for (const [name, kind] of LAYOUT[type]) {
    if (kind === 'rest' || kind[0] === 'b') parts.push(Buffer.from(f[name]));
    else { const b = Buffer.alloc(SIZE[kind]); b.writeUIntLE(f[name], 0, SIZE[kind]); parts.push(b); }
  }
  return Buffer.concat(parts);
}
// Returns { type, txn, ...fields } or { error: 'E_BAD_FRAME', raw type }. Extra trailing bytes are ignored.
export function decodeFrame(buf) {
  const type = NAME[buf[0]];
  const bad = { error: 'E_BAD_FRAME', typeByte: buf[0] || 0, txn: buf.length > 1 ? buf[1] : 0 };
  if (!type || buf.length < 2) return bad;
  const out = { type, txn: buf[1] };
  let pos = 2;
  for (const [name, kind] of LAYOUT[type]) {
    if (kind === 'rest') {
      if (buf.length <= pos) return bad;
      out[name] = buf.subarray(pos);
      pos = buf.length;
      continue;
    }
    const n = SIZE[kind];
    if (pos + n > buf.length) return bad;
    out[name] = kind[0] === 'b' ? buf.subarray(pos, pos + n) : buf.readUIntLE(pos, n);
    pos += n;
  }
  return out;
}

export function cobsEncode(data) {
  const out = [0];
  let at = 0;
  let code = 1;
  for (const b of data) {
    if (b !== 0) { out.push(b); code++; }
    if (b === 0 || code === 255) { out[at] = code; at = out.length; out.push(0); code = 1; }
  }
  out[at] = code;
  return Buffer.from(out);
}
export function cobsDecode(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    const code = data[i++];
    if (code === 0 || i + code - 1 > data.length) return null;
    for (let k = 1; k < code; k++) out.push(data[i++]);
    if (code !== 255 && i < data.length) out.push(0);
  }
  return Buffer.from(out);
}
export function wrap(frame) {
  const c = Buffer.alloc(4);
  c.writeUInt32LE(crc32(frame));
  return Buffer.concat([cobsEncode(Buffer.concat([frame, c])), Buffer.from([0])]);
}
export function unwrapStream(stream) {
  const frames = [];
  let start = 0;
  for (let i = 0; i < stream.length; i++) {
    if (stream[i] !== 0) continue;
    const block = stream.subarray(start, i);
    start = i + 1;
    if (!block.length || block.length > 249) continue;
    const d = cobsDecode(block);
    if (!d || d.length < 6) continue;
    const body = d.subarray(0, d.length - 4);
    if (crc32(body) === d.readUInt32LE(d.length - 4)) frames.push(Buffer.from(body));
  }
  return frames;
}
