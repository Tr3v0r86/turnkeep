// VECTORS.md 6.4: behaviour without golden files, against the reference device.
import assert from 'node:assert/strict';
import { crc32 } from './crc32.mjs';
import { encodeFrame, decodeFrame, E } from './frames.mjs';
import { encodePack, encodePlay } from './pack.mjs';
import { MARA_REV8, PLAYS } from './fixtures.mjs';
import { makeDevice } from './transcripts.mjs';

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

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
console.log(`test-session: ${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
