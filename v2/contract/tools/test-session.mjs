// VECTORS.md 6.4: behaviour without golden files, against the reference device.
import assert from 'node:assert/strict';
import { crc32 } from './crc32.mjs';
import { encodeFrame, decodeFrame, E } from './frames.mjs';
import { encodePack, encodePlay } from './pack.mjs';
import { MARA, MARA_REV8, BRAM, PLAYS } from './fixtures.mjs';
import { decodeLog, summarise, encodeLog, KIND, LOGS } from './log.mjs';
import { encodePortrait, testPixels } from './portrait.mjs';
import { makeDevice } from './transcripts.mjs';
import { Device } from './device.mjs';

const rev8 = encodePack(MARA_REV8);
const playBytes = encodePlay(PLAYS.mid);
const f = (type, txn, fields) => encodeFrame(type, txn, fields);
const one = (frames) => { assert.equal(frames.length, 1, 'one reply, got ' + frames.length); return decodeFrame(frames[0]); };
const err = (frames, name, detail = 0) => { const r = one(frames); assert.deepEqual([r.type, r.code, r.detail], ['ERROR', E[name], detail]); };
const begin = (txn, bytes = rev8, extra = {}) => f('BEGIN', txn, {
  object: 1, flags: 0, length: bytes.length, crc32: crc32(bytes), expect_rev: 7, base_seq: 0, ...extra,
});
const data = (txn, offset, size = 16) => f('DATA', txn, { offset, data: rev8.subarray(offset, offset + size) });
function open(frameMax = 20) {
  const dev = makeDevice('mid');
  dev.connect(frameMax);
  dev.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
  return dev;
}
function whole(dev, txn) {
  one(dev.receive(begin(txn)));
  dev.receive(data(txn, 0, 240));
  dev.receive(data(txn, 240, 240));
}

const tests = {
  'duplicate chunk is rejected once'() {
    const d = open(); d.receive(begin(1)); d.receive(data(1, 0));
    const r = one(d.receive(data(1, 0)));
    assert.deepEqual([r.status, r.next_offset], [1, 16]);
  },
  'two rejections inside 500 ms give one ACK'() {
    const d = open(); d.receive(begin(1));
    one(d.receive(data(1, 32)));
    assert.equal(d.receive(data(1, 48)).length, 0);
    d.wait(500);
    one(d.receive(data(1, 64)));
  },
  'data past the end'() {
    const d = open(244); d.receive(begin(1, rev8.subarray(0, 100)));
    err(d.receive(data(1, 0, 240)), 'E_LENGTH');
  },
  'COMMIT early'() { const d = open(); d.receive(begin(1)); err(d.receive(f('COMMIT', 1)), 'E_LENGTH'); },
  'COMMIT repeated after its reply'() {
    const d = open(244); whole(d, 1);
    const a = d.receive(f('COMMIT', 1));
    assert.equal(one(a).type, 'COMMIT_ACK');
    assert.deepEqual(d.receive(f('COMMIT', 1)), a);
  },
  'BEGIN while a transfer is open, then a reused txn'() {
    const d = open(); d.receive(begin(1));
    err(d.receive(begin(2)), 'E_BUSY');
    d.receive(f('ABORT', 1, { mode: 0, reason: 0 }));
    err(d.receive(begin(1)), 'E_BAD_STATE', 2);
  },
  'unknown type, object and flag bits'() {
    const d = open();
    err(d.receive(Buffer.from([0x55, 0])), 'E_BAD_FRAME', 0x55);
    err(d.receive(begin(1, rev8, { object: 9 })), 'E_UNSUPPORTED', 9);
    err(d.receive(begin(2, rev8, { flags: 4 })), 'E_UNSUPPORTED', 4);
  },
  'PACK of 4097 bytes'() { err(open().receive(begin(1, rev8, { length: 4097 })), 'E_TOO_LARGE', 1); },
  'PLAY with a stale base_seq, then FORCE'() {
    const d = open(244);
    const stale = { object: 2, base_seq: 22 };
    err(d.receive(begin(1, playBytes, stale)), 'E_SEQ_CONFLICT');
    one(d.receive(begin(2, playBytes, { ...stale, flags: 2 })));
    d.receive(f('DATA', 2, { offset: 0, data: playBytes }));
    assert.equal(one(d.receive(f('COMMIT', 2))).type, 'PROMPT');
    const r = one(d.promptAccept());
    assert.deepEqual([r.type, r.seq], ['COMMIT_ACK', 24]);
  },
  'gap timeout then resume'() {
    const d = open(); d.receive(begin(1)); d.receive(data(1, 0));
    err(d.wait(5000), 'E_TIMEOUT', 0);
    assert.equal(one(d.receive(begin(2))).next_offset, 16);
  },
  'prompt declined'() {
    const d = open(244); d.receive(begin(1, rev8, { flags: 1 }));
    d.receive(data(1, 0, 240)); d.receive(data(1, 240, 240));
    one(d.receive(f('COMMIT', 1)));
    err(d.promptDecline(), 'E_USER_DECLINED');
    assert.equal(d.rev, 7);
  },
  'frames before HELLO, and HELLO with protocol 3'() {
    const d = makeDevice('mid'); d.connect(20);
    err(d.receive(f('STAT', 0)), 'E_BAD_STATE', 6);
    assert.equal(d.receive(f('HELLO', 0, { protocol: 3, flags: 0 }))[0].toString('hex'), '7f000302');
    err(d.receive(f('STAT', 0)), 'E_BAD_STATE', 6);
  },
  'window timer across a drop'() {
    const d = open(); d.wait(100000);
    d.disconnect();
    assert.equal(d.windowLeft, 42000);
    d.wait(30000); d.connect(20); d.disconnect();
    assert.equal(d.windowLeft, 20000);
    d.wait(20000);
    assert.equal(d.windowOpen, false);
  },
  'window closes after a success once the host leaves'() {
    const d = open(244); whole(d, 1); d.receive(f('COMMIT', 1));
    assert.equal(d.windowOpen, true);
    d.disconnect();
    assert.equal(d.windowOpen, false);
  },
};

// ---- round 3: PARTY, SETUP, objects 4 and 5, old box, log summaries ----
const key = Buffer.alloc(16, 7);
const party = (op, k = Buffer.alloc(16)) => f('PARTY', 0, { op, key: k });
const setup = (op, role = 0) => f('SETUP', 0, { op, role });
const art = encodePortrait(MARA.cid, testPixels());
// BEGIN, every DATA frame and COMMIT; returns the reply to COMMIT.
function send(d, txn, object, bytes, extra = {}) {
  const r = one(d.receive(begin(txn, bytes, { object, ...extra })));
  if (r.type !== 'BEGIN_ACK') return r;
  for (let at = r.next_offset; at < bytes.length; at += 240) d.receive(f('DATA', txn, { offset: at, data: bytes.subarray(at, at + 240) }));
  return one(d.receive(f('COMMIT', txn)));
}
function getLog(d, txn) {
  const head = one(d.receive(f('GET', txn, { object: 5 })));
  const parts = d.receive(f('BEGIN_ACK', txn, { next_offset: 0, ack_every: 8 })).map((x) => decodeFrame(x).data);
  const bytes = Buffer.concat(parts);
  assert.equal(bytes.length, head.length);
  d.receive(f('ACK', txn, { next_offset: bytes.length, status: 0 }));
  d.receive(f('COMMIT_ACK', txn, { rev: 0, seq: 0, result: 0 }));
  return decodeLog(bytes);
}

Object.assign(tests, {
  'PARTY check order: short, before HELLO, closed, busy, bad op, storage'() {
    const d = makeDevice('mid'); d.connect(244);
    err(d.receive(party(0).subarray(0, 18)), 'E_BAD_FRAME', 0x0b);
    err(d.receive(party(0)), 'E_BAD_STATE', 0x0b);
    d.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
    d.failStore = true;
    err(d.receive(party(1, key)), 'E_STORAGE');
    assert.equal(d.partyKey, null);
    d.failStore = false;
    d.receive(begin(1));
    err(d.receive(party(3)), 'E_BUSY');
    d.receive(f('ABORT', 1, { mode: 0, reason: 0 }));
    err(d.receive(party(1)), 'E_UNSUPPORTED', 1);
    d.windowLeft = 0;
    err(d.receive(party(0)), 'E_NOT_AUTHORISED');
  },
  'PARTY: ask is no success, set is; the same key writes nothing; a suspended transfer stays'() {
    const d = open(244);
    d.receive(party(0)); d.disconnect();
    assert.equal(d.windowOpen, true);
    d.connect(244); d.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
    d.receive(begin(1)); d.receive(data(1, 0, 240)); d.receive(f('ABORT', 1, { mode: 1, reason: 0 }));
    d.receive(party(1, key)); d.receive(party(1, key));
    assert.equal(d.writes, 1);
    assert.equal(one(d.receive(begin(2))).next_offset, 240);
    d.disconnect();
    assert.equal(d.windowOpen, false);
  },
  'SETUP check order and storage'() {
    const d = open(244);
    err(d.receive(setup(0).subarray(0, 3)), 'E_BAD_FRAME', 0x0c);
    d.failStore = true;
    err(d.receive(setup(1, 1)), 'E_STORAGE');
    assert.equal(one(d.receive(setup(0))).role, 0);
    d.receive(begin(1));
    err(d.receive(setup(2, 2)), 'E_BUSY');
    d.receive(f('ABORT', 1, { mode: 0, reason: 0 }));
    d.windowLeft = 0;
    err(d.receive(setup(0)), 'E_NOT_AUTHORISED');
    const early = makeDevice('mid'); early.connect(244);
    err(early.receive(setup(0)), 'E_BAD_STATE', 0x0c);
  },
  'SETUP: ask is no success, set is; the same role writes nothing'() {
    const d = open(244);
    d.receive(setup(0)); d.disconnect();
    assert.equal(d.windowOpen, true);
    d.connect(244); d.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
    assert.equal(one(d.receive(setup(1, 0))).role, 0);
    assert.equal(d.writes, 0);
    d.disconnect();
    assert.equal(d.windowOpen, false);
  },
  'an old box refuses PARTY, SETUP and objects 4 and 5, and the session goes on'() {
    const d = new Device({ slots: makeDevice('mid').slots, act: 0, old: true });
    d.windowLeft = 60000; d.connect(244); d.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
    err(d.receive(setup(0)), 'E_BAD_FRAME', 0x0c);
    err(d.receive(party(0)), 'E_BAD_FRAME', 0x0b);
    err(d.receive(begin(1, art, { object: 4 })), 'E_UNSUPPORTED', 4);
    err(d.receive(f('GET', 2, { object: 5 })), 'E_UNSUPPORTED', 5);
    assert.equal(one(d.receive(begin(3))).type, 'BEGIN_ACK');
  },
  'portrait: stored, unchanged, removed; seq and play untouched'() {
    const d = open(244);
    const before = encodePlay(d.active.play);
    let r = send(d, 1, 4, art);
    assert.deepEqual([r.type, r.rev, r.seq, r.result], ['COMMIT_ACK', 7, 23, 0]);
    assert.equal(one(d.receive(setup(0))).art_crc32, 0xe3ce0c50);
    assert.equal(send(d, 2, 4, art).result, 1);
    assert.equal(send(d, 3, 4, encodePortrait(MARA.cid)).result, 0);
    assert.equal(one(d.receive(setup(0))).art_crc32, 0);
    assert.deepEqual(encodePlay(d.active.play), before);
    assert.equal(d.writes, 2);
  },
  'portrait refusals'() {
    const d = open(244);
    err(d.receive(begin(1, art, { object: 4, length: 32785 })), 'E_TOO_LARGE', 4);
    err(d.receive(f('GET', 2, { object: 4 })), 'E_UNSUPPORTED', 4);
    const version = Buffer.from(art.subarray(0, 16)); version[0] = 2;
    assert.equal(send(d, 3, 4, version).code, E.E_DECODE);
    assert.equal(send(d, 4, 4, art.subarray(0, 100)).code, E.E_DECODE);
    assert.equal(send(d, 5, 4, encodePortrait(BRAM.cid)).code, E.E_CID_MISMATCH);
    assert.equal(send(d, 6, 4, art, { expect_rev: 6 }).code, E.E_REV_CONFLICT);
    d.failStore = true;
    assert.equal(send(d, 7, 4, art).code, E.E_STORAGE);
    const empty = makeDevice('empty'); empty.windowLeft = 60000; empty.connect(244);
    empty.receive(f('HELLO', 0, { protocol: 2, flags: 0 }));
    err(empty.receive(begin(1, art, { object: 4, expect_rev: 0 })), 'E_NO_OBJECT', 4);
  },
  'a suspended portrait resumes, and a PACK drops it'() {
    const d = open(244);
    const start = (txn) => one(d.receive(begin(txn, art, { object: 4 }))).next_offset;
    const stop = (txn) => d.receive(f('ABORT', txn, { mode: 1, reason: 0 }));
    start(1); d.receive(f('DATA', 1, { offset: 0, data: art.subarray(0, 240) })); stop(1);
    assert.equal(start(2), 240);
    stop(2);
    one(d.receive(begin(3))); stop(3);
    assert.equal(start(4), 0);
  },
  'portrait total timer is 300 s, others 120 s'() {
    for (const [object, bytes, total] of [[4, art, 300000], [1, rev8, 120000]]) {
      const d = open(244);
      d.receive(begin(1, bytes, { object }));
      // One byte every 4 s keeps the 5 s gap timer quiet until the total timer ends it.
      for (let at = 0; at < total / 4000 - 1; at++) {
        assert.equal(d.wait(4000).length, 0);
        d.receive(f('DATA', 1, { offset: at, data: bytes.subarray(at, at + 1) }));
      }
      err(d.wait(4000), 'E_TIMEOUT', 1);
    }
  },
  'log: a different character empties it and next keeps counting'() {
    const d = open(244);
    send(d, 1, 1, rev8);
    assert.deepEqual(getLog(d, 2).entries, [{ n: 0, kind: KIND.sheet, arg: 0, amount: 0, hp: 35, temp: 5 }]);
    d.receive(begin(3, encodePack(BRAM), { expect_rev: 8 }));
    for (let at = 0; at < encodePack(BRAM).length; at += 240) d.receive(f('DATA', 3, { offset: at, data: encodePack(BRAM).subarray(at, at + 240) }));
    d.receive(f('COMMIT', 3)); d.promptAccept();
    const log = getLog(d, 4);
    assert.deepEqual([log.cid, log.next, log.entries.length], [BRAM.cid, 1, 0]);
  },
  'log summaries: target gone from the ring, gaps, lower next, sheet marker'() {
    const whole = { ...LOGS['undo-twice'] };
    const cut = decodeLog(encodeLog({ ...whole, entries: whole.entries.slice(1) }));
    // damage 5 is gone: the second undo finds an empty stack and is ignored.
    assert.deepEqual([summarise(cut).damage, summarise(cut).hp_end], [4, 36]);
    const all = decodeLog(encodeLog(LOGS.example));
    assert.equal(summarise(all, 7), null);
    assert.equal(summarise(all, 99).damage, 40);
    assert.equal(summarise(all, 3).lost, false);
    assert.equal(summarise(decodeLog(encodeLog({ ...LOGS.example, next: 20 })), 2).lost, true);
    const sheet = decodeLog(encodeLog({ ...whole, next: 3, entries: [whole.entries[0],
      { kind: KIND.sheet, arg: 0, amount: 0, hp: 35, temp: 0 }, whole.entries[2]] }));
    assert.equal(summarise(sheet).damage, 5);
  },
});

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
console.log(`test-session: ${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
