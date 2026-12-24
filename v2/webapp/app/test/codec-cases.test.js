import test from 'node:test';
import assert from 'node:assert/strict';
import { decodePack, decodePlay, decodeBundle, PackError } from '../src/core/pack.js';
import { fromHex } from '../src/core/bytes.js';
import { json } from './scripted.js';

const mara = json('packs/mara-vale.json');
const cases = json('codec-cases.json');

test(`all ${cases.length} codec cases give the stated result and detail`, () => {
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  assert.ok(cases.length >= 44);
  const wrong = [];
  for (const c of cases) {
    let expect = 'ok';
    let detail = null;
    try {
      const b = fromHex(c.hex);
      if (c.object === 'pack') decodePack(b);
      else if (c.object === 'play') decodePlay(b, mara);
      else decodeBundle(b);
    } catch (e) {
      if (!(e instanceof PackError)) throw e;
      expect = e.code;
      detail = e.detail;
    }
    if (expect !== c.expect || detail !== c.detail) wrong.push(`${c.id}: got ${expect} ${detail}, want ${c.expect} ${c.detail}`);
  }
  assert.deepEqual(wrong, []);
});
