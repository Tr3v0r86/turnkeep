import test from 'node:test';
import assert from 'node:assert/strict';
import { normalise, keyFor, tagFor, makeCode } from '../src/core/party.js';
import { toHex, fromHex } from '../src/core/bytes.js';
import { encodeFrame, decodeFrame } from '../src/core/frames.js';
import { createSimBox } from '../src/sim/box.js';
import { createClient } from '../src/link/client.js';
import { setParty, setRole } from '../src/link/flow.js';
import { playerMessage, ProtocolMismatch } from '../src/link/errors.js';
import { json, fakeClock, directLink } from './scripted.js';

function rig({ old = false, window = 60000 } = {}) {
  const clock = fakeClock();
  const box = createSimBox({ window, carrier: 'ble', old });
  const client = createClient(directLink(box), { clock });
  return { clock, box, client, run: (fn, extra) => clock.run(fn({ client, clock, ...extra })) };
}

test('key and tag match the vectors; codes are normalised', async () => {
  for (const v of json('party.json').codes) {
    assert.equal(normalise(v.code), v.normalised);
    const key = await keyFor(v.code);
    assert.equal(toHex(key), v.key);
    assert.equal(tagFor(key), v.tag);
  }
  assert.equal(normalise('ab-12'), null);
  assert.equal(normalise('ABCDEFGHIJKLM'), null);
  assert.match(makeCode(), /^[A-HJ-NP-Z2-9]{6}$/);
});

test('set the code, leave, and the role', async () => {
  const r = rig();
  assert.deepEqual(await r.run(setParty, { code: 'mara-42' }), { tag: 'AE1C' });
  assert.equal(r.box.snapshot().party, true);
  r.box.openWindow();
  assert.deepEqual(await r.run(setParty, { code: null }), { tag: null });
  assert.equal(r.box.snapshot().party, false);
  r.box.openWindow();
  assert.deepEqual(await r.run(setRole, { role: 1 }), { role: 1 });
  assert.equal(r.box.snapshot().role, 1);
});

test('a box without the DM role is not asked to take it', async () => {
  const r = rig();
  const setup = r.client.setup.bind(r.client);
  const ops = [];
  r.client.setup = async (op, role) => { ops.push(op); return { ...(await setup(op, role)), features: 3 }; };
  await assert.rejects(r.run(setRole, { role: 1 }), (e) => e.name === 'E_UNSUPPORTED');
  assert.deepEqual(ops, [0]);
});

test('the journey waits for a closed window', async () => {
  const r = rig({ window: 0 });
  const events = [];
  r.clock.setTimeout(() => r.box.openWindow(), 2500);
  await r.run(setRole, { role: 1, onEvent: (e) => events.push(e.type) });
  assert.ok(events.includes('window_closed'));
});

test('an old box gets a clear message, a short code never connects', async () => {
  await assert.rejects(rig({ old: true }).run(setParty, { code: 'MARA42' }), (e) => /firmware update for parties/.test(playerMessage(e).body));
  await assert.rejects(rig({ old: true }).run(setRole, { role: 1 }), (e) => /firmware update for that/.test(playerMessage(e).body));
  await assert.rejects(rig().run(setParty, { code: 'abc' }), (e) => /6 to 12/.test(playerMessage(e).body));
});

test('a wrong tag is refused', async () => {
  const r = rig();
  r.client.party = async () => ({ state: 1, tag: 1 });
  await assert.rejects(r.run(setParty, { code: 'MARA42' }), ProtocolMismatch);
});

test('PARTY and SETUP frames match the golden bytes', () => {
  const same = (hex, type, fields) => {
    assert.equal(toHex(encodeFrame(type, 0, fields)), hex);
    const got = decodeFrame(fromHex(hex));
    assert.equal(got.type, type);
    for (const [name, value] of Object.entries(fields)) assert.deepEqual(got[name], value, name);
  };
  const key = fromHex(json('party.json').codes[0].key);
  same('0b000000000000000000000000000000000000', 'PARTY', { op: 0, key: new Uint8Array(16) });
  same(`0b0001${toHex(key)}`, 'PARTY', { op: 1, key });
  same('8b00011cae', 'PARTY_ACK', { state: 1, tag: 0xae1c });
  same('0c000101', 'SETUP', { op: 1, role: 1 });
  same('8c0007010000000000000000', 'SETUP_ACK', { features: 7, role: 1, art_crc32: 0, log_next: 0 });
});
