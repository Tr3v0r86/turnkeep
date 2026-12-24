import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimBox } from '../src/sim/box.js';
import { createSimTransport } from '../src/link/sim-transport.js';
import { createClient } from '../src/link/client.js';
import { decide, pushCharacter, readBox, rollbackBox } from '../src/link/flow.js';
import { Cancelled, DeviceError, LinkLost } from '../src/link/errors.js';
import { fromPack } from '../src/model/character.js';
import { createMemoryStore } from '../src/model/store.js';
import { T } from '../src/core/frames.js';
import { bytes, json, fakeClock, directLink } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const mid = () => ({ packBytes: mara, play: json('play/mid.json') });
const character = () => fromPack(json('packs/mara-vale.json'), mara, 0);
const edited = () => { const c = character(); c.draft.core.hp_max = 48; return c; };
const bramCharacter = () => fromPack(json('packs/bram-thorn.json'), bytes('packs/bram-thorn.cbor'), 0);

function rig({ active = mid(), link = {}, frameMax = 20, window = 60000, carrier = 'ble' } = {}) {
  const clock = fakeClock();
  const box = createSimBox({ active, window, carrier });
  const transport = directLink(box, { frameMax, ...link });
  const client = createClient(transport, { clock });
  const store = createMemoryStore();
  const events = [];
  const asked = [];
  const args = (c, extra = {}) => ({
    client, character: c, clock, boxes: store.boxes, saveCharacter: (x) => store.characters.put(x),
    confirm: (q) => { asked.push(q.kind); return true; }, onEvent: (e) => events.push(e), ...extra,
  });
  const push = (c, extra) => clock.run(pushCharacter(args(c, extra)));
  return { clock, box, transport, client, store, events, asked, push, args };
}

test('decide: every kind', () => {
  const stat = { slots: 1, cid: 'aa', rev: 7, seq: 3 };
  assert.deepEqual(decide({ stat: { slots: 0, cid: '', rev: 0, seq: 0 }, cid: 'aa', remembered: null }), { expectRev: 0, question: null });
  assert.equal(decide({ stat, cid: 'bb', remembered: null }).question.kind, 'other_character');
  assert.equal(decide({ stat, cid: 'aa', remembered: null }).question.kind, 'unseen_sheet');
  assert.deepEqual(decide({ stat, cid: 'aa', remembered: { rev: 5 } }).question, { kind: 'rev_moved', boxRev: 7, lastSeen: 5 });
  assert.deepEqual(decide({ stat, cid: 'aa', remembered: { rev: 7 } }), { expectRev: 7, question: null });
});

test('first push, repeat is unchanged, edit keeps damage taken', async () => {
  const r = rig({ active: null });
  const first = await r.push(character());
  assert.deepEqual([first.rev, first.seq, first.unchanged, first.play.hp], [7, 1, false, 40]);
  assert.deepEqual(r.asked, []);
  r.box.openWindow();
  r.box.damage(13);
  const again = await r.push(await r.store.characters.get(character().id));
  assert.equal(again.unchanged, true);
  assert.equal(again.play.hp, 27);
  r.box.openWindow();
  const c = await r.store.characters.get(character().id);
  c.draft.core.hp_max = 48;
  const third = await r.push(c);
  assert.deepEqual([third.rev, third.play.hp], [8, 35]);
  assert.equal((await r.store.characters.get(c.id)).published.rev, 8);
  assert.equal((await r.store.boxes.get(0x5eed, c.id)).rev, 8);
});

for (const [label, make, expectHp] of [['a drop at every frame', edited, 35]]) {
  for (const frameMax of [20, 244]) {
    test(`${label} written, frame size ${frameMax}, still ends correct`, async () => {
      const total = frameMax === 20 ? 36 : 10;
      for (let cut = 0; cut < total; cut++) {
        let n = 0;
        const r = rig({ frameMax, link: { onWrite: () => (n++ === cut ? 'cut' : undefined) } });
        // Cuts during the very first HELLO and STAT surface as LinkLost: the player taps again.
        let done;
        try {
          done = await r.push(make());
        } catch (e) {
          assert.ok(e instanceof LinkLost, `cut ${cut}: ${e.stack}`);
          assert.ok(cut < 2, `cut ${cut} was not recovered`);
          continue;
        }
        assert.equal(done.rev, 8, `cut ${cut}`);
        assert.equal(r.box.snapshot().active.pack.rev, 8, `cut ${cut}`);
        assert.equal(r.box.snapshot().active.play.hp, expectHp, `cut ${cut}`);
      }
    });
  }
}

test('reply lost after COMMIT: the app sees it landed and does not push twice', async () => {
  let cut = true;
  const r = rig({ link: { onReply: (f) => (f[0] === T.COMMIT_ACK && cut ? (cut = false, 'cut') : undefined) } });
  const done = await r.push(edited());
  assert.equal(done.rev, 8);
  assert.equal(r.box.snapshot().active.play.seq, 24);
  assert.equal(r.transport.written.filter((f) => f[0] === T.BEGIN).length, 1);
});

test('three failed reconnects give up', async () => {
  let dead = false;
  const r = rig({ link: {
    onWrite: (f) => (f[0] === T.DATA && !dead ? (dead = true, 'cut') : undefined),
    onOpen: () => { if (dead) throw new Error('out of range'); },
  } });
  await assert.rejects(r.push(edited()), LinkLost);
  assert.equal(r.events.filter((e) => e.type === 'reconnecting').length, 3);
  assert.equal(r.box.snapshot().active.pack.rev, 7);
});

test('closed window (USB): waits, says so, then pushes', async () => {
  const r = rig({ window: 0, carrier: 'usb', frameMax: 244 });
  r.clock.setTimeout(() => r.box.openWindow(), 3500);
  const done = await r.push(edited());
  assert.equal(done.rev, 8);
  assert.ok(r.events.some((e) => e.type === 'window_closed'));
});

test('cancel while waiting for the window', async () => {
  const r = rig({ window: 0, carrier: 'usb' });
  const signal = { aborted: false };
  r.clock.setTimeout(() => { signal.aborted = true; }, 2500);
  await assert.rejects(r.push(edited(), { signal }), Cancelled);
});

test('other character asks here and on the box; accept, then decline', async () => {
  const r = rig({ frameMax: 244 });
  const p = r.push(bramCharacter(), { onEvent: (e) => { if (e.type === 'prompt') queueMicrotask(() => r.transport.deliver(r.box.accept())); } });
  assert.equal((await p).rev, 1);
  assert.deepEqual(r.asked, ['other_character']);
  assert.equal(r.box.snapshot().rollback.pack.ident.name, 'Mara Vale');

  r.box.openWindow(); // the push ended with BYE, so the player repeats the gesture
  const back = await r.clock.run(rollbackBox({ ...r.args(null), onEvent: (e) => { if (e.type === 'prompt') queueMicrotask(() => r.transport.deliver(r.box.accept())); } }));
  assert.equal(back.pack.ident.name, 'Mara Vale');
  assert.equal(back.play.hp, 27);

  const d = rig({ frameMax: 244 });
  await assert.rejects(d.push(bramCharacter(), { onEvent: (e) => { if (e.type === 'prompt') queueMicrotask(() => d.transport.deliver(d.box.decline())); } }),
    (e) => e instanceof DeviceError && e.name === 'E_USER_DECLINED');
  assert.equal(d.box.snapshot().active.pack.ident.name, 'Mara Vale');
});

test('saying no in the app writes nothing', async () => {
  const r = rig();
  await assert.rejects(r.push(edited(), { confirm: () => false }), Cancelled);
  assert.ok(!r.transport.written.some((f) => f[0] === T.BEGIN));
  assert.equal(r.box.snapshot().link, 0, 'BYE closes the window');
});

test('start fresh resets HP and asks on the box', async () => {
  const r = rig({ frameMax: 244 });
  let prompts = 0;
  const done = await r.push(character(), { reset: true, onEvent: (e) => { if (e.type === 'prompt') { prompts++; queueMicrotask(() => r.transport.deliver(r.box.accept())); } } });
  assert.equal(prompts, 1, 'the box asked');
  assert.equal(done.play.hp, 40);
});

test('the box moves on between STAT and BEGIN: ask again and go above its revision', async () => {
  const r = rig({ frameMax: 244 });
  // Another device pushes revision 8 while this one is asking its question.
  const confirm = async (q) => {
    r.asked.push(q.kind);
    if (r.asked.length > 1) return true;
    const other = rig({ frameMax: 244 });
    r.box.disconnect();
    const t2 = directLink(r.box, { frameMax: 244 });
    const c2 = createClient(t2, { clock: other.clock });
    await c2.open(); await c2.hello();
    await c2.push({ bytes: bytes('packs/mara-vale-rev8.cbor'), expectRev: 7 });
    r.box.disconnect(); r.box.openWindow(); r.box.connect(244);
    await r.client.hello();
    return true;
  };
  const c = character();
  c.draft.core.hp_max = 44;
  const done = await r.push(c, { confirm });
  assert.deepEqual(r.asked, ['unseen_sheet', 'newer_sheet'], 'asked again after the box moved');
  assert.equal(done.rev, 9);
});

test('read back', async () => {
  const r = rig();
  const got = await r.clock.run(readBox(r.args(null)));
  assert.equal(got.play.hp, 27);
  assert.equal(got.pack.ident.name, 'Mara Vale');
  assert.equal(got.epoch, 0x5eed);
  await assert.rejects(rig({ active: null }).clock.run(readBox(rig({ active: null }).args(null))), DeviceError);
});

test('through the simulator transport: full push, and a drop at 20 bytes resumes', async () => {
  const clock = fakeClock();
  const box = createSimBox({ window: 60000 });
  const transport = createSimTransport(box, { clock, latencyMs: 40, frameMax: 20 });
  const client = createClient(transport, { clock });
  const store = createMemoryStore();
  let dropped = false;
  const done = await clock.run(pushCharacter({
    client, clock, boxes: store.boxes, character: character(), saveCharacter: (c) => store.characters.put(c), confirm: () => true,
    onEvent: (e) => { if (e.type === 'sending' && e.offset >= 160 && !dropped) { dropped = true; transport.drop(); } },
  }), 40);
  assert.ok(dropped);
  assert.equal(done.rev, 7);
});
