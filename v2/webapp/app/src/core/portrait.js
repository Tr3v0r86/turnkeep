// @ts-check
// Portrait, object 4 (ROUND3-SPEC.md 3.O): 128 x 128 RGB565. The app keeps only the pixel bytes, as base64.
import { concat, fromHex } from './bytes.js';

export const ART_SIDE = 128;
export const PIXEL_BYTES = ART_SIDE * ART_SIDE * 2;
export const ART_LEN = 16 + PIXEL_BYTES;
export const ART_REMOVE = 16;

export const MAX_FILE_BYTES = 20_000_000;

/** Why this file is not taken as a picture, or null. SVG is left out: it is a document, not a photo. */
export function fileProblem(/** @type {{type:string, size:number}} */ file) {
  if (!/^image\/(?!svg)/.test(file.type)) return 'That file is not a picture.';
  if (file.size > MAX_FILE_BYTES) return 'That picture is over 20 MB. Choose a smaller one.';
  return null;
}

/** pixels null: the object that removes the portrait. @param {string} cid @param {Uint8Array|null} [pixels] */
export function encodePortrait(cid, pixels = null) {
  const side = pixels ? ART_SIDE : 0;
  return concat([1, 1, side, side], fromHex(cid), [0, 0, 0, 0], pixels || []);
}

/** RGBA from a canvas to u16 little-endian, red in the top 5 bits. @param {ArrayLike<number>} rgba */
export function packPixels(rgba) {
  const out = new Uint8Array(rgba.length / 2);
  for (let i = 0, o = 0; i < rgba.length; i += 4, o += 2) {
    const v = ((rgba[i] >> 3) << 11) | ((rgba[i + 1] >> 2) << 5) | (rgba[i + 2] >> 3);
    out[o] = v & 255;
    out[o + 1] = v >> 8;
  }
  return out;
}

/** The other way, opaque. @param {Uint8Array} pixels */
export function unpackPixels(pixels) {
  const out = new Uint8ClampedArray(pixels.length * 2);
  for (let i = 0, o = 0; i < pixels.length; i += 2, o += 4) {
    const v = pixels[i] | (pixels[i + 1] << 8);
    const r = v >> 11;
    const g = (v >> 5) & 63;
    const b = v & 31;
    out.set([(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2), 255], o);
  }
  return out;
}

export function toBase64(/** @type {Uint8Array} */ u8) {
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s);
}

/** @param {any} text @returns {Uint8Array|null} the pixels, or null if this is not a whole portrait */
export function portraitPixels(text) {
  if (typeof text !== 'string') return null;
  try {
    const u8 = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    return u8.length === PIXEL_BYTES ? u8 : null;
  } catch {
    return null;
  }
}
