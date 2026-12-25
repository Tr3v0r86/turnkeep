// Reference host side, written as generators. A runner supplies the carrier:
//   yield { send: frame }          transmit one frame
//   yield { recv: true }           next device frame (error if none)
//   yield { poll: true }           next device frame or null
//   yield { env: 'item', ... }     something outside the frames (player, link, clock)
import { crc32 } from './crc32.mjs';
import { encodeFrame, decodeFrame } from './frames.mjs';

const send = (type, txn, fields) => ({ send: encodeFrame(type, txn, fields) });
function* expect(type) {
  const f = decodeFrame(yield { recv: true });
  if (f.type !== type && f.type !== 'ERROR') throw new Error('host expected ' + type + ', got ' + f.type);
  return f;
}

export class Host {
  constructor() { this.txn = 0; this.frameMax = 20; }

  *hello() {
    yield send('HELLO', 0, { protocol: 2, flags: 0 });
    const ack = yield* expect('HELLO_ACK');
    this.txn = 0;
    this.frameMax = ack.frame_max;
    yield send('STAT', 0);
    this.stat = yield* expect('STAT_ACK');
    return ack;
  }

  *stat_() { yield send('STAT', 0); this.stat = yield* expect('STAT_ACK'); }

  // hooks (test only): skip: offset not transmitted once; flip: object byte whose bit 0 is flipped;
  // stopAt: stop sending before this offset.
  *push({ object = 1, flags = 0, bytes, expectRev, baseSeq = 0, onPrompt = 'prompt accept', hooks = {} }) {
    const txn = ++this.txn;
    yield send('BEGIN', txn, { object, flags, length: bytes.length, crc32: crc32(bytes), expect_rev: expectRev, base_seq: baseSeq });
    const begin = yield* expect('BEGIN_ACK');
    if (begin.type === 'ERROR') return { error: begin, txn };
    const sent = Buffer.from(bytes);
    if (hooks.flip !== undefined) sent[hooks.flip] ^= 1;
    const chunk = this.frameMax - 4;
    let offset = begin.next_offset;
    let count = 0;
    let skipped = false;
    while (offset < sent.length) {
      if (offset === hooks.stopAt) return { stopped: offset, txn };
      const data = sent.subarray(offset, offset + chunk);
      if (offset === hooks.skip && !skipped) skipped = true;
      else yield send('DATA', txn, { offset, data });
      offset += data.length;
      count++;
      const due = count >= begin.ack_every || offset >= sent.length;
      const raw = yield due ? { recv: true } : { poll: true };
      if (raw) {
        const f = decodeFrame(raw);
        if (f.type === 'ERROR') return { error: f, txn };
        if (f.status === 1) offset = f.next_offset;
        count = 0;
      }
    }
    yield send('COMMIT', txn);
    let reply = decodeFrame(yield { recv: true });
    if (reply.type === 'PROMPT') {
      yield { env: onPrompt };
      reply = decodeFrame(yield { recv: true });
    }
    return reply.type === 'ERROR' ? { error: reply, txn } : { ok: reply, txn };
  }

  *abort(txn, mode) { yield send('ABORT', txn, { mode, reason: 0 }); yield* expect('ABORT_ACK'); }

  *get(object) {
    const txn = ++this.txn;
    yield send('GET', txn, { object });
    const begin = yield* expect('BEGIN');
    if (begin.type === 'ERROR') return { error: begin };
    const data = Buffer.alloc(begin.length);
    let offset = 0;
    let count = 0;
    yield send('BEGIN_ACK', txn, { next_offset: 0, ack_every: 8 });
    while (offset < data.length) {
      const f = yield* expect('DATA');
      f.data.copy(data, offset);
      offset += f.data.length;
      count++;
      if (count === 8 || offset === data.length) { count = 0; yield send('ACK', txn, { next_offset: offset, status: 0 }); }
    }
    yield* expect('COMMIT');
    if (crc32(data) !== begin.crc32) { yield* this.abort(txn, 0); return { error: 'crc' }; }
    yield send('COMMIT_ACK', txn, { rev: 0, seq: 0, result: 0 });
    return { data };
  }

  *rollback(onPrompt = 'prompt accept') {
    yield send('ROLLBACK', 0);
    let reply = decodeFrame(yield { recv: true });
    if (reply.type === 'PROMPT') {
      yield { env: onPrompt };
      reply = decodeFrame(yield { recv: true });
    }
    return reply;
  }

  *party(op, key = Buffer.alloc(16)) {
    yield send('PARTY', 0, { op, key });
    return yield* expect('PARTY_ACK');
  }

  *setup(op, role = 0) {
    yield send('SETUP', 0, { op, role });
    return yield* expect('SETUP_ACK');
  }

  *bye() { yield send('BYE', 0); }
}
