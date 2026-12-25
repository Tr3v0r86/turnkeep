import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../src/link/client.js';
import { DeviceError, LinkLost, Cancelled } from '../src/link/errors.js';
import { decodePlay } from '../src/core/pack.js';
import { encodeFrame } from '../src/core/frames.js';
import { fromHex } from '../src/core/bytes.js';
import { decodeLog } from '../src/core/log.js';
import { encodePortrait } from '../src/core/portrait.js';
import { bytes, json, list, fakeClock, scriptedBox } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const rev8 = bytes('packs/mara-vale-rev8.cbor');
const bram = bytes('packs/bram-thorn.cbor');
const keep = { bytes: rev8, expectRev: 7 };
const refused = (name) => (e) => e instanceof DeviceError && e.name === name;

/** Client calls between the opening HELLO, STAT and the closing BYE. */
const STORIES = {
  '01-clean-20': (c) => c.push({ bytes: mara, expectRev: 0 }),
  '02-clean-244': (c) => c.push({ bytes: mara, expectRev: 0 }),
  '03-rejected-chunk': (c) => c.push({ ...keep, hooks: { skipOnce: 48 } }),
  '04-crc-mismatch': async (c) => {
    await assert.rejects(c.push({ ...keep, hooks: { flipByte: 100 } }), refused('E_CRC'));
    await c.stat();
    await c.push(keep);
  },
  '05-revision-conflict': async (c) => {
    await assert.rejects(c.push({ ...keep, expectRev: 6 }), refused('E_REV_CONFLICT'));
    await c.stat();
    await c.push(keep);
  },
  '06-auth-prompt-timeout': async (c) => {
    const prompts = [];
    await assert.rejects(c.push({ ...keep, flags: 1, onPrompt: (r, s) => prompts.push([r, s]) }), refused('E_PROMPT_TIMEOUT'));
    assert.deepEqual(prompts, [[2, 20]]);
    await c.stat();
  },
  '07-auth-window-closed': async (c) => {
    await assert.rejects(c.push(keep), refused('E_NOT_AUTHORISED'));
    await c.hello();
    await c.stat();
    await c.push(keep);
  },
  '08-abort-resume': async (c) => {
    await assert.rejects(c.push({ ...keep, onProgress: (o) => { if (o === 160) c.cancel('suspend'); } }), Cancelled);
    await c.push(keep);
  },
  '09-abort-discard': async (c) => {
    await assert.rejects(c.push({ ...keep, onProgress: (o) => { if (o === 160) c.cancel('discard'); } }), Cancelled);
    await assert.rejects(c.push(keep), LinkLost);
    return 'no bye';
  },
  '10-drop-resume': async (c) => {
    await assert.rejects(c.push(keep), LinkLost);
    await c.open();
    await c.hello();
    await c.stat();
    await c.push(keep);
  },
  '11-identical': async (c) => {
    assert.deepEqual(await c.push({ bytes: mara, expectRev: 7 }), { rev: 7, seq: 23, unchanged: true });
  },
  '12-read-play': async (c) => {
    const read = await c.getObject(2);
    assert.deepEqual(decodePlay(read.bytes, json('packs/mara-vale.json')), json('play/mid.json'));
    assert.equal(read.rev, 7);
    assert.equal(read.seq, 23);
  },
  '13-switch-rollback': async (c) => {
    const prompts = [];
    const onPrompt = (r) => prompts.push(r);
    assert.deepEqual(await c.push({ bytes: bram, expectRev: 7, onPrompt }), { rev: 1, seq: 24, unchanged: false });
    assert.deepEqual(await c.rollback({ onPrompt }), { rev: 7, seq: 25 });
    await c.stat();
    assert.deepEqual(prompts, [1, 16]);
  },
  '14-party': async (c) => {
    await assert.rejects(c.party(0), refused('E_NOT_AUTHORISED'));
    await c.hello();
    await c.stat();
    const key = fromHex(json('party.json').codes[0].key);
    assert.deepEqual(await c.party(0), { state: 0, tag: 0 });
    assert.deepEqual(await c.party(1, key), { state: 1, tag: 0xae1c });
    await c.party(0);
    await c.party(1, key);
    await c.party(2);
    await c.party(0);
    await assert.rejects(c.party(3), refused('E_UNSUPPORTED'));
    await assert.rejects(c.party(1), refused('E_UNSUPPORTED'));
    // PARTY in the middle of a transfer is refused; then the transfer is given up.
    await assert.rejects(c.push({
      ...keep,
      onProgress: (o) => { if (o === 240) { c._write(encodeFrame('PARTY', 0, { op: 0, key: new Uint8Array(16) })); c.cancel('discard'); } },
    }), Cancelled);
  },
  '15-setup': async (c) => {
    assert.deepEqual(await c.setup(0), { features: 7, role: 0, artCrc: 0, logNext: 0 });
    assert.equal((await c.setup(1, 1)).role, 1);
    assert.equal((await c.setup(0)).role, 1);
    assert.equal((await c.setup(1, 0)).role, 0);
    await assert.rejects(c.setup(2, 0), refused('E_UNSUPPORTED'));
    await assert.rejects(c.setup(1, 2), refused('E_UNSUPPORTED'));
  },
  '16-log': async (c) => {
    const empty = (await c.getObject(5)).bytes;
    assert.deepEqual(decodeLog(empty).entries, []);
    await c.push({ bytes: rev8, expectRev: 7 });
    assert.deepEqual(decodeLog((await c.getObject(5)).bytes).entries.map((e) => e.kind), [8]);
    await assert.rejects(c.push({ object: 5, bytes: empty, expectRev: 8 }), refused('E_UNSUPPORTED'));
    await assert.rejects(c.getObject(4), refused('E_UNSUPPORTED'));
  },
  '17-portrait-remove': async (c) => {
    assert.equal((await c.setup(0)).artCrc, 0);
    const remove = (cid) => c.push({ object: 4, bytes: encodePortrait(cid), expectRev: 7 });
    assert.equal((await remove('4d41524156414c45')).unchanged, true);
    assert.equal((await remove('4d41524156414c45')).unchanged, true);
    await assert.rejects(remove('4252414d5448524e'), refused('E_CID_MISMATCH'));
  },
};

test('there is a story for every transcript', () => {
  assert.deepEqual(list('frames/').map((f) => f.replace('.frames', '')), Object.keys(STORIES));
});

for (const [name, story] of Object.entries(STORIES)) {
  test(`client writes exactly the ${name} frames`, async () => {
    const clock = fakeClock();
    const box = scriptedBox(`${name}.frames`, clock);
    const client = createClient(box, { clock });
    const run = async () => {
      await client.open();
      await client.hello();
      await client.stat();
      if ((await story(client)) !== 'no bye') await client.bye();
    };
    try {
      await clock.run(run());
    } finally {
      assert.deepEqual(box.failures, []);
    }
    assert.equal(box.left(), 0, 'frames left over');
  });
}
