import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePortrait, packPixels, unpackPixels, toBase64, portraitPixels, fileProblem, MAX_FILE_BYTES, ART_SIDE, ART_LEN } from '../src/core/portrait.js';
import { crc32 } from '../src/core/crc32.js';
import { toHex } from '../src/core/bytes.js';
import { cropSquare } from '../src/ui/crop.js';
import { createSimBox } from '../src/sim/box.js';
import { createClient } from '../src/link/client.js';
import { pushCharacter } from '../src/link/flow.js';
import { T } from '../src/core/frames.js';
import { fromPack, duplicateCharacter, replaceCharacter } from '../src/model/character.js';
import { exportJson, parseImport } from '../src/model/files.js';
import { createMemoryStore } from '../src/model/store.js';
import { bytes, json, fakeClock, directLink } from './scripted.js';

const vector = json('portrait/test.json');
const mara = bytes('packs/mara-vale.cbor');
const character = () => fromPack(json('packs/mara-vale.json'), mara, 0);
const hex8 = (b) => crc32(b).toString(16).padStart(8, '0');

/** The test image of the vector, as RGB565 words. */
function testImage() {
  const out = new Uint8Array(ART_SIDE * ART_SIDE * 2);
  const view = new DataView(out.buffer);
  for (let y = 0; y < ART_SIDE; y++) {
    for (let x = 0; x < ART_SIDE; x++) view.setUint16(2 * (y * ART_SIDE + x), ((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2), true);
  }
  return out;
}

test('object 4 bytes and RGB565 packing', () => {
  const full = encodePortrait(vector.cid, packPixels(unpackPixels(testImage())));
  assert.equal(full.length, ART_LEN);
  assert.equal(toHex(full.subarray(0, 16)), vector.head_hex);
  assert.equal(hex8(full), vector.crc32);
  assert.equal(toHex(encodePortrait(vector.cid)), vector.remove.hex);
  assert.deepEqual([...packPixels([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255])], [0, 0xf8, 0xe0, 0x07, 0x1f, 0]);
  assert.equal(portraitPixels(toBase64(testImage())).length, testImage().length);
  assert.equal(portraitPixels('AAAA'), null);
  assert.equal(portraitPixels('!'), null);
});

test('only a picture of a sensible size is opened', () => {
  assert.equal(fileProblem({ type: 'image/jpeg', size: MAX_FILE_BYTES }), null);
  assert.match(fileProblem({ type: 'image/png', size: MAX_FILE_BYTES + 1 }), /over 20 MB/);
  for (const type of ['', 'text/plain', 'image/svg+xml']) assert.match(fileProblem({ type, size: 1 }), /not a picture/);
});

test('crop arithmetic', () => {
  assert.deepEqual(cropSquare(400, 200, 1), { x: 100, y: 0, side: 200, cx: 200, cy: 100 });
  assert.deepEqual(cropSquare(400, 200, 2, 0, 999), { x: 0, y: 100, side: 100, cx: 50, cy: 150 });
  assert.equal(cropSquare(100, 100, 99).side, 12.5);
  assert.equal(cropSquare(100, 100, 0).side, 100);
});

test('backup round trip, a bad portrait is dropped with a note, merging keeps it', () => {
  const a = { ...character(), portrait: toBase64(testImage()), sessions: [{ at: 1, damage: 1, healed: 0, lowest: 1, down: 0, short_rests: 0, long_rests: 0, hp_end: 1, lost: false }] };
  const back = parseImport('x.json', new TextEncoder().encode(exportJson([a])));
  assert.equal(back.characters[0].portrait, a.portrait);
  assert.deepEqual(back.characters[0].sessions, a.sessions);
  const bad = parseImport('x.json', new TextEncoder().encode(exportJson([{ ...a, portrait: 'AAAA' }])));
  assert.equal(bad.characters[0].portrait, undefined);
  assert.equal(bad.notes.length, 1);
  assert.equal(replaceCharacter(a, character()).portrait, a.portrait);
  assert.equal(replaceCharacter(a, { ...character(), portraitRemoved: true }).portrait, undefined);
  assert.equal(duplicateCharacter({ ...a, portraitRemoved: true }, { id: 'ffffffffffffffff', now: 1 }).portraitRemoved, undefined);
});

function rig({ old = false, link = {} } = {}) {
  const clock = fakeClock();
  const box = createSimBox({ window: 60000, carrier: 'ble', old });
  const client = createClient(directLink(box, link), { clock });
  const store = createMemoryStore();
  const events = [];
  const push = (c) => {
    box.openWindow();
    return clock.run(pushCharacter({
      client, clock, character: c, boxes: store.boxes, saveCharacter: (x) => store.characters.put(x),
      confirm: () => true, onEvent: (e) => events.push(e.type),
    }));
  };
  return { clock, box, client, store, events, push };
}

test('the portrait is sent once, left alone by an app without one, and removed only when asked', async () => {
  const r = rig();
  const withArt = { ...character(), portrait: toBase64(testImage()) };
  await r.push(withArt);
  assert.equal(hex8(r.box.snapshot().art), vector.crc32);
  r.events.length = 0;
  await r.push(withArt);
  assert.ok(!r.events.includes('portrait'), 'same picture is not sent again');
  await r.push(character());
  assert.ok(r.box.snapshot().art, 'an app without a portrait leaves it');
  await r.push({ ...character(), portraitRemoved: true });
  assert.equal(r.box.snapshot().art, null);
  assert.equal((await r.store.characters.get(character().id)).portraitRemoved, undefined);
});

test('an old box takes the sheet and says the portrait needs an update', async () => {
  const r = rig({ old: true });
  const done = await r.push({ ...character(), portrait: toBase64(testImage()) });
  assert.equal(done.rev, 7);
  assert.match(done.notes.join(), /firmware update for that/);
});

test('a failed portrait after a good sheet is still a good send', async () => {
  const r = rig();
  const push = r.client.push.bind(r.client);
  r.client.push = (args) => (args.object === 4 ? Promise.reject(new Error('lost')) : push(args));
  const done = await r.push({ ...character(), portrait: toBase64(testImage()) });
  assert.equal(done.rev, 7);
  assert.equal(done.notes.length, 1);
});

test('no portrait: a failed second SETUP says nothing about a portrait', async () => {
  const r = rig();
  const setup = r.client.setup.bind(r.client);
  let asks = 0;
  r.client.setup = (...a) => (++asks === 2 ? Promise.reject(new Error('lost')) : setup(...a));
  const done = await r.push(character());
  assert.equal(asks, 2);
  assert.deepEqual(done.notes, []);
});

test('a box with the portrait feature off says so', async () => {
  const r = rig();
  const setup = r.client.setup.bind(r.client);
  r.client.setup = async (...a) => ({ ...(await setup(...a)), features: 6 });
  const done = await r.push({ ...character(), portrait: toBase64(testImage()) });
  assert.match(done.notes.join(), /cannot show portraits/);
  assert.equal(r.box.snapshot().art, null);
});

test('a link lost under the portrait transfer keeps the send good, and the next send delivers it', async () => {
  let cut = false;
  const r = rig({ link: { onWrite: (f) => (!cut && f[0] === T.BEGIN && f[2] === 4 ? (cut = true, 'cut') : undefined) } });
  const withArt = { ...character(), portrait: toBase64(testImage()) };
  const done = await r.push(withArt);
  assert.ok(cut);
  assert.equal(done.rev, 7);
  if (!r.box.snapshot().art) {
    assert.equal(done.notes.length, 1);
    await r.push(withArt);
  }
  assert.equal(hex8(r.box.snapshot().art), vector.crc32);
});
