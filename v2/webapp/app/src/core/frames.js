// @ts-check
// Frame codec (protocol section 2). All integers little-endian.
import { concat } from './bytes.js';

export const T = Object.freeze({
  HELLO: 0x01, HELLO_ACK: 0x81, BEGIN: 0x02, BEGIN_ACK: 0x82, DATA: 0x03, ACK: 0x83, COMMIT: 0x04, COMMIT_ACK: 0x84,
  ABORT: 0x05, ABORT_ACK: 0x85, STAT: 0x06, STAT_ACK: 0x86, GET: 0x07, ROLLBACK: 0x08, ROLLBACK_ACK: 0x88, BYE: 0x09,
  PROMPT: 0x8a, ERROR: 0x7f,
  PARTY: 0x0b, PARTY_ACK: 0x8b, SETUP: 0x0c, SETUP_ACK: 0x8c,
});

export const E = Object.freeze({
  E_NOT_AUTHORISED: 1, E_BUSY: 2, E_PROTOCOL: 3, E_BAD_FRAME: 4, E_BAD_STATE: 5, E_REV_CONFLICT: 6, E_TOO_LARGE: 7,
  E_LENGTH: 8, E_CRC: 9, E_DECODE: 10, E_PACK_VERSION: 11, E_PACK_INVALID: 12, E_CID_MISMATCH: 13, E_SEQ_CONFLICT: 14,
  E_STORAGE: 15, E_TIMEOUT: 16, E_NO_OBJECT: 17, E_UNSUPPORTED: 18, E_USER_DECLINED: 19, E_LOW_BATTERY: 20,
  E_PROMPT_TIMEOUT: 21,
});

export const ERROR_NAME = Object.freeze(Object.fromEntries(Object.entries(E).map(([n, v]) => [v, n])));
const NAME = Object.fromEntries(Object.entries(T).map(([n, v]) => [v, n]));

/** Body layout: [field, type]. b<n> is fixed bytes, rest is 1 or more bytes to the end. */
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
  ABORT_ACK: [],
  STAT: [],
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
const SIZE = { u8: 1, u16: 2, u32: 4, b3: 3, b8: 8, b16: 16 };

/** @param {keyof typeof T} type @param {number} txn @param {Record<string, any>} [fields] */
export function encodeFrame(type, txn, fields = {}) {
  /** @type {(Uint8Array|number[])[]} */
  const parts = [[T[type], txn]];
  for (const [name, kind] of LAYOUT[type]) {
    if (kind === 'rest' || kind[0] === 'b') parts.push(fields[name]);
    else {
      let v = fields[name] || 0;
      const b = [];
      for (let i = 0; i < SIZE[kind]; i++) { b.push(v % 256); v = Math.floor(v / 256); }
      parts.push(b);
    }
  }
  return concat(...parts);
}

/**
 * @param {Uint8Array} u8
 * @returns {any} {type, txn, ...fields} or {error:'E_BAD_FRAME', typeByte, txn}. Extra trailing bytes are ignored.
 */
export function decodeFrame(u8) {
  const type = NAME[u8[0]];
  const bad = { error: 'E_BAD_FRAME', typeByte: u8[0] || 0, txn: u8.length > 1 ? u8[1] : 0 };
  if (!type || u8.length < 2) return bad;
  /** @type {any} */
  const out = { type, txn: u8[1] };
  let pos = 2;
  for (const [name, kind] of LAYOUT[type]) {
    if (kind === 'rest') {
      if (u8.length <= pos) return bad;
      out[name] = u8.slice(pos);
      pos = u8.length;
      continue;
    }
    const n = SIZE[kind];
    if (pos + n > u8.length) return bad;
    if (kind[0] === 'b') out[name] = u8.slice(pos, pos + n);
    else {
      let v = 0;
      for (let i = n - 1; i >= 0; i--) v = v * 256 + u8[pos + i];
      out[name] = v;
    }
    pos += n;
  }
  return out;
}
