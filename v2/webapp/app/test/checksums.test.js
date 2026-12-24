import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from '../src/core/crc32.js';
import { wrap, Unwrapper } from '../src/core/cobs.js';
import { fromHex, toHex } from '../src/core/bytes.js';
import { json } from './scripted.js';

const sums = json('checksums.json');

test('CRC32 vectors', () => {
  assert.equal(sums.crc32.length, 4);
  for (const v of sums.crc32) assert.equal(crc32(fromHex(v.input_hex)).toString(16).padStart(8, '0'), v.crc32, v.id);
});

test('serial wrap vectors', () => {
  for (const v of sums.serial) {
    assert.equal(toHex(wrap(fromHex(v.frame_hex))), v.wire_hex, v.id);
    assert.deepEqual(new Unwrapper().push(fromHex(v.wire_hex)).map(toHex), [v.frame_hex], v.id);
  }
});

test('serial streams, whole and one byte at a time', () => {
  for (const v of sums.serial_streams) {
    assert.deepEqual(new Unwrapper().push(fromHex(v.wire_hex)).map(toHex), v.frames_hex, v.id);
    const u = new Unwrapper();
    const got = [...fromHex(v.wire_hex)].flatMap((b) => u.push(Uint8Array.of(b)));
    assert.deepEqual(got.map(toHex), v.frames_hex, v.id);
  }
});

test('an over-long block is dropped and the stream recovers', () => {
  const u = new Unwrapper();
  u.push(new Uint8Array(400).fill(7));
  u.push(Uint8Array.of(0));
  assert.equal(u.push(wrap(Uint8Array.of(9, 0))).length, 1);
});
