// One test per client rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimBox } from '../src/sim/box.js';
import { createClient } from '../src/link/client.js';
import { DeviceError, LinkLost, ReplyTimeout, Cancelled, ProtocolMismatch, playerMessage } from '../src/link/errors.js';
import { encodeFrame, E, T } from '../src/core/frames.js';
import { toHex } from '../src/core/bytes.js';
import { bytes, json, fakeClock, directLink } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const rev8 = bytes('packs/mara-vale-rev8.cbor');
const mid = () => ({ packBytes: mara, play: json('play/mid.json') });

async function setup(linkOptions = {}, frameMax = 20) {
  const clock = fakeClock();
  const box = createSimBox({ active: mid(), window: 60000, carrier: 'ble' });
  const link = directLink(box, { frameMax, ...linkOptions });
  const client = createClient(link, { clock });
  await client.open();
  await client.hello();
  return { clock, box, link, client };
}
const types = (link) => link.written.map((f) => f[0]);

test('one operation at a time', async () => {
  const { client } = await setup();
  const first = client.stat();
  await assert.rejects(client.stat(), /another operation/);
  await first;
});

test('stray frames and other transfers are ignored', async () => {
  const { client, link } = await setup();
  const write = link.write.bind(link);
  link.write = async (f) => {
    link.onFrame(encodeFrame('ERROR', 77, { code: E.E_BUSY }));
    link.onFrame(Uint8Array.of(0x55));
    return write(f);
  };
  assert.equal((await client.push({ bytes: rev8, expectRev: 7 })).rev, 8);
});

test('a lost reply is asked for once more with identical bytes, then gives up', async () => {
  let lose = 1;
  const once = await setup({ onReply: (f) => (f[0] === T.STAT_ACK && lose-- > 0 ? 'drop' : undefined) });
  await once.clock.run(once.client.stat());
  const sent = once.link.written.filter((f) => f[0] === T.STAT).map(toHex);
  assert.equal(sent.length, 2);
  assert.equal(sent[0], sent[1]);

  const never = await setup({ onReply: (f) => (f[0] === T.STAT_ACK ? 'drop' : undefined) });
  await assert.rejects(never.clock.run(never.client.stat()), (e) => e instanceof ReplyTimeout && e.stage === 'stat');
});

test('a lost COMMIT reply is recovered by repeating COMMIT; a second silence times out', async () => {
  let lose = 1;
  const once = await setup({ onReply: (f) => (f[0] === T.COMMIT_ACK && lose-- > 0 ? 'drop' : undefined) });
  assert.equal((await once.clock.run(once.client.push({ bytes: rev8, expectRev: 7 }))).rev, 8);
  assert.equal(types(once.link).filter((t) => t === T.COMMIT).length, 2);

  const never = await setup({ onReply: (f) => (f[0] === T.COMMIT_ACK ? 'drop' : undefined) });
  await assert.rejects(never.clock.run(never.client.push({ bytes: rev8, expectRev: 7 })),
    (e) => e instanceof ReplyTimeout && e.stage === 'commit' && /Check the box/.test(playerMessage(e).body));
});

test('a silent ACK rewinds twice, then suspends', async () => {
  const s = await setup({ onReply: (f) => (f[0] === T.ACK ? 'drop' : undefined) });
  await assert.rejects(s.clock.run(s.client.push({ bytes: rev8, expectRev: 7 })), (e) => e instanceof ReplyTimeout && e.stage === 'data');
  const data = s.link.written.filter((f) => f[0] === T.DATA);
  assert.equal(data.filter((f) => f[2] === 0 && f[3] === 0).length, 3);
  assert.equal(s.link.written.at(-1)[0], T.ABORT);
  assert.equal(s.link.written.at(-1)[2], 1);
});

test('a lost chunk is rewound after the device rejects the next one', async () => {
  let dropped = false;
  const s = await setup({ onWrite: (f) => (f[0] === T.DATA && f[2] === 32 && !dropped ? (dropped = true, 'drop') : undefined) });
  assert.equal((await s.clock.run(s.client.push({ bytes: rev8, expectRev: 7 }))).rev, 8);
});

test('ack_every 0 and an offset beyond what was sent are refused', async () => {
  const zero = await setup();
  const orig = zero.link.onFrame;
  zero.link.onFrame = (f) => orig(f[0] === T.BEGIN_ACK ? encodeFrame('BEGIN_ACK', f[1], { next_offset: 0, ack_every: 0 }) : f);
  await assert.rejects(zero.client.push({ bytes: rev8, expectRev: 7 }), ProtocolMismatch);

  const far = await setup();
  const o2 = far.link.onFrame;
  far.link.onFrame = (f) => o2(f[0] === T.ACK ? encodeFrame('ACK', f[1], { next_offset: 9000, status: 0 }) : f);
  await assert.rejects(far.client.push({ bytes: rev8, expectRev: 7 }), ProtocolMismatch);
});

test('cancel while the box is prompting aborts and keeps the old character', async () => {
  const s = await setup({}, 244);
  await assert.rejects(s.client.push({ bytes: rev8, expectRev: 7, flags: 1, onPrompt: () => queueMicrotask(() => s.client.cancel()) }), Cancelled);
  assert.equal(s.box.snapshot().prompt, null);
  assert.equal(s.box.snapshot().active.pack.rev, 7);
});

test('if COMMIT_ACK beats the cancel, the push succeeded', async () => {
  const s = await setup({}, 244);
  s.link.onReply = null;
  const orig = s.link.write.bind(s.link);
  s.link.write = async (f) => {
    if (f[0] === T.COMMIT) s.client.cancel();
    return orig(f);
  };
  assert.equal((await s.client.push({ bytes: rev8, expectRev: 7 })).rev, 8);
});

test('getObject retries once on a bad CRC', async () => {
  let spoil = 1;
  const s = await setup({}, 244);
  const orig = s.link.onFrame;
  s.link.onFrame = (f) => {
    if (f[0] === T.DATA && spoil-- > 0) { const g = f.slice(); g[10] ^= 1; return orig(g); }
    return orig(f);
  };
  assert.deepEqual((await s.client.getObject(1)).bytes, mara);
  assert.equal(types(s.link).filter((t) => t === T.GET).length, 2);
});

test('after txn 255 the client sends HELLO first', async () => {
  const s = await setup({}, 244);
  s.client.txn = 255;
  s.link.written.length = 0;
  await s.client.getObject(2);
  assert.equal(s.link.written[0][0], T.HELLO);
  assert.equal(s.link.written[1][1], 1);
});

test('a dead link is LinkLost, and every error has plain words', async () => {
  const s = await setup();
  s.link.cut();
  await assert.rejects(s.client.stat(), LinkLost);
  await s.client.open();
  await s.client.hello();
  assert.equal((await s.client.stat()).rev, 7);
  for (let code = 1; code <= 21; code++) {
    const m = playerMessage(new DeviceError(code, 1));
    assert.ok(m.title && m.body && m.title !== 'Device error', `code ${code}`);
  }
  assert.match(playerMessage(new DeviceError(99)).body, /99/);
  assert.match(playerMessage(new DeviceError(9)).body, /still there/);
});

test('a box speaking another protocol is named', async () => {
  const s = await setup();
  const orig = s.link.onFrame;
  s.link.onFrame = (f) => { const g = f.slice(); if (g[0] === T.HELLO_ACK) g[2] = 3; orig(g); };
  await assert.rejects(s.client.hello(), ProtocolMismatch);
});
