// One test or more for each behavioural defect found in review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimBox } from '../src/sim/box.js';
import { createClient } from '../src/link/client.js';
import { decide, pushCharacter, readBox, rollbackBox } from '../src/link/flow.js';
import { createBleTransport } from '../src/link/ble.js';
import { createSimTransport } from '../src/link/sim-transport.js';
import { playerMessage, KEPT, Cancelled, LinkLost, ProtocolMismatch } from '../src/link/errors.js';
import { fromPack, toPack, mintPack, replaceCharacter, duplicateCharacter, textChanges, Unfinished } from '../src/model/character.js';
import { exportJson, parseImport } from '../src/model/files.js';
import { createMemoryStore } from '../src/model/store.js';
import { encodePack, decodePack } from '../src/core/pack.js';
import { T } from '../src/core/frames.js';
import { bytes, json, fakeClock, directLink } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const mid = () => ({ packBytes: mara, play: json('play/mid.json') });
const character = () => fromPack(json('packs/mara-vale.json'), mara, 0);
const edited = () => { const c = character(); c.draft.core.hp_max = 48; return c; };

function rig({ active = mid(), link = {}, frameMax = 244, window = 60000, carrier = 'ble' } = {}) {
  const clock = fakeClock();
  const box = createSimBox({ active, window, carrier });
  const transport = directLink(box, { frameMax, ...link });
  const client = createClient(transport, { clock });
  const store = createMemoryStore();
  const events = [];
  const asked = [];
  const accept = (e) => { if (e.type === 'prompt') queueMicrotask(() => transport.deliver(box.accept())); };
  const args = (c, extra = {}) => ({
    client, character: c, clock, boxes: store.boxes,
    saveCharacter: (x) => store.characters.put(x), getCharacter: (id) => store.characters.get(id),
    confirm: (q) => { asked.push(q.kind); return true; }, onEvent: (e) => { events.push(e); accept(e); }, ...extra,
  });
  const push = (c, extra) => clock.run(pushCharacter(args(c, extra)));
  const failure = (p) => p.then(() => assert.fail('should have failed'), (e) => e);
  return { clock, box, transport, client, store, events, asked, accept, push, args, failure };
}

/** The box holds a sheet another device pushed: revision 12, AC 20, max HP 55. */
function newerBox() {
  const pack = json('packs/mara-vale.json');
  const packBytes = encodePack({ ...pack, rev: 12, core: { ...pack.core, hp_max: 55, ac: 20 } });
  return rig({ active: { packBytes, play: { ...json('play/mid.json'), pack_rev: 12 } } });
}

test('1: a box revision above the sheet here asks, even when it is the remembered one', () => {
  const stat = { slots: 1, cid: 'aa', rev: 12, seq: 3 };
  assert.deepEqual(decide({ stat, cid: 'aa', remembered: { rev: 12 }, sheetRev: 7 }).question, { kind: 'newer_sheet', boxRev: 12, lastSeen: 7 });
  assert.equal(decide({ stat, cid: 'aa', remembered: { rev: 12 }, sheetRev: 12 }).question, null);
});

test('1: read then push asks before replacing a newer sheet, and No keeps it', async () => {
  const r = newerBox();
  const mine = character();
  await r.store.characters.put(mine);
  await r.clock.run(readBox(r.args(null)));
  assert.equal(await r.store.boxes.get(0x5eed, mine.id), null, 'other bytes do not count as seen');
  assert.equal((await r.store.characters.get(mine.id)).maxRev, 12);
  r.box.openWindow();
  await assert.rejects(r.push(await r.store.characters.get(mine.id), { confirm: (q) => { r.asked.push(q.kind); return false; } }), Cancelled);
  assert.deepEqual(r.asked, ['newer_sheet']);
  assert.equal(r.box.snapshot().active.pack.core.ac, 20);
  r.box.openWindow();
  const done = await r.push(await r.store.characters.get(mine.id));
  assert.equal(done.rev, 13);
});

test('1: rollback then push asks', async () => {
  const r = rig();
  await r.push(edited());
  r.box.openWindow();
  await r.clock.run(rollbackBox(r.args(null)));
  r.box.openWindow();
  r.asked.length = 0;
  await r.push(await r.store.characters.get(character().id));
  assert.equal(r.asked.length, 1, 'asked before undoing the rollback');
});

function pendingDevice() {
  const device = {
    name: 'T', disconnects: 0, addEventListener() {}, removeEventListener() {},
    gatt: { connected: false, connect: () => new Promise(() => {}), disconnect() { device.disconnects++; } },
  };
  return device;
}

test('2: cancel while Bluetooth is connecting ends the journey and disconnects', async () => {
  const clock = fakeClock();
  const device = pendingDevice();
  const client = createClient(createBleTransport(device, { clock }), { clock });
  const store = createMemoryStore();
  const signal = { aborted: false };
  clock.setTimeout(() => { signal.aborted = true; client.cancel('discard'); }, 1000);
  await assert.rejects(clock.run(pushCharacter({
    client, clock, signal, boxes: store.boxes, character: character(), saveCharacter: () => {}, confirm: () => true,
  })), Cancelled);
  assert.ok(device.disconnects >= 1);
});

test('2: a connect that never settles times out after 20 s', async () => {
  const clock = fakeClock();
  const device = pendingDevice();
  const client = createClient(createBleTransport(device, { clock }), { clock });
  await assert.rejects(clock.run(client.open()), LinkLost);
  assert.equal(clock.now(), 20000);
  assert.ok(device.disconnects >= 1);
});

test('2: cancel while a reconnect is opening', async () => {
  let cut = false;
  const clock = fakeClock();
  const box = createSimBox({ active: mid(), window: 60000, carrier: 'ble' });
  const transport = createSimTransport(box, { clock, frameMax: 20 });
  const client = createClient(transport, { clock });
  const store = createMemoryStore();
  const signal = { aborted: false };
  await assert.rejects(clock.run(pushCharacter({
    client, clock, signal, boxes: store.boxes, character: edited(), saveCharacter: () => {}, confirm: () => true,
    onEvent: (e) => {
      if (e.type === 'sending' && e.offset >= 160 && !cut) { cut = true; transport.drop(); box.closeWindow(); }
      if (e.type === 'reconnecting') clock.setTimeout(() => { signal.aborted = true; client.cancel('discard'); }, 1000);
    },
  }), 100), Cancelled);
});

test('3: a lost ROLLBACK reply is settled by STAT', async () => {
  let cut = true;
  const r = rig({ link: { onReply: (f) => (f[0] === T.ROLLBACK_ACK && cut ? (cut = false, 'cut') : undefined) } });
  await r.push(edited());
  r.box.openWindow();
  const back = await r.clock.run(rollbackBox(r.args(null)));
  assert.equal(back.rev, 7);
  assert.equal(r.box.snapshot().active.pack.rev, 7);
  assert.equal(r.transport.written.filter((f) => f[0] === T.ROLLBACK).length, 1, 'never repeated');
});

test('3: a lost ROLLBACK reply with the box out of reach never claims nothing changed', async () => {
  let dead = false;
  const r = rig({ link: {
    onReply: (f) => (f[0] === T.ROLLBACK_ACK ? (dead = true, 'cut') : undefined),
    onOpen: () => { if (dead) throw new Error('out of range'); },
  } });
  await r.push(edited());
  r.box.openWindow();
  const e = await r.failure(r.clock.run(rollbackBox(r.args(null))));
  assert.equal(e.outcomeUnknown, true);
  const m = playerMessage(e);
  assert.ok(!m.body.includes(KEPT));
  assert.equal(m.retry, false, 'a second rollback would undo the first');
});

test('3: a link lost during the rollback prompt is reported as not done', async () => {
  const r = rig();
  await r.push(edited());
  r.box.openWindow();
  const e = await r.failure(r.clock.run(rollbackBox(r.args(null, { onEvent: (x) => { if (x.type === 'prompt') queueMicrotask(() => r.transport.cut()); } }))));
  assert.ok(!e.outcomeUnknown);
  assert.equal(r.box.snapshot().active.pack.rev, 8);
});

test('3: cancel plus a lost COMMIT reply stays "unknown"', async () => {
  const signal = { aborted: false };
  const r = rig({ link: { onReply: (f) => (f[0] === T.COMMIT_ACK ? (signal.aborted = true, 'cut') : undefined) } });
  const e = await r.failure(r.push(edited(), { signal }));
  assert.equal(r.box.snapshot().active.pack.rev, 8);
  assert.equal(e.outcomeUnknown, true);
  assert.ok(!playerMessage(e).body.includes(KEPT));
});

test('4: a moved seq alone does not prove a lost push landed', async () => {
  let lost = false;
  const r = rig();
  const e = await r.push(character(), {
    reset: true,
    onEvent: (x) => {
      if (x.type !== 'prompt') return;
      if (lost) return r.accept(x);
      lost = true;
      // The box commits a pending number at BEGIN, then the link drops during the prompt.
      queueMicrotask(() => {
        r.transport.cut();
        r.box.connect(244);
        r.box.damage(3);
        r.box.disconnect();
      });
    },
  });
  assert.equal(e.rev, 7);
  assert.equal(r.box.snapshot().active.play.hp, 40, 'pushed again and reset');
  assert.equal(r.transport.written.filter((f) => f[0] === T.BEGIN).length, 2);
});

test('5: replacing with an older copy still mints above the highest known revision', () => {
  const here = { ...character(), published: { rev: 9, hex: '00' } };
  const older = parseImport('a.tkpack', mara).characters[0];
  older.draft.core.ac = 19;
  const merged = replaceCharacter(here, older);
  assert.equal(merged.maxRev, 9);
  assert.equal(mintPack(merged).rev, 10);
  assert.equal(mintPack(replaceCharacter(here, parseImport('a.tkpack', mara).characters[0])).rev, 10, 'unchanged bytes too');
  assert.equal(duplicateCharacter(merged, { id: '0000000000000001', now: 0 }).maxRev, undefined);
  const restored = parseImport('b.json', new TextEncoder().encode(exportJson([merged]))).characters[0];
  assert.equal(restored.maxRev, 9);
});

test('8: a backup keeps the typed text and the last play state', () => {
  const c = character();
  c.draft.ident.name = 'Zo\u00eb';
  c.lastPlay = { play: json('play/mid.json'), epoch: 0x5eed, readAt: 5 };
  const back = parseImport('x.json', new TextEncoder().encode(exportJson([c]))).characters[0];
  assert.equal(back.draft.ident.name, 'Zo\u00eb');
  assert.equal(back.lastPlay.play.hp, 27);
  assert.deepEqual(textChanges(back.draft), ['"Zo\u00eb" becomes "Zoe"']);
});

test('8: a draft that does not match its pack is ignored', () => {
  const file = JSON.parse(exportJson([character()]));
  file.characters[0].draft.core.ac = 3;
  const back = parseImport('x.json', new TextEncoder().encode(JSON.stringify(file))).characters[0];
  assert.equal(back.draft.core.ac, 18);
});

test('9: a partial app block keeps the values in the file and never reuses ids', () => {
  const pack = json('packs/mara-vale.json');
  pack.core.pp = 20;
  pack.core.init = 9;
  const file = { format: 'turnkeep-backup', version: 1, characters: [{ pack, app: {} }] };
  const c = parseImport('x.json', new TextEncoder().encode(JSON.stringify(file))).characters[0];
  const built = toPack(c, 7).pack;
  assert.deepEqual([built.core.pp, built.core.init, built.cast.dc], [20, 9, 13]);
  assert.equal(c.app.nextResId, 3);
  file.characters[0].app = { nextResId: 1 };
  assert.equal(parseImport('x.json', new TextEncoder().encode(JSON.stringify(file))).characters[0].app.nextResId, 3);
});

test('10: an unreadable number is an issue, not a blank', () => {
  const c = character();
  c.draft.core.ac = NaN;
  assert.deepEqual(toPack(c, 7).issues.map((i) => i.path), ['core.ac']);
});

test('11: the last revision number gives a plain message', () => {
  const c = character();
  c.published = { rev: 0xffffffff, hex: '00' };
  assert.throws(() => mintPack(c), (e) => e instanceof Unfinished && /every revision number/.test(e.message));
});

test('12: a frame size outside 20 to 244 is refused', async () => {
  for (const size of [4, 19, 245]) {
    const clock = fakeClock();
    const box = createSimBox({ active: mid(), window: 60000, carrier: 'ble' });
    const link = directLink(box);
    const client = createClient(link, { clock });
    await client.open();
    const real = box.receive;
    link.write = async (frame) => {
      const out = real(frame).map((f) => { const g = f.slice(); if (g[0] === T.HELLO_ACK) { g[3] = size & 255; g[4] = size >> 8; } return g; });
      await null;
      for (const f of out) link.onFrame(f);
    };
    await assert.rejects(clock.run(client.hello()), ProtocolMismatch, String(size));
  }
});

test('14: the simulated box takes no damage while receiving or prompting', async () => {
  const r = rig();
  let during;
  await r.push(character(), {
    reset: true,
    onEvent: (e) => {
      if (e.type === 'sending' && e.offset > 0 && !during) { r.box.damage(5); during = r.box.snapshot().active.play.hp; }
      if (e.type === 'prompt') { r.box.damage(5); assert.equal(r.box.snapshot().active.play.hp, 27); r.accept(e); }
    },
  });
  assert.equal(during, 27);
});
