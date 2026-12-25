import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeLog, summarise } from '../src/core/log.js';
import { fromHex } from '../src/core/bytes.js';
import { createSimBox } from '../src/sim/box.js';
import { createClient } from '../src/link/client.js';
import { pushCharacter, readBox, rollbackBox, decide } from '../src/link/flow.js';
import { T } from '../src/core/frames.js';
import { fromPack } from '../src/model/character.js';
import { addSession, mergeSessions, sessionLines, SESSIONS_KEPT } from '../src/model/session.js';
import { createMemoryStore } from '../src/model/store.js';
import { bytes, json, text, fakeClock, directLink } from './scripted.js';

for (const name of ['example', 'undo-twice']) {
  test(`log/${name} decodes and sums up`, () => {
    const want = json(`log/${name}.json`);
    const log = decodeLog(fromHex(text(`log/${name}.hex`).trim()));
    assert.deepEqual(log, { next: want.next, cid: want.cid, entries: want.entries });
    assert.deepEqual(summarise(log), want.summary);
  });
}

const example = () => decodeLog(fromHex(text('log/example.hex').trim()));

test('gaps, nothing new, a lower next, and an undo whose target is gone', () => {
  const log = example();
  assert.equal(summarise(log, log.next), null);
  assert.equal(summarise(log, 900).damage, 40, 'a lower next: everything is new');
  const ring = { ...log, entries: log.entries.slice(1) };
  const s = summarise(ring, 0);
  assert.equal(s.lost, true);
  assert.equal(s.damage, 40, 'the undo removes the second entry and stops');
  assert.equal(summarise({ next: 0, entries: [] }), null);
  assert.equal(decodeLog(new Uint8Array(4)), null);
});

test('sessions are capped and merged', () => {
  let c = {};
  for (let i = 0; i < 25; i++) c = addSession(c, summarise(example()), i);
  assert.equal(c.sessions.length, SESSIONS_KEPT);
  assert.equal(mergeSessions(c.sessions, c.sessions.slice(3)).length, SESSIONS_KEPT);
  assert.equal(sessionLines(c.sessions[0]).length, 4);
});

/** Mara mid-session on a simulated box, and the same sheet here. */
async function rig(link = {}) {
  const mara = bytes('packs/mara-vale.cbor');
  const clock = fakeClock();
  const box = createSimBox({ active: { packBytes: mara, play: json('play/mid.json') }, window: 60000, carrier: 'ble' });
  const transport = directLink(box, link);
  const client = createClient(transport, { clock });
  const store = createMemoryStore();
  const character = fromPack(json('packs/mara-vale.json'), mara, 0);
  await store.characters.put(character);
  const shared = { client, clock, boxes: store.boxes, getCharacter: (id) => store.characters.get(id), saveCharacter: (c) => store.characters.put(c) };
  const push = async () => clock.run(pushCharacter({ ...shared, character: await store.characters.get(character.id), confirm: () => true }));
  return { box, store, character, push, shared, clock, transport };
}

test('a send and a read add the new events once', async () => {
  const mara = bytes('packs/mara-vale.cbor');
  const clock = fakeClock();
  const box = createSimBox({ active: { packBytes: mara, play: json('play/mid.json') }, window: 60000, carrier: 'ble' });
  const client = createClient(directLink(box), { clock });
  const store = createMemoryStore();
  const character = fromPack(json('packs/mara-vale.json'), mara, 0);
  await store.characters.put(character);
  const shared = { client, clock, boxes: store.boxes, getCharacter: (id) => store.characters.get(id), saveCharacter: (c) => store.characters.put(c) };
  const push = async () => clock.run(pushCharacter({ ...shared, character: await store.characters.get(character.id), confirm: () => true }));

  box.damage(7);
  const first = await push();
  assert.equal(first.session.damage, 7);
  assert.equal((await store.characters.get(character.id)).sessions.length, 1);
  box.openWindow();
  assert.equal((await push()).session, null, 'nothing new');
  box.damage(3);
  box.openWindow();
  const read = await clock.run(readBox(shared));
  assert.equal(read.session.damage, 3);
  assert.equal((await store.characters.get(character.id)).sessions.length, 2);
  assert.equal((await store.boxes.get(0x5eed, character.id)).logNext, 2);
});

test('sending an edited sheet makes no empty session', async () => {
  const { box, store, character, push } = await rig();
  box.damage(7);
  assert.equal((await push()).session.damage, 7);
  const c = await store.characters.get(character.id);
  c.draft.core.ac = 17;
  await store.characters.put(c);
  box.openWindow();
  assert.equal((await push()).session, null);
  box.openWindow();
  assert.equal((await push()).session, null, 'only the new sheet entry is unread');
  assert.equal((await store.characters.get(character.id)).sessions.length, 1);
  assert.equal((await store.boxes.get(0x5eed, character.id)).logNext, 2, 'the position still moves');
});

for (const [name, lose] of [['the SETUP ask', T.SETUP], ['the log read', T.GET]]) {
  test(`a link lost during ${name} still reads the log before sending`, async () => {
    let cut = false;
    const { box, push } = await rig({ onWrite: (f) => (!cut && f[0] === lose ? (cut = true, 'cut') : undefined) });
    box.damage(7);
    const done = await push();
    assert.equal(done.session.damage, 7);
    assert.equal(done.sessionName, 'Mara Vale');
    assert.deepEqual(done.notes, []);
  });
}

test('a log read that loses the link twice is noted and the sheet still goes', async () => {
  const { box, push } = await rig({ onWrite: (f) => (f[0] === T.GET && f[2] === 5 ? 'cut' : undefined) });
  box.damage(7);
  const done = await push();
  assert.equal(done.rev, 7);
  assert.equal(done.session, null);
  assert.deepEqual(done.notes, ['The session log could not be read.']);
});

test('a failed log read does not fail the send', async () => {
  const mara = bytes('packs/mara-vale.cbor');
  const clock = fakeClock();
  const box = createSimBox({ active: { packBytes: mara, play: json('play/mid.json') }, window: 60000, carrier: 'ble' });
  const client = createClient(directLink(box), { clock });
  client.getObject = async () => { throw new Error('broken'); };
  const store = createMemoryStore();
  const done = await clock.run(pushCharacter({
    client, clock, boxes: store.boxes, character: fromPack(json('packs/mara-vale.json'), mara, 0),
    saveCharacter: (c) => store.characters.put(c), confirm: () => true,
  }));
  assert.equal(done.rev, 7);
  assert.equal(done.notes.length, 1);
});

test('a record holding only a log position still counts as never seen', () => {
  const stat = { slots: 1, cid: 'aa', rev: 7, seq: 3 };
  assert.equal(decide({ stat, cid: 'aa', remembered: { logNext: 4 } }).question.kind, 'unseen_sheet');
});

for (const [name, cut] of [['', false], [', even if the link drops under the log read', true]]) {
  test(`bringing back another character reads the log first${name}`, async () => {
    let armed = false;
    const link = { onWrite: (f) => (armed && cut && f[0] === T.GET && f[2] === 5 ? (armed = false, 'cut') : undefined) };
    const r = await rig(link);
    const bram = fromPack(json('packs/bram-thorn.json'), bytes('packs/bram-thorn.cbor'), 0);
    await r.store.characters.put(bram);
    const prompt = (e) => { if (e.type === 'prompt') queueMicrotask(() => r.transport.deliver(r.box.accept())); };
    await r.clock.run(pushCharacter({ ...r.shared, character: bram, confirm: () => true, onEvent: prompt }));
    r.box.damage(3);
    r.box.openWindow();
    armed = true;
    const back = await r.clock.run(rollbackBox({ ...r.shared, onEvent: prompt }));
    assert.equal(back.pack.ident.name, 'Mara Vale');
    const sessions = (await r.store.characters.get(bram.id)).sessions || [];
    assert.equal(sessions.length, cut ? 0 : 1);
  });
}
