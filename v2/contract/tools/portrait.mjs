// Portrait, object 4 (ROUND3-SPEC.md 3.O). The 32 KB test image is a rule, not a stored file.
import { crc32 } from './crc32.mjs';

export const ART_SIDE = 128;
export const ART_REMOVE = 16;
export const ART_LEN = ART_REMOVE + ART_SIDE * ART_SIDE * 2;

export function testPixel(x, y) { return ((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2); }
export function testPixels() {
  const b = Buffer.alloc(ART_SIDE * ART_SIDE * 2);
  for (let y = 0; y < ART_SIDE; y++) {
    for (let x = 0; x < ART_SIDE; x++) b.writeUInt16LE(testPixel(x, y), 2 * (y * ART_SIDE + x));
  }
  return b;
}
// pixels null: the object that removes the portrait.
export function encodePortrait(cid, pixels = null) {
  const h = Buffer.alloc(ART_REMOVE);
  h[0] = 1;
  h[1] = 1; // RGB565, little-endian
  if (pixels) h[2] = h[3] = ART_SIDE;
  h.write(cid, 4, 8, 'hex');
  return pixels ? Buffer.concat([h, pixels]) : h;
}

// ---- vectors/portrait/test.json ----
export function portraitVector() {
  const cid = '4d41524156414c45';
  const hex8 = (b) => crc32(b).toString(16).padStart(8, '0');
  const full = encodePortrait(cid, testPixels());
  const remove = encodePortrait(cid);
  return {
    cid, width: ART_SIDE, height: ART_SIDE, pixel: '((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2)',
    order: 'u16 little-endian, rows from the top, left to right, after the 16 header bytes',
    length: full.length, crc32: hex8(full), head_hex: full.subarray(0, 16).toString('hex'),
    remove: { length: remove.length, crc32: hex8(remove), hex: remove.toString('hex') },
  };
}
