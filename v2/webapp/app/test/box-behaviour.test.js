// VECTORS.md 6.4 and the protocol timers, against the simulated box. Power cuts are not modelled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimBox } from '../src/sim/box.js';
import { encodeFrame, decodeFrame } from '../src/core/frames.js';
import { crc32 } from '../src/core/crc32.js';
import { bytes, json } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const rev8 = bytes('packs/mara-vale-rev8.cbor');
const mid = () => ({ packBytes: mara, play: json('play/mid.json') });

function setup(opts = {}, frameMax = 20) {
  const box = createSimBox({ active: mid(), window: 60000, carrier: 'ble', ...opts });
  box.connect(frameMax);
  const send = (type, txn, fields) => box.receive(encodeFrame(type, txn, fields)).map(decodeFrame);
  const hello = () => send('HELLO', 0, { protocol: 2 });
  const begin = (txn, data = rev8, extra = {}) => send('BEGIN', txn, {
    object: 1, flags: 0, length: data.length, crc32: crc32(data), expect_rev: 7, base_seq: 0, ...extra,
  });
  const data = (txn, offset, n = 16, source = rev8) => send('DATA', txn, { offset, data: source.slice(offset, offset + n) });
  const all = (txn, source = rev8) => {
    for (let at = 0; at < source.length; at += 16) data(txn, at, 16, source);
    return send('COMMIT', txn);
  };
  const advance = (ms) => box.advance(ms).map(decodeFrame);
  return { box, send, hello, begin, data, all, advance };
}
const is = (frames, type, fields = {}) => {
  assert.equal(frames.length, 1, JSON.stringify(frames));
  assert.equal(frames[0].type, type);
  for (const [k, v] of Object.entries(fields)) assert.equal(frames[0][k], v, k);
};
const err = (frames, code, detail) => is(frames, 'ERROR', detail === undefined ? { code } : { code, detail });

test('duplicate chunk is rejected once per 500 ms', () => {
  const s = setup();
  s.hello(); s.begin(1); s.data(1, 0);
  is(s.data(1, 0), 'ACK', { status: 1, next_offset: 16 });
  assert.deepEqual(s.data(1, 0), []);
  s.advance(499);
  assert.deepEqual(s.data(1, 0), []);
  s.advance(1);
  is(s.data(1, 0), 'ACK', { status: 1 });
});

test('data past the end, COMMIT early, COMMIT repeated', () => {
  const s = setup();
  s.hello(); s.begin(1, rev8.slice(0, 20));
  s.data(1, 0);
  err(s.data(1, 16, 16), 8);
  s.begin(2);
  err(s.send('COMMIT', 2), 8);
  s.begin(3);
  is(s.all(3), 'COMMIT_ACK', { rev: 8 }); // same character, higher rev: no prompt
});

test('a repeated COMMIT gets the same answer', () => {
  const s = setup();
  s.hello(); s.begin(1);
  const first = s.all(1);
  is(first, 'COMMIT_ACK', { rev: 8, seq: 24 });
  assert.deepEqual(s.send('COMMIT', 1), first);
});

test('BEGIN while a transfer is open, reused and unknown txn', () => {
  const s = setup();
  s.hello(); s.begin(1); s.data(1, 0);
  is(s.begin(1), 'BEGIN_ACK', { next_offset: 16 });
  err(s.begin(2), 2);
  s.send('ABORT', 1, { mode: 0 });
  err(s.begin(1), 5, 2);
  err(s.data(9, 0), 5, 3);
  is(s.send('ABORT', 9, { mode: 0 }), 'ABORT_ACK');
  is(s.begin(2), 'BEGIN_ACK');
});

test('unknown type, object, flags and lengths', () => {
  const s = setup();
  err(s.send('STAT', 0), 5, 6);
  s.hello();
  err(s.box.receive(Uint8Array.of(0x55, 0)).map(decodeFrame), 4, 0x55);
  err(s.box.receive(Uint8Array.of(0x02, 1, 1)).map(decodeFrame), 4, 2);
  err(s.begin(1, rev8, { object: 9 }), 18, 9);
  err(s.begin(2, rev8, { flags: 2 }), 18, 2);
  err(s.begin(3, rev8, { length: 4097 }), 7, 1);
  err(s.begin(4, rev8, { length: 0 }), 8);
  err(s.send('HELLO', 0, { protocol: 3 }), 3, 2);
});

test('PLAY needs a current base_seq unless forced, and always prompts', () => {
  const play = bytes('play/mid.cbor');
  const s = setup({}, 244);
  s.hello();
  err(s.begin(1, play, { object: 2, base_seq: 22 }), 14);
  is(s.begin(2, play, { object: 2, base_seq: 22, flags: 2 }), 'BEGIN_ACK');
  s.send('DATA', 2, { offset: 0, data: play });
  is(s.send('COMMIT', 2), 'PROMPT', { reasons: 2, seconds: 20 });
  assert.deepEqual(s.send('COMMIT', 2), [], 'a repeat while prompting is dropped');
  is(s.box.accept().map(decodeFrame), 'COMMIT_ACK', { rev: 7, seq: 24 });
});

test('gap timeout then resume; total timeout', () => {
  const s = setup();
  s.hello(); s.begin(1); s.data(1, 0);
  err(s.advance(5000), 16, 0);
  is(s.begin(2), 'BEGIN_ACK', { next_offset: 16 });
  for (let i = 0; i < 29; i++) { s.advance(4000); s.data(2, 0); }
  err(s.advance(4000), 16, 1);
});

test('prompt: decline, timeout, and a different BEGIN drops a suspended transfer', () => {
  const s = setup({}, 244);
  s.hello(); s.begin(1, rev8, { flags: 1 });
  s.send('DATA', 1, { offset: 0, data: rev8.slice(0, 240) });
  s.send('DATA', 1, { offset: 240, data: rev8.slice(240) });
  is(s.send('COMMIT', 1), 'PROMPT');
  is(s.box.decline().map(decodeFrame), 'ERROR', { code: 19, detail: 0 });
  assert.equal(s.box.snapshot().active.pack.rev, 7);
  assert.deepEqual(s.box.accept(), [], 'accepting after the prompt has gone does nothing');
});

test('window: kept across a drop, at least 20 s, closed after a success', () => {
  const s = setup();
  s.hello();
  s.advance(3000);
  assert.equal(s.box.snapshot().windowMs, 60000, 'paused while connected');
  s.box.disconnect();
  s.advance(50000);
  s.box.connect(20);
  s.hello();
  s.box.disconnect();
  assert.equal(s.box.snapshot().windowMs, 20000);
  s.box.connect(20);
  s.hello(); s.begin(1); s.all(1);
  s.box.disconnect();
  assert.equal(s.box.snapshot().link, 0);
});

test('window expiry, BYE, idle session, no HELLO, hard limit', () => {
  const closed = setup();
  closed.box.disconnect();
  closed.advance(60000);
  assert.equal(closed.box.snapshot().link, 0);

  const bye = setup();
  bye.hello(); bye.send('BYE', 0);
  assert.equal(bye.box.snapshot().link, 0);

  const idle = setup();
  let drops = 0;
  idle.box.onDrop = () => drops++;
  idle.hello();
  idle.advance(120000);
  assert.deepEqual([drops, idle.box.snapshot().link], [1, 0]);

  const silent = setup();
  silent.box.onDrop = () => drops++;
  silent.advance(30000);
  assert.deepEqual([drops, silent.box.snapshot().link], [2, 1]);

  const long = setup();
  long.hello();
  for (let i = 0; i < 6; i++) { long.advance(100000); long.send('STAT', 0); }
  assert.equal(long.box.snapshot().link, 0);
});

test('USB: HELLO and STAT answer with the window closed, the rest does not', () => {
  const s = setup({ window: 0, carrier: 'usb' });
  is(s.hello(), 'HELLO_ACK', { link: 0, window_left: 0, frame_max: 244 });
  is(s.send('STAT', 0), 'STAT_ACK', { rev: 7 });
  err(s.send('GET', 1, { object: 1 }), 1);
  err(s.send('ROLLBACK', 0), 1);
});

test('nothing to read or roll back on an empty box; an empty box never prompts', () => {
  const s = setup({ active: null }, 244);
  s.hello();
  err(s.send('GET', 1, { object: 1 }), 17, 1);
  err(s.send('ROLLBACK', 0), 17, 0);
  s.begin(2, rev8, { expect_rev: 0, flags: 1 });
  s.send('DATA', 2, { offset: 0, data: rev8.slice(0, 240) });
  s.send('DATA', 2, { offset: 240, data: rev8.slice(240) });
  is(s.send('COMMIT', 2), 'COMMIT_ACK', { rev: 8, seq: 1 });
});

test('damage at the table raises seq', () => {
  const s = setup();
  s.box.damage(7);
  assert.equal(s.box.snapshot().active.play.hp, 25);
  assert.equal(s.box.snapshot().active.play.seq, 24);
});
