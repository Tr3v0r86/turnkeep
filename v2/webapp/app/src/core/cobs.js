// @ts-check
// USB serial wrap (protocol 1.3): COBS(frame + CRC32 LE) then one 0x00.
import { concat } from './bytes.js';
import { crc32 } from './crc32.js';

/** @param {Uint8Array} data */
function cobsEncode(data) {
  const out = [0];
  let at = 0;
  let code = 1;
  for (const b of data) {
    if (b !== 0) { out.push(b); code++; }
    if (b === 0 || code === 255) { out[at] = code; at = out.length; out.push(0); code = 1; }
  }
  out[at] = code;
  return out;
}

/** @param {number[]} data @returns {Uint8Array|null} */
function cobsDecode(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    const code = data[i++];
    if (code === 0 || i + code - 1 > data.length) return null;
    for (let k = 1; k < code; k++) out.push(data[i++]);
    if (code !== 255 && i < data.length) out.push(0);
  }
  return Uint8Array.from(out);
}

/** @param {Uint8Array} frame */
export function wrap(frame) {
  const c = crc32(frame);
  const tail = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];
  return concat(cobsEncode(concat(frame, tail)), [0]);
}

/** Streaming unwrap. Bad blocks are dropped silently. */
export class Unwrapper {
  constructor() {
    /** @type {number[]} */
    this.block = [];
    this.over = false;
  }

  /** @param {Uint8Array} u8 @returns {Uint8Array[]} frames completed by these bytes */
  push(u8) {
    const frames = [];
    for (const b of u8) {
      if (b !== 0) {
        if (this.block.length >= 249) this.over = true;
        else this.block.push(b);
        continue;
      }
      const block = this.block;
      const over = this.over;
      this.block = [];
      this.over = false;
      if (over || !block.length) continue;
      const d = cobsDecode(block);
      if (!d || d.length < 6) continue;
      const body = d.slice(0, d.length - 4);
      const t = d.subarray(d.length - 4);
      if (crc32(body) === (t[0] | (t[1] << 8) | (t[2] << 16) | (t[3] << 24)) >>> 0) frames.push(body);
    }
    return frames;
  }
}
