import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../src/link/client.js';
import { DeviceError, LinkLost, Cancelled } from '../src/link/errors.js';
import { decodePlay } from '../src/core/pack.js';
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
