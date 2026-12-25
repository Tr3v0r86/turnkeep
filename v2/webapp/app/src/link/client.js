// @ts-check
// Host side of TRANSFER-PROTOCOL.md. No DOM; the transport and clock are injected.
import { crc32 } from '../core/crc32.js';
import { encodeFrame, decodeFrame } from '../core/frames.js';
import { toHex } from '../core/bytes.js';
import { DeviceError, LinkLost, ReplyTimeout, Cancelled, ProtocolMismatch } from './errors.js';

/**
 * A transport carries unwrapped frames. open() must work again after a drop; write() rejects when closed.
 * @typedef {{kind:'ble'|'usb'|'sim', name:string|null, open():Promise<void>, close():Promise<void>,
 *   write(frame:Uint8Array):Promise<void>, onFrame:(f:Uint8Array)=>void, onClose:()=>void}} Transport
 * @typedef {{now():number, setTimeout(fn:()=>void, ms:number):any, clearTimeout(id:any):void}} Clock
 */

/** @type {Clock} */
export const realClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};

const REPLY_MS = 3000;
const ACK_MS = 3000;
const COMMIT_MS = 10000;
const READ_MS = 5000;

/** @param {Transport} transport @param {{clock?:Clock, onLog?:(dir:string, frame:Uint8Array)=>void}} [opts] */
export function createClient(transport, opts = {}) {
  return new Client(transport, opts);
}

export class Client {
  /** @param {Transport} transport */
  constructor(transport, { clock = realClock, onLog = undefined } = {}) {
    this.transport = transport;
    this.clock = clock;
    this.onLog = onLog;
    /** @type {any[]} */
    this.queue = [];
    this.closed = true;
    this.opening = false;
    /** @type {null|(()=>void)} */
    this.wake = null;
    this.txn = 0;
    this.frameMax = 20;
    this.epoch = 0;
    this.busy = false;
    /** @type {null|'discard'|'suspend'} */
    this.cancelMode = null;
    transport.onFrame = (frame) => {
      this.onLog?.('<', frame);
      const f = decodeFrame(frame);
      if (f.error) return;
      this.queue.push(f);
      this.wake?.();
    };
    transport.onClose = () => {
      this.closed = true;
      this.wake?.();
    };
  }

  async open() {
    this.queue = [];
    this.closed = false;
    this.cancelMode = null;
    this.opening = true;
    try {
      await this.transport.open();
    } catch (e) {
      this.closed = true;
      if (e instanceof Cancelled) throw e;
      throw new LinkLost(/** @type {any} */ (e)?.message);
    } finally {
      this.opening = false;
    }
  }

  async close() {
    this.closed = true;
    this.wake?.();
    await this.transport.close();
  }

  /** @param {'discard'|'suspend'} [mode] */
  cancel(mode = 'discard') {
    // A pending open is stopped by closing the transport.
    if (this.opening) {
      Promise.resolve(this.transport.close()).catch(() => {});
      return;
    }
    if (!this.busy) return;
    this.cancelMode = mode;
    this.wake?.();
  }

  /** @param {Uint8Array} frame */
  async _write(frame) {
    if (this.closed) throw new LinkLost();
    this.onLog?.('>', frame);
    try {
      await this.transport.write(frame);
    } catch (e) {
      throw new LinkLost(/** @type {any} */ (e)?.message);
    }
  }

  /**
   * Next frame, or why there is none. Queued frames come before closed or cancel.
   * @param {number} ms @param {boolean} [cancellable]
   * @returns {Promise<any>} a frame, or {timeout:true} or {cancel:true}
   */
  async _next(ms, cancellable = true) {
    const deadline = this.clock.now() + ms;
    for (;;) {
      if (cancellable && this.cancelMode) return { cancel: true };
      if (this.queue.length) return this.queue.shift();
      if (this.closed) throw new LinkLost();
      const left = deadline - this.clock.now();
      if (left <= 0) return { timeout: true };
      await new Promise((resolve) => {
        const id = this.clock.setTimeout(() => done(), left);
        const done = () => {
          this.clock.clearTimeout(id);
          this.wake = null;
          resolve(undefined);
        };
        this.wake = done;
      });
    }
  }

  /** One operation at a time. @template T @param {()=>Promise<T>} fn */
  async _op(fn) {
    if (this.busy) throw new Error('another operation is running');
    this.busy = true;
    this.cancelMode = null;
    this.queue = [];
    try {
      return await fn();
    } finally {
      this.busy = false;
      this.cancelMode = null;
    }
  }

  /** Send a request and wait for its reply, repeating the same bytes once. */
  async _request(/** @type {Uint8Array} */ frame, /** @type {string} */ type, /** @type {number} */ txn, /** @type {string} */ stage) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await this._write(frame);
      const deadline = this.clock.now() + REPLY_MS;
      for (;;) {
        const f = await this._next(deadline - this.clock.now());
        if (f.cancel) return f;
        if (f.timeout) break;
        if (f.txn !== txn) continue;
        if (f.type === 'ERROR') throw new DeviceError(f.code, f.detail, f.txn);
        if (f.type === type) return f;
      }
    }
    throw new ReplyTimeout(stage);
  }

  async _hello() {
    let ack;
    try {
      ack = await this._request(encodeFrame('HELLO', 0, { protocol: 2, flags: 0 }), 'HELLO_ACK', 0, 'hello');
    } catch (e) {
      if (e instanceof DeviceError && e.name === 'E_PROTOCOL') throw new ProtocolMismatch('the protocol version', e.detail);
      throw e;
    }
    if (ack.cancel) throw new Cancelled(this.cancelMode || undefined);
    if (ack.protocol !== 2) throw new ProtocolMismatch('the protocol version', ack.protocol);
    if (ack.pack_major !== 2) throw new ProtocolMismatch('the character format version', ack.pack_major);
    if (!(ack.frame_max >= 20 && ack.frame_max <= 244)) throw new ProtocolMismatch('the frame size', ack.frame_max);
    this.txn = 0;
    this.frameMax = ack.frame_max;
    this.epoch = ack.epoch;
    return ack;
  }

  hello() {
    return this._op(() => this._hello());
  }

  stat() {
    return this._op(async () => {
      const f = await this._request(encodeFrame('STAT', 0), 'STAT_ACK', 0, 'stat');
      if (f.cancel) throw new Cancelled(this.cancelMode || undefined);
      return { slots: f.slots, cid: toHex(f.cid), rev: f.rev, seq: f.seq };
    });
  }

  /** PARTY: op 0 ask, 1 set, 2 clear. Values are passed through; the box refuses bad ones. */
  party(/** @type {number} */ op, /** @type {Uint8Array} */ key = new Uint8Array(16)) {
    return this._op(async () => {
      const f = await this._request(encodeFrame('PARTY', 0, { op, key }), 'PARTY_ACK', 0, 'party');
      if (f.cancel) throw new Cancelled(this.cancelMode || undefined);
      return { state: f.state, tag: f.tag };
    });
  }

  /** SETUP: op 0 ask, 1 set the role (0 player, 1 DM). */
  setup(/** @type {number} */ op = 0, role = 0) {
    return this._op(async () => {
      const f = await this._request(encodeFrame('SETUP', 0, { op, role }), 'SETUP_ACK', 0, 'setup');
      if (f.cancel) throw new Cancelled(this.cancelMode || undefined);
      return { features: f.features, role: f.role, artCrc: f.art_crc32, logNext: f.log_next };
    });
  }

  async _nextTxn() {
    if (this.txn >= 255) await this._hello();
    return ++this.txn;
  }

  /**
   * Send ABORT and wait. A success reply that arrives first wins and is returned.
   * @param {number} txn @param {'discard'|'suspend'} mode @param {string} [success]
   */
  async _abort(txn, mode, success) {
    this.cancelMode = null;
    const frame = encodeFrame('ABORT', txn, { mode: mode === 'suspend' ? 1 : 0, reason: 0 });
    for (let attempt = 0; attempt < 2; attempt++) {
      await this._write(frame);
      const deadline = this.clock.now() + REPLY_MS;
      for (;;) {
        const f = await this._next(deadline - this.clock.now(), false);
        if (f.timeout) break;
        if (f.txn !== txn) continue;
        if (success && f.type === success) return f;
        if (f.type === 'ABORT_ACK') return null;
      }
    }
    throw new ReplyTimeout('abort');
  }

  /**
   * @param {{object?:number, flags?:number, bytes:Uint8Array, expectRev:number, baseSeq?:number,
   *   onProgress?:(offset:number,total:number)=>void, onPrompt?:(reasons:number,seconds:number)=>void,
   *   hooks?:{skipOnce?:number, flipByte?:number}}} args  hooks are for tests only
   * @returns {Promise<{rev:number, seq:number, unchanged:boolean}>}
   */
  push({ object = 1, flags = 0, bytes, expectRev, baseSeq = 0, onProgress, onPrompt, hooks = {} }) {
    return this._op(async () => {
      const txn = await this._nextTxn();
      const begin = await this._request(encodeFrame('BEGIN', txn, {
        object, flags, length: bytes.length, crc32: crc32(bytes), expect_rev: expectRev, base_seq: baseSeq,
      }), 'BEGIN_ACK', txn, 'begin');
      if (begin.cancel) {
        const mode = this.cancelMode || 'discard';
        await this._abort(txn, mode);
        throw new Cancelled(mode);
      }
      const every = begin.ack_every;
      if (!every) throw new ProtocolMismatch('ack_every', 0);
      if (begin.next_offset > bytes.length) throw new ProtocolMismatch('offset', begin.next_offset);

      const sent = bytes.slice();
      if (hooks.flipByte !== undefined) sent[hooks.flipByte] ^= 1;
      const chunk = this.frameMax - 4;
      let offset = begin.next_offset;
      let acked = offset;
      let maxSent = offset;
      let rewinds = 0;
      let skipped = false;

      const handle = (/** @type {any} */ f) => {
        if (f.txn !== txn) return;
        if (f.type === 'ERROR') throw new DeviceError(f.code, f.detail, f.txn);
        if (f.type !== 'ACK') return;
        if (f.next_offset > maxSent) throw new ProtocolMismatch('offset', f.next_offset);
        if (f.status === 1) {
          acked = f.next_offset;
          offset = f.next_offset;
        } else if (f.next_offset > acked) {
          acked = f.next_offset;
          if (offset < acked) offset = acked;
          rewinds = 0;
        }
      };
      const cancelNow = async () => {
        const mode = this.cancelMode || 'discard';
        await this._abort(txn, mode);
        throw new Cancelled(mode);
      };

      while (acked < sent.length) {
        while (this.queue.length) handle(this.queue.shift());
        if (this.cancelMode) await cancelNow();
        if (this.closed) throw new LinkLost();
        if (offset >= sent.length || Math.ceil((offset - acked) / chunk) >= every) {
          if (acked >= sent.length) break;
          const f = await this._next(ACK_MS);
          if (f.cancel) await cancelNow();
          else if (f.timeout) {
            if (++rewinds > 2) {
              await this._abort(txn, 'suspend').catch(() => {});
              throw new ReplyTimeout('data');
            }
            offset = acked;
          } else handle(f);
          continue;
        }
        const data = sent.slice(offset, offset + chunk);
        const at = offset;
        offset += data.length;
        maxSent = Math.max(maxSent, offset);
        if (at === hooks.skipOnce && !skipped) skipped = true;
        else await this._write(encodeFrame('DATA', txn, { offset: at, data }));
        onProgress?.(offset, sent.length);
      }

      const commit = encodeFrame('COMMIT', txn);
      return this._finish(txn, commit, 'COMMIT_ACK', onPrompt, 2);
    });
  }

  /**
   * COMMIT or ROLLBACK: wait for the answer, with a device prompt possibly in between.
   * @param {number} txn @param {Uint8Array} frame @param {string} success
   * @param {((reasons:number, seconds:number)=>void)|undefined} onPrompt @param {number} attempts
   */
  async _finish(txn, frame, success, onPrompt, attempts) {
    try {
      return await this._awaitFinish(txn, frame, success, onPrompt, attempts);
    } catch (e) {
      // From here the box may have acted even though no reply arrived.
      if (e instanceof LinkLost || e instanceof ReplyTimeout) e.commitSent = true;
      throw e;
    }
  }

  async _awaitFinish(txn, frame, success, onPrompt, attempts) {
    const done = (/** @type {any} */ f) => ({ rev: f.rev, seq: f.seq, unchanged: !!(f.result & 1) });
    let wait = COMMIT_MS;
    for (let attempt = 0; attempt < attempts; attempt++) {
      await this._write(frame);
      let deadline = this.clock.now() + wait;
      for (;;) {
        const f = await this._next(deadline - this.clock.now());
        if (f.cancel) {
          const mode = this.cancelMode || 'discard';
          const won = await this._abort(txn, mode, success);
          if (won) return done(won);
          throw new Cancelled(mode);
        }
        if (f.timeout) break;
        if (f.txn !== txn) continue;
        if (f.type === 'ERROR') throw new DeviceError(f.code, f.detail, f.txn);
        if (f.type === success) return done(f);
        if (f.type === 'PROMPT') {
          wait = f.seconds * 1000 + COMMIT_MS;
          deadline = this.clock.now() + wait;
          onPrompt?.(f.reasons, f.seconds);
        }
      }
    }
    throw new ReplyTimeout(success === 'COMMIT_ACK' ? 'commit' : 'rollback');
  }

  /** @param {number} object @returns {Promise<{bytes:Uint8Array, rev:number, seq:number}>} */
  getObject(object) {
    return this._op(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await this._get(object);
        if (result) return result;
      }
      throw new DeviceError(9, 0, this.txn);
    });
  }

  /** @returns {Promise<null|{bytes:Uint8Array, rev:number, seq:number}>} null on a bad CRC */
  async _get(/** @type {number} */ object) {
    const txn = await this._nextTxn();
    const begin = await this._request(encodeFrame('GET', txn, { object }), 'BEGIN', txn, 'get');
    const cancelNow = async () => {
      const mode = this.cancelMode || 'discard';
      await this._abort(txn, 'discard');
      throw new Cancelled(mode);
    };
    if (begin.cancel) await cancelNow();
    const cap = { 1: 4096, 2: 256, 3: 4353, 5: 1040 }[object] || 4608;
    if (!begin.length || begin.length > cap) {
      await this._abort(txn, 'discard');
      throw new ProtocolMismatch('object length', begin.length);
    }
    const data = new Uint8Array(begin.length);
    let offset = 0;
    let count = 0;
    let rejectedAt = -Infinity;
    await this._write(encodeFrame('BEGIN_ACK', txn, { next_offset: 0, ack_every: 8 }));
    for (;;) {
      const f = await this._next(READ_MS);
      if (f.cancel) await cancelNow();
      if (f.timeout) {
        await this._abort(txn, 'discard').catch(() => {});
        throw new ReplyTimeout('read');
      }
      if (f.txn !== txn) continue;
      if (f.type === 'ERROR') throw new DeviceError(f.code, f.detail, f.txn);
      if (f.type === 'DATA') {
        if (f.offset !== offset) {
          if (this.clock.now() - rejectedAt >= 500) {
            rejectedAt = this.clock.now();
            count = 0;
            await this._write(encodeFrame('ACK', txn, { next_offset: offset, status: 1 }));
          }
          continue;
        }
        if (offset + f.data.length > data.length) {
          await this._abort(txn, 'discard');
          throw new ProtocolMismatch('offset', offset + f.data.length);
        }
        data.set(f.data, offset);
        offset += f.data.length;
        rejectedAt = -Infinity;
        if (++count >= 8 || offset === data.length) {
          count = 0;
          await this._write(encodeFrame('ACK', txn, { next_offset: offset, status: 0 }));
        }
      } else if (f.type === 'COMMIT') {
        if (offset !== data.length || crc32(data) !== begin.crc32) {
          await this._abort(txn, 'discard');
          return null;
        }
        await this._write(encodeFrame('COMMIT_ACK', txn, { rev: 0, seq: 0, result: 0 }));
        return { bytes: data, rev: begin.expect_rev, seq: begin.base_seq };
      }
    }
  }

  /** @param {{onPrompt?:(reasons:number,seconds:number)=>void}} [args] */
  rollback({ onPrompt } = {}) {
    return this._op(async () => {
      const r = await this._finish(0, encodeFrame('ROLLBACK', 0), 'ROLLBACK_ACK', onPrompt, 1);
      return { rev: r.rev, seq: r.seq };
    });
  }

  bye() {
    return this._op(() => this._write(encodeFrame('BYE', 0)));
  }
}
