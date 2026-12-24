import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePack, decodePack, encodePlay, decodePlay, encodeBundle, decodeBundle } from '../src/core/pack.js';
import { toHex, fromHex } from '../src/core/bytes.js';
import { crc32 } from '../src/core/crc32.js';
import { MARA } from '../src/model/examples.js';
import { bytes, json, text, list } from './scripted.js';

const packs = list('packs/').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const plays = list('play/').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

test('all four packs are byte identical and decode back', () => {
  assert.equal(packs.length, 4);
  for (const name of packs) {
    const source = json(`packs/${name}.json`);
    const encoded = encodePack(source);
    assert.equal(toHex(encoded), text(`packs/${name}.hex`).trim(), name);
    assert.deepEqual(encoded, bytes(`packs/${name}.cbor`), name);
    assert.deepEqual(decodePack(encoded), source, name);
  }
});

test('reference sizes and CRCs', () => {
  const ref = { 'mara-vale': [392, '079cc3ce'], 'mara-vale-rev8': [392, 'e27d94ed'], 'bram-thorn': [301, 'c5b7a346'] };
  for (const [name, [size, crc]] of Object.entries(ref)) {
    const b = bytes(`packs/${name}.cbor`);
    assert.equal(b.length, size);
    assert.equal(crc32(b).toString(16).padStart(8, '0'), crc);
  }
  assert.equal(bytes('packs/worst-ascii.cbor').length, 1242);
});

test('the built-in example is the contract Mara Vale', () => {
  assert.equal(toHex(encodePack(MARA)), text('packs/mara-vale.hex').trim());
});

const packFor = (play) => json(play.cid === MARA.cid ? `packs/${play.pack_rev === 8 ? 'mara-vale-rev8' : 'mara-vale'}.json` : 'packs/bram-thorn.json');

test('every play state is byte identical and decodes back', () => {
  assert.ok(plays.length >= 9);
  for (const name of plays) {
    const source = json(`play/${name}.json`);
    const encoded = encodePlay(source);
    assert.equal(toHex(encoded), text(`play/${name}.hex`).trim(), name);
    assert.deepEqual(encoded, bytes(`play/${name}.cbor`), name);
    assert.deepEqual(decodePlay(encoded, packFor(source)), source, name);
  }
});

test('bundle', () => {
  const b = encodeBundle(bytes('packs/mara-vale.cbor'), bytes('play/mid.cbor'));
  assert.equal(toHex(b), text('play/bundle-mara-mid.hex').trim());
  const out = decodeBundle(b);
  assert.deepEqual(out.packBytes, bytes('packs/mara-vale.cbor'));
  assert.deepEqual(out.play, json('play/mid.json'));
  assert.deepEqual(out.pack, json('packs/mara-vale.json'));
  assert.equal(toHex(fromHex(toHex(b))), toHex(b));
});
