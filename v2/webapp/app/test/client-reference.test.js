// The app's client against the contract's own reference device, at both frame sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Device } from '../../../contract/tools/device.mjs';
import { createClient } from '../src/link/client.js';
import { LinkLost } from '../src/link/errors.js';
import { decodePlay, decodeBundle } from '../src/core/pack.js';
import { bytes, json, directLink } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const rev8 = bytes('packs/mara-vale-rev8.cbor');
const bram = bytes('packs/bram-thorn.cbor');
const plain = (b) => new Uint8Array(b);

function adapter(device) {
  return {
    connect: (n) => device.connect(n),
    disconnect: () => device.disconnect(),
    receive: (f) => device.receive(Buffer.from(f)).map(plain),
  };
}

for (const frameMax of [20, 244]) {
  test(`push, resume, switch, rollback and read at frame size ${frameMax}`, async () => {
    const device = new Device();
    const cutAt = frameMax === 20 ? 12 : 4;
    let writes = 0;
    const link = directLink(adapter(device), { frameMax, onWrite: () => (writes++ === cutAt ? 'cut' : undefined) });
    const client = createClient(link);
    const accept = () => queueMicrotask(() => link.deliver(device.promptAccept().map(plain)));
    const start = async () => { await client.open(); await client.hello(); return client.stat(); };

    await start();
    await assert.rejects(client.push({ bytes: mara, expectRev: 0 }), LinkLost);
    await start();
    const offsets = [];
    assert.deepEqual(await client.push({ bytes: mara, expectRev: 0, onProgress: (o) => offsets.push(o) }),
      { rev: 7, seq: 1, unchanged: false });
    assert.ok(offsets[0] > (frameMax - 4), 'it resumed past the start');

    assert.equal((await client.push({ bytes: mara, expectRev: 7 })).unchanged, true);
    assert.equal((await client.push({ bytes: rev8, expectRev: 7 })).rev, 8);
    assert.deepEqual(await client.push({ bytes: bram, expectRev: 8, onPrompt: accept }), { rev: 1, seq: 3, unchanged: false });
    assert.deepEqual(await client.rollback({ onPrompt: accept }), { rev: 8, seq: 4 });

    assert.deepEqual((await client.getObject(1)).bytes, rev8);
    const play = decodePlay((await client.getObject(2)).bytes, json('packs/mara-vale-rev8.json'));
    assert.equal(play.hp, 48);
    assert.equal(decodeBundle((await client.getObject(3)).bytes).pack.rev, 8);
    await client.bye();
  });
}
