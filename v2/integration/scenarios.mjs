// End to end: the web app's model, journeys and transports against the firmware core in the simulator.
// The scenarios are stories that run in order; each depends on the ones before it in the same story.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newCharacter, addResource, addQuick, toPack } from '../webapp/app/src/model/character.js';
import { createMemoryStore } from '../webapp/app/src/model/store.js';
import { pushCharacter, readBox, rollbackBox, setParty, setRole } from '../webapp/app/src/link/flow.js';
import { encodePortrait, packPixels, toBase64 } from '../webapp/app/src/core/portrait.js';
import { playerMessage } from '../webapp/app/src/link/errors.js';
import { decodePack, decodePlay, fullPlay } from '../webapp/app/src/core/pack.js';
import { rest, arithmetic, reconcile } from '../webapp/app/src/core/rules.js';
import { crc32 } from '../webapp/app/src/core/crc32.js';
import { decodeFrame, E } from '../webapp/app/src/core/frames.js';
import { RULES_2024 } from '../webapp/app/src/core/rules.js';
import { SERVICE, RX, TX } from '../webapp/app/src/link/ble.js';
import { World, ROOT, BUILD, EXE, WANT } from './lib/world.mjs';
import { fakeBle, fakeSerial, toHex } from './lib/links.mjs';

const contract = (name) => JSON.parse(readFileSync(join(ROOT, 'v2', 'contract', 'vectors', 'packs', name + '.json'), 'utf8'));

/** The firmware's decoder, not the app's. */
function firmwareDecode(bytes) {
  const r = spawnSync(join(BUILD, 'vec' + EXE), [], { input: 'pack ' + toHex(bytes) + '\n', encoding: 'utf8' });
  const got = JSON.parse(r.stdout.trim());
  assert.equal(got.expect, 'ok', 'firmware refuses the pack');
  return got.json;
}

/** Type a character into the app the way the editor does: a new record, then its fields. */
function build(source) {
  const c = newCharacter({ id: source.cid, now: 1 });
  const d = c.draft;
  Object.assign(d.ident, source.ident);
  d.rules = { ...RULES_2024 };
  Object.assign(d.core, source.core);
  d.abil = [...source.abil];
  d.saves = [...source.saves];
  d.save_prof = source.save_prof;
  d.cast.dc = source.cast.dc;
  d.cast.atk = source.cast.atk;
  source.cast.slots.forEach((n, i) => { d.cast.slots[i] = n; });
  c.app.auto = { prof: false, init: false, pp: false, hd_mod: false, dc: false, atk: false, saves: [false, false, false, false, false, false] };
  for (const [, label, max, sr, lr] of source.res) {
    const row = addResource(c);
    [row[1], row[2], row[3], row[4]] = [label, max, sr, lr];
  }
  d.hd = source.hd.map((e) => [...e]);
  for (const [, kind, label, detail, flags] of source.quick) {
    const row = addQuick(c);
    [row[1], row[2], row[3], row[4]] = [kind, label, detail, flags || 0];
  }
  return c;
}

const MARA = contract('mara-vale');
const BRAM = contract('bram-thorn');

export async function runScenarios(report) {
  const world = new World();
  const store = createMemoryStore();
  let ble = null;
  const questions = [];
  const events = [];
  const save = (c) => store.characters.put(c);

  /** One connection's worth of fake radio. */
  function radio(mtu = 247) {
    ble?.detach();
    ble = fakeBle(world, { mtu });
    return ble;
  }

  /** A push through the app's own journey. */
  async function push(id, { answer = true, reset = false, into = store, onEvent } = {}) {
    const character = await into.characters.get(id);
    return world.run(pushCharacter({
      client: ble.client(), character, boxes: into.boxes, reset, clock: world.clock,
      saveCharacter: (c) => into.characters.put(c),
      confirm: (q) => { questions.push(q); return answer; },
      onEvent: (e) => { events.push(e); onEvent?.(e); },
    }));
  }

  /** Press a button on the box a while after the app is told to look at it. */
  const onPrompt = (sides, ms) => async (e) => {
    if (e.type !== 'prompt') return;
    await world.queuePress(sides, ms, 600);
  };

  async function read() {
    return world.run(readBox({
      client: ble.client(), boxes: store.boxes, getCharacter: (cid) => store.characters.get(cid), saveCharacter: save, clock: world.clock,
    }));
  }

  /** The play state on the box, decoded by the app's decoder from the firmware's bytes. */
  async function boxPlay() {
    const s = await world.state();
    const pack = decodePack(await activeBytes(s));
    return { s, pack, play: fullPlay(decodePlay(Buffer.from(s.play_hex, 'hex'), pack)) };
  }

  // The pack bytes now on the box, known to be so because their CRC matches what the box reports.
  const known = new Map();
  const remember = (bytes) => known.set(crc32(bytes).toString(16).padStart(8, '0'), Uint8Array.from(bytes));
  async function activeBytes(s) {
    const bytes = known.get(s.pack_crc);
    assert.ok(bytes, `the box holds bytes nobody here published (crc ${s.pack_crc})`);
    return bytes;
  }
  const published = async (id, into = store) => {
    const c = await into.characters.get(id);
    const bytes = Uint8Array.from(Buffer.from(c.published.hex, 'hex'));
    remember(bytes);
    return bytes;
  };
  /** Field by field: what the firmware decodes from the active bytes against what the app holds. */
  async function cardEquals(source) {
    const s = await world.state();
    const bytes = await activeBytes(s);
    assert.equal(bytes.length, s.pack_len);
    const got = firmwareDecode(bytes);
    for (const key of new Set([...Object.keys(source), ...Object.keys(got)])) {
      if (key === 'rev') continue;
      assert.deepStrictEqual(got[key], source[key], `field ${key}`);
    }
    return got.rev;
  }

  const mark = () => world.trace.length;
  const frames = (from, dir) => world.trace.slice(from).filter((x) => x.dir === dir).map((x) => decodeFrame(Buffer.from(x.hex, 'hex')));
  const errorsSince = (from) => frames(from, '<').filter((f) => f.type === 'ERROR').map((f) => f.code);

  async function editMara(change) {
    const c = await store.characters.get(MARA.cid);
    change(c.draft);
    await save(c);
  }

  const S = [];
  const scenario = (name, fn) => S.push({ name, fn });

  scenario('UUIDs, name and frame size agree between ble.js and ble.c', async () => {
    const c = readFileSync(join(ROOT, 'firmware', 'boards', 'tdisplay-s3-v2', 'main', 'ble.c'), 'utf8');
    const bytes = /#define TK_UUID\(n\) BLE_UUID128_INIT\(([^)]*)\)/s.exec(c)[1].replace(/\\/g, '').split(',').map((x) => x.trim());
    const uuid = (n) => {
      const h = bytes.map((b) => (b === 'n' ? n : parseInt(b, 16))).reverse().map((b) => b.toString(16).padStart(2, '0')).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    };
    assert.deepEqual([uuid(1), uuid(2), uuid(3)], [SERVICE, RX, TX]);
    assert.ok(c.includes('ble_att_set_preferred_mtu(247)'));
  });

  scenario('create Mara Vale with the web app model and encoder', async () => {
    const c = build(MARA);
    const { pack, issues } = toPack(c, MARA.rev);
    assert.deepEqual(issues, []);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(pack)), MARA);
    await save(c);
  });

  scenario('empty box: first push over Bluetooth (MTU 247), no prompt, card equals the source', async () => {
    await world.start();
    let s = await world.state();
    assert.equal(s.screen, 'empty');
    assert.ok(s.want & WANT.ADVERTISE, 'an empty box advertises by itself');
    radio();
    const done = await push(MARA.cid);
    assert.equal(done.rev, 1);
    assert.equal(done.unchanged, false);
    assert.equal(questions.length, 0);
    assert.ok(!events.some((e) => e.type === 'prompt'));
    await published(MARA.cid);
    s = await world.state();
    assert.deepEqual([s.screen, s.rev, s.hp, s.temp, s.window_ms], ['hp', 1, 40, 0, 0]);
    await cardEquals(MARA);
    const t = await world.texts();
    for (const want of ['MARA VALE', '40', 'of 40', '18', '13']) {
      assert.ok(t.some((x) => x.toUpperCase() === want.toUpperCase()), `screen shows ${want}: ${JSON.stringify(t)}`);
    }
  });

  scenario('closed window: the app cannot connect, the box is untouched', async () => {
    radio();
    const before = await world.state();
    assert.equal(before.want & WANT.ADVERTISE, 0);
    await assert.rejects(push(MARA.cid), (e) => e.name === 'LinkLost' && /did not connect/.test(e.message));
    assert.equal((await world.state()).seq, before.seq);
  });

  scenario('authorise on the box while the app waits: gesture opens the window, read-back matches', async () => {
    radio();
    // The chooser is up first, then the player does the gesture (protocol 4.1).
    // The box has dimmed by now: the first press only wakes it (and takes no damage).
    assert.equal((await world.state()).dim, true);
    const hp = (await world.state()).hp;
    await world.press('L', 100);
    assert.equal((await world.state()).hp, hp);
    let step = 0;
    const gesture = async () => {
      if (step === 0) { await world.queuePress('LR', 1300, 2000); step = 1; }
      else if (step === 1 && (await world.state()).view === 'rest') { await world.queuePress('LR', 1300, 800); step = 2; }
    };
    world.hooks.add(gesture);
    let got;
    try {
      got = await read();
    } finally {
      world.hooks.delete(gesture);
    }
    assert.equal(step, 2);
    assert.equal(toHex(got.packBytes), toHex(await published(MARA.cid)));
    assert.equal(crc32(got.packBytes).toString(16).padStart(8, '0'), (await world.state()).pack_crc);
    await cardEquals(MARA);
  });

  scenario('an open window that nobody uses closes after 60 s', async () => {
    await world.openWindow();
    assert.ok((await world.state()).window_ms > 58000);
    await world.wait(61000);
    const s = await world.state();
    assert.deepEqual([s.window_ms, s.screen, s.want & WANT.ADVERTISE], [0, 'hp', 0]);
    radio();
    await assert.rejects(push(MARA.cid), (e) => e.name === 'LinkLost');
  });

  // ---- play on the box ----
  const expectPlay = async (want) => {
    const { s, play } = await boxPlay();
    const got = { hp: play.hp, temp: play.temp, slot: play.slots_spent[0], wind: play.res_spent[1] || 0,
      surge: play.res_spent[2] || 0, hd: play.hd_spent[10] || 0, death: play.death };
    assert.deepStrictEqual(got, { ...got, ...want });
    return s;
  };
  const taps = async (side, n) => { for (let i = 0; i < n; i++) await world.press(side, 100); };
  const commit = () => world.wait(1500);
  /** The same action through the app's rules must give the firmware's state (seq aside). */
  const asApp = async (action, before) => {
    const after = await boxPlay();
    const expect = fullPlay(action(after.pack, before));
    const strip = (p) => ({ ...p, seq: 0 });
    assert.deepStrictEqual(strip(after.play), strip(expect), 'firmware and web app rules agree');
  };

  scenario('play: take 7 damage, heal 5 (button events)', async () => {
    await world.wake();
    let before = (await boxPlay()).play;
    await taps('L', 7);
    assert.deepEqual((await world.state()).pending, { target: 'DAMAGE', n: 7 });
    await commit();
    await expectPlay({ hp: 33 });
    await asApp((pack, p) => arithmetic(pack, p, 'damage', 7), before);
    before = (await boxPlay()).play;
    await taps('R', 5);
    assert.deepEqual((await world.state()).pending, { target: 'HEAL', n: 5 });
    await commit();
    await expectPlay({ hp: 38 });
    await asApp((pack, p) => arithmetic(pack, p, 'heal', 5), before);
  });

  scenario('play: spend a slot, both resources and a hit die on the pools page', async () => {
    await world.wait(6000); // past the undo window, so "both" means pools
    await world.press('LR', 100);
    assert.deepEqual([(await world.state()).view, (await world.state()).row], ['pools', 0]);
    await world.press('L', 100);
    await expectPlay({ slot: 1 });
    for (let row = 1; row <= 3; row++) {
      await world.press('LR', 100);
      await world.press('L', 100);
    }
    await expectPlay({ hp: 38, slot: 1, wind: 1, surge: 1, hd: 1 });
    await world.press('LR', 100); // UNDO row
    await world.press('LR', 100); // back to HP
    assert.equal((await world.state()).view, 'hp');
  });

  scenario('play: short rest', async () => {
    const before = (await boxPlay()).play;
    await world.press('LR', 1300);
    assert.equal((await world.state()).view, 'rest');
    await world.wait(500);
    await world.press('L', 100);
    await expectPlay({ hp: 38, slot: 1, wind: 0, surge: 0, hd: 1 });
    await asApp((pack, p) => rest(pack, p, 'short'), before);
  });

  scenario('play: long rest', async () => {
    await world.wait(3000);
    const before = (await boxPlay()).play;
    await world.press('LR', 1300);
    await world.wait(500);
    await world.press('R', 100);
    await expectPlay({ hp: 40, temp: 0, slot: 0, wind: 0, surge: 0, hd: 0 });
    await asApp((pack, p) => rest(pack, p, 'long'), before);
  });

  scenario('play: drop to 0 and death saves to stable, then heal up', async () => {
    await world.wait(3000);
    await world.press('L', 6000); // a hold stops at HP plus temporary HP
    await commit();
    await expectPlay({ hp: 0, death: [0, 0] });
    assert.ok((await world.texts()).includes('DOWN'));
    await world.wait(2000); // past the drop lockout
    await world.press('L', 100);
    await commit();
    await expectPlay({ death: [0, 1] });
    await world.press('R', 100);
    await commit();
    await expectPlay({ death: [1, 1] });
    await taps('R', 2);
    await commit();
    await expectPlay({ hp: 0, death: [3, 1] });
    assert.ok((await world.texts()).includes('STABLE'));
    await world.press('R', 100);
    await commit();
    await expectPlay({ hp: 1, death: [0, 0] });
  });

  // ---- pushes over play ----
  /** Mid-session state the later pushes must keep. */
  async function midSession() {
    await world.wait(6000);
    await world.wake();
    await world.press('R', 100); // hp 1 to 2
    await commit();
    await world.press('LR', 1300);
    await world.wait(500);
    await world.press('R', 100); // long rest, a clean sheet
    await world.wait(3000);
    await taps('L', 7);
    await commit();
    await world.wait(6000);
    await world.press('LR', 100);
    await world.press('L', 100); // one slot
    await world.press('L', 100); // two slots
    await world.wait(11000);
    await expectPlay({ hp: 33, slot: 2 });
  }

  scenario('edited card with the expected revision: play state is kept (max HP 40 to 48)', async () => {
    await midSession();
    const before = await boxPlay();
    await editMara((d) => { d.core.hp_max = 48; });
    await world.openWindow();
    radio();
    const q = questions.length;
    const from = mark();
    events.length = 0;
    const done = await push(MARA.cid);
    assert.equal(questions.length, q, 'no question: the box holds what this browser last sent');
    assert.ok(!events.some((e) => e.type === 'prompt'), 'a safe keep push does not ask on the box');
    const begin = frames(from, '>').find((f) => f.type === 'BEGIN');
    assert.equal(begin.expect_rev, before.s.rev);
    assert.equal(done.rev, before.s.rev + 1);
    await published(MARA.cid);
    const after = await boxPlay();
    assert.equal(after.play.hp, 41);
    assert.equal(after.play.slots_spent[0], 2);
    const want = fullPlay(reconcile(before.pack, before.play, after.pack).state);
    assert.deepStrictEqual({ ...after.play, seq: 0 }, { ...want, seq: 0 });
    assert.ok(after.play.seq > before.play.seq);
    assert.equal(done.play.hp, 41, 'the app read the kept play state back');
    await cardEquals({ ...MARA, core: { ...MARA.core, hp_max: 48 } });
  });

  scenario('lossy edit (1 slot, 2 spent): the box asks, decline keeps, accept applies', async () => {
    const before = await boxPlay();
    await editMara((d) => { d.cast.slots[0] = 1; });
    await world.openWindow();
    radio();
    events.length = 0;
    let err;
    await push(MARA.cid, { onEvent: onPrompt('L', 100) }).catch((e) => { err = e; });
    assert.equal(err?.code, E.E_USER_DECLINED);
    assert.equal(events.find((e) => e.type === 'prompt').reasons, 4);
    assert.equal(playerMessage(err).title, 'Declined on the box');
    let s = await world.state();
    assert.deepEqual([s.rev, s.pack_crc, s.play_hex], [before.s.rev, before.s.pack_crc, before.s.play_hex]);
    assert.equal(s.screen, 'link', 'declined: back on LINK (4.1)');
    radio();
    events.length = 0;
    await world.openWindow();
    await published(MARA.cid); // the bytes about to be accepted
    const done = await push(MARA.cid, { onEvent: onPrompt('R', 1100) });
    await published(MARA.cid);
    s = await world.state();
    assert.equal(s.rev, done.rev);
    assert.deepEqual([s.slots_spent, s.hp], [[1], 41]);
  });

  scenario('stale revision refused at BEGIN by the box, reported by the app', async () => {
    const before = await world.state();
    await world.openWindow();
    radio();
    const bytes = await published(MARA.cid);
    const client = ble.client();
    const from = mark();
    let err;
    await world.run((async () => {
      await client.open();
      await client.hello();
      await client.stat();
      await client.push({ bytes, expectRev: before.rev - 1 }).catch((e) => { err = e; });
      await client.bye();
      await client.close();
    })());
    assert.equal(err?.code, E.E_REV_CONFLICT);
    assert.equal(playerMessage(err).title, 'The box has a different revision');
    assert.equal(frames(from, '>').filter((f) => f.type === 'DATA').length, 0, 'refused before any data');
    const s = await world.state();
    assert.deepEqual([s.rev, s.play_hex], [before.rev, before.play_hex]);
  });

  scenario('box changed between STAT and BEGIN: the app asks again and sends above it', async () => {
    const before = await world.state();
    await editMara((d) => { d.core.ac = 19; });
    await world.openWindow();
    radio();
    let lied = false;
    // The first STAT_ACK shows the revision before last, as if another phone pushed right after it.
    ble.faults.notify = (frame) => {
      if (frame[0] !== 0x86 || lied) return frame;
      lied = true;
      const copy = Buffer.from(frame);
      copy.writeUInt32LE(before.rev - 1, 11);
      return copy;
    };
    const q = questions.length;
    const from = mark();
    const done = await push(MARA.cid);
    await published(MARA.cid);
    assert.ok(errorsSince(from).includes(E.E_REV_CONFLICT), 'the box answered E_REV_CONFLICT');
    assert.equal(questions.length, q + 2, 'asked about the moved revision, then again after the refusal');
    assert.ok(done.rev > before.rev);
    assert.equal((await world.state()).rev, done.rev);
  });

  scenario('a second browser with an older sheet is asked first; "no" changes nothing', async () => {
    const stale = createMemoryStore();
    const old = build(MARA);
    old.published = { rev: 1, hex: toHex(known.values().next().value) };
    await stale.characters.put(old);
    const before = await world.state();
    await world.openWindow();
    radio();
    await assert.rejects(push(MARA.cid, { into: stale, answer: false }), (e) => e.name === 'Cancelled');
    assert.deepEqual([questions.at(-1).kind, questions.at(-1).boxRev], ['newer_sheet', before.rev]);
    const s = await world.state();
    assert.deepEqual([s.rev, s.play_hex, s.pack_crc], [before.rev, before.play_hex, before.pack_crc]);
    await world.wait(1000);
  });

  scenario('corrupted chunk in transit (20 byte frames): E_CRC, one retry, card arrives intact', async () => {
    await editMara((d) => { d.core.speed = 35; });
    await world.wait(61000); // any window left over is gone
    await world.openWindow();
    radio(23);
    ble.faults.write = (frame, { dataCount }) => {
      if (frame[0] !== 0x03 || dataCount !== 3) return frame;
      const copy = Buffer.from(frame);
      copy[5] ^= 0x40;
      return copy;
    };
    const from = mark();
    const done = await push(MARA.cid);
    await published(MARA.cid);
    assert.deepEqual(errorsSince(from), [E.E_CRC]);
    assert.equal(frames(from, '>').filter((f) => f.type === 'BEGIN').length, 2);
    assert.equal((await world.state()).rev, done.rev);
    await cardEquals({ ...MARA, core: { ...MARA.core, hp_max: 48, ac: 19, speed: 35 }, cast: { ...MARA.cast, slots: [1] } });
  });

  scenario('lost chunk (20 byte frames): ACK status 1, the app rewinds, no second BEGIN', async () => {
    await editMara((d) => { d.core.speed = 30; });
    await world.openWindow();
    radio(23);
    ble.faults.write = (frame, { dataCount }) => (frame[0] === 0x03 && dataCount === 4 ? null : frame);
    const from = mark();
    const done = await push(MARA.cid);
    await published(MARA.cid);
    assert.ok(frames(from, '<').some((f) => f.type === 'ACK' && f.status === 1));
    assert.deepEqual(errorsSince(from), []);
    assert.equal(frames(from, '>').filter((f) => f.type === 'BEGIN').length, 1);
    assert.equal((await world.state()).rev, done.rev);
  });

  scenario('link dropped mid-transfer (20 byte frames): reconnect and resume at the accepted offset', async () => {
    await editMara((d) => { d.core.ac = 18; });
    await world.openWindow();
    radio(23);
    let receiving = null;
    ble.faults.write = (frame, { dataCount }) => (frame[0] === 0x03 && dataCount === 11 ? 'drop' : frame);
    const from = mark();
    events.length = 0;
    const done = await push(MARA.cid, {
      onEvent: (e) => { if (e.type === 'reconnecting') receiving = world.state(); },
    });
    await published(MARA.cid);
    assert.ok(events.some((e) => e.type === 'reconnecting'));
    assert.equal((await receiving).rev, done.rev - 1, 'nothing activated while the link was down');
    const acks = frames(from, '<').filter((f) => f.type === 'BEGIN_ACK');
    assert.equal(acks.length, 2);
    assert.equal(acks[0].next_offset, 0);
    assert.equal(acks[1].next_offset, 160, 'the ten chunks already accepted are not sent again');
    const sent = frames(from, '>').filter((f) => f.type === 'DATA').reduce((n, f) => n + f.data.length, 0);
    assert.equal(sent, (await published(MARA.cid)).length);
    assert.equal((await world.state()).rev, done.rev);
  });

  scenario('a prompt nobody answers: E_PROMPT_TIMEOUT after 20 s, the old card stays', async () => {
    const before = await world.state();
    await world.openWindow();
    radio();
    events.length = 0;
    const from = world.now;
    let err;
    await push(MARA.cid, { reset: true }).catch((e) => { err = e; });
    assert.equal(err?.code, E.E_PROMPT_TIMEOUT);
    assert.ok(world.now - from >= 20000);
    assert.equal(events.find((e) => e.type === 'prompt').seconds, 20);
    assert.equal(playerMessage(err).title, 'Nobody answered on the box');
    const s = await world.state();
    // Protocol 4.1: the window is still open, so the box is back on LINK.
    assert.deepEqual([s.rev, s.play_hex, s.screen], [before.rev, before.play_hex, 'link']);
    assert.ok(s.window_ms > 0);
    assert.ok((await world.texts()).includes('PUSH FAILED'));
  });

  scenario('last reply lost: the box has the card, the app says "Check the box", the next push recovers', async () => {
    const before = await world.state();
    await editMara((d) => { d.core.speed = 25; });
    await world.wait(61000);
    await world.openWindow();
    radio();
    // The link dies on the COMMIT_ACK. A successful COMMIT then closes the window (protocol 4.1).
    ble.faults.notify = (frame) => {
      if (frame[0] !== 0x84) return frame;
      ble.drop();
      return null;
    };
    let err;
    await push(MARA.cid).catch((e) => { err = e; });
    await published(MARA.cid);
    assert.equal(err?.outcomeUnknown, true);
    assert.equal(playerMessage(err).title, 'Check the box');
    let s = await world.state();
    assert.deepEqual([s.rev, s.play_hex === null, s.window_ms], [before.rev + 1, false, 0]);
    await world.openWindow();
    radio();
    const q = questions.length;
    const done = await push(MARA.cid);
    await published(MARA.cid);
    assert.equal(questions.length, q + 1, 'it asks, because this browser never saw its own push land');
    assert.equal(questions.at(-1).kind, 'rev_moved');
    s = await world.state();
    assert.equal(s.rev, done.rev);
  });

  let maraBefore = null;
  scenario('push the second character, Bram Thorn: accept on the box, card equals the source', async () => {
    maraBefore = await boxPlay();
    const c = build(BRAM);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(toPack(c, BRAM.rev).pack)), BRAM);
    await save(c);
    await world.wait(61000);
    await world.openWindow();
    radio();
    events.length = 0;
    let started = false;
    const done = await push(BRAM.cid, {
      onEvent: async (e) => {
        if (e.type !== 'prompt' || started) return;
        started = true;
        await published(BRAM.cid);
        await world.queuePress('R', 1100, 600);
      },
    });
    assert.equal(events.find((e) => e.type === 'prompt').reasons, 1);
    assert.equal(questions.at(-1).kind, 'other_character');
    const s = await world.state();
    assert.deepEqual([s.rev, s.hp, s.temp, s.slots, s.screen], [done.rev, 24, 0, 3, 'hp']);
    await cardEquals(BRAM);
    const t = await world.texts();
    assert.ok(t.some((x) => x.toUpperCase() === 'BRAM THORN'), JSON.stringify(t));
  });

  scenario('bring back the previous character from the app: Mara returns with her play state', async () => {
    await world.wait(3000);
    await world.openWindow();
    radio();
    events.length = 0;
    const got = await world.run(rollbackBox({
      client: ble.client(), boxes: store.boxes, getCharacter: (cid) => store.characters.get(cid), saveCharacter: save, clock: world.clock,
      onEvent: async (e) => { events.push(e); if (e.type === 'prompt') await world.queuePress('R', 1100, 600); },
    }));
    assert.equal(got.pack.cid, MARA.cid);
    assert.equal(events.find((e) => e.type === 'prompt').reasons, 16);
    const now = await boxPlay();
    assert.deepStrictEqual({ ...now.play, seq: 0 }, { ...maraBefore.play, seq: 0 });
    assert.ok(now.play.seq > maraBefore.play.seq);
  });

  scenario('power cycle: character, play state and revision persist; window closed after boot', async () => {
    await world.wait(3000);
    await world.wake();
    await taps('L', 3);
    await commit();
    const before = await world.state();
    await world.reboot();
    const s = await world.state();
    assert.deepEqual([s.rev, s.seq, s.pack_crc, s.play_hex, s.slots, s.window_ms],
      [before.rev, before.seq, before.pack_crc, before.play_hex, 3, 0]);
    assert.equal(s.epoch, before.epoch);
  });

  scenario('USB cable: the app serial transport against the firmware framing, push with no change', async () => {
    const usb = fakeSerial(world);
    const before = await world.state();
    const character = await store.characters.get(MARA.cid);
    let gestured = false;
    events.length = 0;
    const done = await world.run(pushCharacter({
      client: usb.client(), character, boxes: store.boxes, saveCharacter: save, clock: world.clock,
      confirm: (q) => { questions.push(q); return true; },
      onEvent: async (e) => {
        events.push(e);
        if (e.type !== 'window_closed' || gestured) return;
        gestured = true;
        await world.queuePress('LR', 1300);
        await world.queuePress('LR', 1300, 1800);
      },
    }));
    assert.ok(gestured, 'HELLO over USB reports the window closed and the app waits for it');
    assert.equal(done.unchanged, true);
    const s = await world.state();
    assert.deepEqual([s.rev, s.play_hex], [before.rev, before.play_hex]);
    await usb.unplug();
  });

  try {
    return await runStory(report, S);
  } finally {
    world.close();
  }
}

async function runStory(report, scenarios) {
  let failed = 0;
  for (const { name, fn } of scenarios) {
    try {
      await fn();
      report(true, name);
    } catch (e) {
      failed++;
      report(false, name, e.stack?.split('\n').slice(0, 14).join('\n') || String(e));
    }
  }
  return { total: scenarios.length, failed };
}

// ---- round 3 ----

/** One simulated box with the app's own store and journeys beside it. */
async function table(partyId) {
  const world = new World();
  if (partyId) {
    await world.cmd('@ party id ' + partyId);
    await world.cmd('@ party tx on');
  }
  await world.start();
  const store = createMemoryStore();
  let ble = null;
  const radio = () => {
    ble?.detach();
    ble = fakeBle(world);
    return ble;
  };
  /** Cut the link of the journey now running. */
  const drop = () => ble.drop();
  const link = () => ({ client: radio().client(), clock: world.clock });
  const events = [];
  const journey = {
    boxes: store.boxes, getCharacter: (cid) => store.characters.get(cid), saveCharacter: (c) => store.characters.put(c),
  };
  return {
    world, store, events, link, radio, drop,
    async add(source, change = {}) {
      await store.characters.put({ ...build(source), ...change });
    },
    async edit(id, change) {
      await store.characters.put(change(await store.characters.get(id)));
    },
    async push(id, { onEvent } = {}) {
      events.length = 0;
      return world.run(pushCharacter({
        ...link(), ...journey, character: await store.characters.get(id), confirm: () => true,
        onEvent: (e) => { events.push(e); onEvent?.(e); },
      }));
    },
    read: () => world.run(readBox({ ...link(), ...journey })),
    rollback: () => world.run(rollbackBox({
      ...link(), ...journey,
      onEvent: async (e) => { if (e.type === 'prompt') await world.queuePress('R', 1100, 600); },
    })),
    party: (code) => world.run(setParty({ ...link(), code })),
    role: (role) => world.run(setRole({ ...link(), role })),
  };
}

/** Time passes on every box, and each hears the others' beacons unless `lost(from)` says otherwise. */
async function together(boxes, ms, lost = () => false) {
  for (let done = 0; done < ms; done += 100) {
    for (const b of boxes) await b.world.advanceTo(b.world.now + 100);
    for (const from of boxes) {
      for (const beacon of from.world.beacons.splice(0)) {
        if (lost(from)) continue;
        for (const to of boxes) if (to !== from) await to.world.cmd('@ party rx ' + beacon);
      }
    }
  }
}

const commands = async (box) => (await box.world.screen()).cmds;
const texts = (box) => box.world.texts();
const shows = async (box, ...want) => {
  const got = await texts(box);
  for (const w of want) assert.ok(got.includes(w), `screen shows ${w}: ${JSON.stringify(got)}`);
};
const lacks = async (box, word) => assert.ok(!(await texts(box)).includes(word), `screen must not show ${word}`);

/** Frames of one object the app began since `from`, with the box's answer to each. */
const begins = (box, from, object) => box.world.trace.slice(from)
  .filter((x) => x.dir === '>').map((x) => decodeFrame(Buffer.from(x.hex, 'hex')))
  .filter((f) => f.type === 'BEGIN' && f.object === object);

const PIXELS = packPixels(Uint8Array.from({ length: 128 * 128 * 4 }, (_, i) => (i * 7) & 255));
const IMAGE = encodePortrait(MARA.cid, PIXELS);

/** SETUP, the portrait, the session log and play key 14 on one box. */
async function cardStory(report) {
  const a = await table();
  const S = [];
  const scenario = (name, fn) => S.push({ name, fn });
  const { world } = a;

  const setup = async () => {
    await world.openWindow();
    const client = a.radio().client();
    return world.run((async () => {
      await client.open();
      await client.hello();
      const got = await client.setup(0);
      await client.bye();
      await client.close();
      return got;
    })());
  };
  const restingImage = async () => {
    await world.wake();
    await world.wait(21000);
    assert.equal((await world.state()).dim, true);
    return (await commands(a)).some((c) => c.op === 'image' && c.w === 128 && c.h === 128);
  };

  scenario('round 3: a first send carries the portrait, SETUP reports it, the dimmed box shows the face', async () => {
    await a.add(MARA, { portrait: toBase64(PIXELS) });
    await a.add(BRAM);
    const done = await a.push(MARA.cid);
    assert.deepEqual(done.notes, []);
    assert.ok(a.events.some((e) => e.type === 'portrait' && e.offset === IMAGE.length));
    const got = await setup();
    assert.deepEqual([got.features, got.role, got.artCrc], [7, 0, crc32(IMAGE)]);
    await world.press('LR', 100);
    assert.equal(await restingImage(), true);
    await shows(a, 'Mara Vale', '40/40');
  });

  scenario('round 3: the same portrait is not sent twice', async () => {
    await world.openWindow();
    const from = world.trace.length;
    const done = await a.push(MARA.cid);
    assert.deepEqual(done.notes, []);
    assert.equal(begins(a, from, 4).length, 0);
  });

  scenario('round 3: the session log of real button play becomes "Last session", once', async () => {
    await world.wake();
    for (let i = 0; i < 9; i++) await world.press('L', 100);
    await world.wait(4000);
    for (let i = 0; i < 4; i++) await world.press('R', 100);
    await world.wait(6000);
    await world.press('LR', 100); // pools
    await world.press('LR', 100);
    await world.press('L', 100); // one Second Wind, so that the short rest changes something
    await world.wait(11000);
    await world.press('LR', 1300);
    await world.wait(500);
    await world.press('L', 100); // short rest
    await world.wait(6000);
    await world.openWindow();
    const got = await a.read();
    const s = got.session;
    assert.deepEqual([s.damage, s.healed, s.lowest, s.down, s.short_rests, s.long_rests, s.hp_end], [9, 4, 31, 0, 1, 0, 35]);
    assert.equal((await a.store.characters.get(MARA.cid)).sessions.length, 1);
    await world.openWindow();
    assert.equal((await a.read()).session, null);
    assert.equal((await a.store.characters.get(MARA.cid)).sessions.length, 1);
  });

  scenario('round 3: concentration and initiative set on Tools reach the app as play keys 13 and 14 and survive a send', async () => {
    await world.wake();
    await world.wait(6000); // past the undo window, so "both" means pools
    await world.press('LR', 100);
    await world.press('R', 700); // Tools
    assert.equal((await world.state()).view, 'tools');
    await world.press('LR', 100);
    await world.press('R', 100); // concentration on
    await world.press('LR', 100);
    await world.press('R', 100); // initiative 10
    await world.press('R', 100); // 11
    await world.wait(11000);
    assert.equal((await world.state()).view, 'hp');
    await shows(a, 'C');
    await world.press('L', 100);
    await world.wait(1500);
    await shows(a, 'CON DC 10');
    await world.openWindow();
    const got = await a.read();
    assert.deepEqual([got.play.ini, got.play.conc, got.play.hp, got.play.v], [11, 255, 34, [2, 1]]);
    await a.edit(MARA.cid, (c) => ({ ...c, draft: { ...c.draft, core: { ...c.draft.core, speed: 25 } } }));
    await world.openWindow();
    const sent = await a.push(MARA.cid);
    assert.deepEqual([sent.play.ini, sent.play.conc, sent.play.hp], [11, 255, 34]);
  });

  scenario('round 3: another character has no face; bringing Mara back brings her picture', async () => {
    await world.openWindow();
    const done = await a.push(BRAM.cid, {
      onEvent: async (e) => { if (e.type === 'prompt') await world.queuePress('R', 1100, 600); },
    });
    assert.deepEqual(done.notes, []);
    assert.equal(await restingImage(), false);
    await world.openWindow();
    assert.equal((await a.rollback()).pack.cid, MARA.cid);
    assert.equal(await restingImage(), true);
  });

  scenario('round 3: a portrait cut off by a lost link leaves a good sheet; the next send finishes it', async () => {
    const other = packPixels(new Uint8Array(128 * 128 * 4).fill(200));
    await a.edit(MARA.cid, (c) => ({ ...c, portrait: toBase64(other) }));
    await world.openWindow();
    let count = 0;
    const running = a.push(MARA.cid, {
      onEvent: (e) => { if (e.type === 'portrait' && ++count === 3) a.drop(); },
    });
    const first = await running;
    assert.equal(first.notes.length, 1, JSON.stringify(first.notes));
    await world.openWindow();
    const second = await a.push(MARA.cid);
    assert.deepEqual(second.notes, []);
    assert.equal((await setup()).artCrc, crc32(encodePortrait(MARA.cid, other)));
  });

  scenario('round 3: "Remove portrait" removes it from the box, and the mark goes', async () => {
    await a.edit(MARA.cid, (c) => ({ ...c, portrait: undefined, portraitRemoved: true }));
    await world.openWindow();
    const done = await a.push(MARA.cid);
    assert.deepEqual(done.notes, []);
    assert.equal((await a.store.characters.get(MARA.cid)).portraitRemoved, undefined);
    assert.equal((await setup()).artCrc, 0);
    await world.press('LR', 100);
    assert.equal(await restingImage(), false);
  });

  try {
    return await runStory(report, S);
  } finally {
    world.close();
  }
}

/** Two player boxes and a DM box at one table, exchanging beacons. */
async function partyStory(report) {
  const [a, b, dm] = [await table('c31a2b'), await table('c33c4d'), await table('c37a8b')];
  const all = [a, b, dm];
  const S = [];
  const scenario = (name, fn) => S.push({ name, fn });

  const press = async (box, sides, ms, lost) => {
    await box.world.queuePress(sides, ms);
    await together(all, ms + 200, lost);
  };
  const tap = async (box, side, n = 1) => { for (let i = 0; i < n; i++) await press(box, side, 100); };
  const openParty = async (box) => {
    if ((await box.world.state()).dim) { await tap(box, 'L'); await together(all, 1100); }
    await press(box, 'LR', 2600);
    assert.equal((await box.world.state()).view, 'party');
  };

  scenario('round 3: the app sets the same code on both boxes, and each box shows the tag', async () => {
    await a.add(MARA);
    await b.add(BRAM);
    await a.push(MARA.cid);
    await b.push(BRAM.cid);
    for (const box of [a, b]) {
      await box.world.openWindow();
      assert.deepEqual(await box.party('MARA42'), { tag: 'AE1C' });
    }
    await together(all, 500);
    await openParty(a);
    await together(all, 5000);
    await shows(a, 'PARTY', '1 near', 'Bram Thorn', '24/24', 'party AE1C', 'both: close');
  });

  scenario('round 3: damage on one box reaches the other only once it settles', async () => {
    for (let i = 0; i < 7; i++) await press(b, 'L', 100);
    await shows(a, '24/24');
    await together(all, 2500);
    await shows(a, '17/24');
  });

  scenario('round 3: a member who drops to 0 flashes for 10 s, and healing shows again', async () => {
    await b.world.queuePress('L', 6000);
    await together(all, 8500);
    await shows(a, 'DOWN');
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      seen.add((await commands(a)).some((c) => c.op === 'rect' && c.w === 170 && c.h === 47 && c.rgb === 'ff5a4f'));
      await together(all, 500);
    }
    assert.deepEqual([...seen].sort(), [false, true], 'the row alternates');
    await together(all, 9000);
    assert.ok(!(await commands(a)).some((c) => c.op === 'rect' && c.w === 170 && c.h === 47 && c.rgb === 'ff5a4f'));
    // At 0 HP plus is a pass; tapping both turns it into a heal of 1.
    await tap(b, 'R');
    await press(b, 'LR', 100);
    await together(all, 2500);
    await shows(a, '1/24');
  });

  scenario('round 3: a DM box set up by the app lists both players, with initiative first', async () => {
    assert.deepEqual(await dm.role(1), { role: 1 });
    await dm.world.openWindow();
    assert.deepEqual(await dm.party('MARA42'), { tag: 'AE1C' });
    // Bram sets initiative on Tools.
    await together(all, 6000);
    await tap(b, 'LR');
    await press(b, 'R', 700);
    await tap(b, 'LR', 2);
    await tap(b, 'R');
    await together(all, 11000);
    await openParty(a);
    await together(all, 5000);
    await shows(dm, 'DM', '2 near', 'Mara Vale', 'Bram Thorn', '40/40', '1/24', '10');
    const t = await texts(dm);
    assert.ok(t.indexOf('Bram Thorn') < t.indexOf('Mara Vale'), JSON.stringify(t));
  });

  const ask = async () => {
    await press(dm, 'R', 1100);
    await shows(dm, 'rest asked');
    await together(all, 600);
  };
  let firstAsk = 0;

  scenario('round 3: the DM asks, the player with the party screen open takes the rest', async () => {
    await openParty(b);
    await lacks(b, 'LONG REST?');
    firstAsk = dm.world.now;
    await ask();
    await shows(b, 'LONG REST?', 'the DM asks', 'hold +: take it');
    await tap(b, 'R'); // a tap is not a yes
    assert.equal((await b.world.state()).view, 'ask');
    await press(b, 'R', 1100);
    const s = await b.world.state();
    assert.deepEqual([s.view, s.hp], ['hp', 24]);
    assert.ok(s.undo_depth > 0);
  });

  scenario('round 3: asked again 30 s after the first request began, the question shows again', async () => {
    await together(all, firstAsk + 22000 - dm.world.now);
    await tap(b, 'L', 5);
    await together(all, 2000);
    await openParty(b);
    await together(all, firstAsk + 30000 - dm.world.now);
    firstAsk = dm.world.now;
    await ask();
    await shows(b, 'LONG REST?');
    await tap(b, 'L'); // not now
    assert.deepEqual([(await b.world.state()).view, (await b.world.state()).hp], ['party', 19]);
  });

  scenario('round 3: with all three closing beacons lost, asking 35 s later still shows the question', async () => {
    const lost = (from) => from === dm && dm.world.now >= firstAsk + 19500;
    await together(all, firstAsk + 35000 - dm.world.now, lost);
    await lacks(b, 'LONG REST?');
    await ask();
    await shows(b, 'LONG REST?');
    await tap(b, 'L');
  });

  scenario('round 3: back to a player box, the DM box has its old state', async () => {
    await dm.world.openWindow();
    assert.deepEqual(await dm.role(0), { role: 0 });
    assert.equal((await dm.world.state()).screen, 'empty');
  });

  try {
    return await runStory(report, S);
  } finally {
    for (const box of all) box.world.close();
  }
}

export async function runRound3(report) {
  const card = await cardStory(report);
  const party = await partyStory(report);
  return { total: card.total + party.total, failed: card.failed + party.failed };
}
