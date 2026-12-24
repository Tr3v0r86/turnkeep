// Draws the icons (a die face showing five) and writes the PNGs. No dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { crc32 } from '../src/core/crc32.js';

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) raw.set(pixel((x + 0.5) / size, (y + 0.5) / size), y * (size * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const ORANGE = [154, 74, 18, 255];
const WHITE = [247, 246, 243, 255];
const CLEAR = [0, 0, 0, 0];

/** scale shrinks the die for the maskable safe zone; fill paints the whole square behind it. */
const die = (scale, fill) => (x, y) => {
  const u = (x - 0.5) / scale;
  const v = (y - 0.5) / scale;
  const corner = 0.14;
  const dx = Math.max(Math.abs(u) - (0.46 - corner), 0);
  const dy = Math.max(Math.abs(v) - (0.46 - corner), 0);
  if (Math.hypot(dx, dy) > corner) return fill ? ORANGE : CLEAR;
  const pip = [[-0.22, -0.22], [0.22, -0.22], [0, 0], [-0.22, 0.22], [0.22, 0.22]].some(([a, b]) => Math.hypot(u - a, v - b) < 0.085);
  return pip ? WHITE : ORANGE;
};

mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
for (const [name, size, pixel] of [['icon-192', 192, die(1, false)], ['icon-512', 512, die(1, false)], ['maskable-512', 512, die(0.72, true)]]) {
  writeFileSync(new URL(`../icons/${name}.png`, import.meta.url), png(size, pixel));
}
