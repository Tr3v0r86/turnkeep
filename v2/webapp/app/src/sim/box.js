// @ts-check
// A simulated box: the receiver side of TRANSFER-PROTOCOL.md (2.4 to 4.1) and pack document 3.2, 3.3.
// Time only moves through advance(ms). Flash write order and power loss are not modelled.
import { equal, fromHex } from '../core/bytes.js';
import { crc32 } from '../core/crc32.js';
import { T, E, encodeFrame, decodeFrame } from '../core/frames.js';
import { PackError, decodePack, decodePlay, decodeBundle, encodePlay, encodeBundle, canonPlay, freshPlay } from '../core/pack.js';
import { reconcile, arithmetic } from '../core/rules.js';

const CAPS = { 1: 4096, 2: 256, 3: 4353 };
const ALLOWED_FLAGS = { 1: 1, 2: 2, 3: 2 };
const ACK_EVERY = 8;

/** @param {{epoch?:number, active?:null|{packBytes:Uint8Array, play:any}, window?:number, carrier?:'sim'|'ble'|'usb'}} [opts] */
export function createSimBox({ epoch = 0x5eed, active = null, window = 0, carrier = 'sim' } = {}) {
  const usb = carrier === 'usb';
  const slots = [active ? { packBytes: active.packBytes, play: active.play } : null, null];
  let act = active ? 0 : -1;

  let linked = false;
  let linkMax = 20;
  let open = window > 0;
  let windowMs = window;
  let gestureAge = 0;
  let connectedAge = 0;
  let idleAge = 0;
  let succeeded = false;

  let hello = false;
  let lastTxn = 0;
  /** @type {any} transfer, read or rollback in progress */
  let xfer = null;
  /** @type {any} receiving transfer kept for resume */
  let suspended = null;
  /** @type {null|{txn:number, frame:Uint8Array}} */
  let final = null;
  /** @type {Uint8Array[]} */
  let out = [];

  const current = () => (act < 0 ? null : slots[act]);
  const activePack = () => (current() ? decodePack(current().packBytes) : null);
  const activeRev = () => activePack()?.rev || 0;
  const curSeq = () => current()?.play.seq || 0;
  const seqHigh = () => Math.max(0, ...slots.map((s) => s?.play.seq || 0));
  const frameMax = () => (usb ? 244 : Math.min(244, Math.max(20, linkMax)));
  const flush = () => { const o = out; out = []; return o; };
  const send = (/** @type {any} */ type, /** @type {number} */ txn, /** @type {any} */ fields) => {
    const frame = encodeFrame(type, txn, fields);
    out.push(frame);
    return frame;
  };
  const error = (/** @type {keyof typeof E} */ name, /** @type {number} */ txn, detail = 0) =>
    send('ERROR', txn, { code: E[name], detail });
  /** An ERROR that ends a transfer is its final reply. */
  const failTransfer = (/** @type {keyof typeof E} */ name, /** @type {number} */ txn, detail = 0) => {
    xfer = null;
    final = { txn, frame: error(name, txn, detail) };
  };

  function endSession() {
    hello = false;
    lastTxn = 0;
    final = null;
    xfer = null;
  }
  function suspend() {
    if (xfer?.kind === 'in' && !xfer.prompt) suspended = xfer;
    else if (xfer?.kind === 'in') suspended = { ...xfer, prompt: null };
    xfer = null;
  }
  function closeLink() {
    open = false;
    windowMs = 0;
    suspended = null;
    succeeded = false;
  }
  /** The link is gone: 4.1 decides what happens to the window. */
  function unlink() {
    if (!linked) return;
    suspend();
    endSession();
    linked = false;
    if (succeeded) closeLink();
    else if (open) windowMs = Math.max(windowMs, 20000);
  }
  /** The box itself ends the connection. */
  function dropByBox(closeWindow) {
    const was = linked;
    if (closeWindow) closeLink();
    unlink();
    if (was) api.onDrop?.();
  }

  // ---- frames ----

  function onHello(/** @type {any} */ f) {
    if (f.protocol !== 2) return error('E_PROTOCOL', 0, 2);
    suspend();
    endSession();
    hello = true;
    linked = true;
    send('HELLO_ACK', 0, {
      protocol: 2, frame_max: frameMax(), obj_max: 4608, link: open ? 1 : 0, window_left: open ? Math.ceil(windowMs / 1000) : 0,
      firmware: Uint8Array.of(2, 0, 0), pack_major: 2, caps: 1, epoch,
    });
  }

  function onStat() {
    const a = current();
    const other = act < 0 ? null : slots[1 - act];
    send('STAT_ACK', 0, {
      slots: (a ? 1 : 0) | (other ? 2 : 0),
      cid: a ? fromHex(activePack().cid) : new Uint8Array(8),
      rev: activeRev(),
      seq: curSeq(),
    });
  }

  /** The table in 2.4 for BEGIN and GET. True if the request is new and may be processed. */
  function newRequest(/** @type {any} */ f, /** @type {Uint8Array} */ frame) {
    if (xfer && xfer.txn === f.txn) {
      if (f.type === 'BEGIN' && xfer.kind === 'in' && equal(xfer.body, frame.slice(2, 18))) {
        send('BEGIN_ACK', f.txn, { next_offset: xfer.offset, ack_every: ACK_EVERY });
      } else if (f.type === 'GET' && xfer.kind === 'out') {
        if (!xfer.acked) out.push(xfer.begin);
      } else error('E_BUSY', f.txn);
      return false;
    }
    if (xfer) { error('E_BUSY', f.txn); return false; }
    if (f.txn <= lastTxn) { error('E_BAD_STATE', f.txn, frame[0]); return false; }
    return true;
  }

  function conflict(/** @type {any} */ x) {
    if (x.expectRev !== activeRev()) return 'E_REV_CONFLICT';
    if (x.object !== 1 && !(x.flags & 2) && x.baseSeq !== curSeq()) return 'E_SEQ_CONFLICT';
    return null;
  }

  function onBegin(/** @type {any} */ f, /** @type {Uint8Array} */ frame) {
    if (!open) return error('E_NOT_AUTHORISED', f.txn);
    if (!newRequest(f, frame)) return;
    lastTxn = f.txn;
    if (!CAPS[f.object]) return error('E_UNSUPPORTED', f.txn, f.object);
    if (f.flags & ~ALLOWED_FLAGS[f.object]) return error('E_UNSUPPORTED', f.txn, f.flags);
    if (f.length === 0) return error('E_LENGTH', f.txn);
    if (f.length > CAPS[f.object]) return error('E_TOO_LARGE', f.txn, f.object);
    if (f.object === 2 && !current()) return error('E_NO_OBJECT', f.txn, 2);
    const x = { object: f.object, flags: f.flags, expectRev: f.expect_rev, baseSeq: f.base_seq };
    const bad = conflict(x);
    if (bad) return error(bad, f.txn);
    const body = frame.slice(2, 18);
    const resume = suspended && equal(suspended.body, body) ? suspended : null;
    suspended = null;
    xfer = {
      ...x, kind: 'in', txn: f.txn, body, length: f.length, crc: f.crc32,
      buffer: resume ? resume.buffer : new Uint8Array(f.length), offset: resume ? resume.offset : 0,
      count: 0, rejectedAgo: null, age: 0, quiet: 0, prompt: null,
    };
    send('BEGIN_ACK', f.txn, { next_offset: xfer.offset, ack_every: ACK_EVERY });
  }

  function onData(/** @type {any} */ f) {
    const x = xfer;
    if (!x || x.kind !== 'in' || x.txn !== f.txn) {
      if (f.txn > lastTxn) error('E_BAD_STATE', f.txn, T.DATA);
      return;
    }
    if (x.prompt) return;
    x.quiet = 0;
    if (f.offset !== x.offset) {
      if (x.rejectedAgo === null || x.rejectedAgo >= 500) {
        x.rejectedAgo = 0;
        x.count = 0;
        send('ACK', f.txn, { next_offset: x.offset, status: 1 });
      }
      return;
    }
    if (f.offset + f.data.length > x.length) return failTransfer('E_LENGTH', f.txn);
    x.buffer.set(f.data, x.offset);
    x.offset += f.data.length;
    x.rejectedAgo = null;
    if (++x.count >= ACK_EVERY || x.offset === x.length) {
      x.count = 0;
      send('ACK', f.txn, { next_offset: x.offset, status: 0 });
    }
  }

  function onCommit(/** @type {any} */ f) {
    const x = xfer;
    if (!x || x.kind !== 'in' || x.txn !== f.txn) {
      if (final && final.txn === f.txn) out.push(final.frame);
      else if (f.txn > lastTxn) error('E_BAD_STATE', f.txn, T.COMMIT);
      return;
    }
    if (x.prompt) return;
    try {
      commit(x);
    } catch (e) {
      if (!(e instanceof PackError)) throw e;
      failTransfer(/** @type {any} */ (e.code), x.txn, e.detail);
    }
  }

  function commitAck(/** @type {number} */ txn, /** @type {number} */ result) {
    xfer = null;
    succeeded = true;
    final = { txn, frame: send('COMMIT_ACK', txn, { rev: activeRev(), seq: curSeq(), result }) };
  }

  /** Steps a to h of 3.3. */
  function commit(/** @type {any} */ x) {
    if (x.offset !== x.length) throw new PackError('E_LENGTH', 0);
    if (crc32(x.buffer) !== x.crc) throw new PackError('E_CRC', 0);
    const a = current();
    const old = activePack();
    const reset = x.object === 1 && (x.flags & 1) !== 0;
    if (x.object === 1 && !reset && a && equal(x.buffer, a.packBytes)) return commitAck(x.txn, 1);

    let pack = old;
    let packBytes = a?.packBytes;
    /** @type {any} */
    let supplied = null;
    if (x.object === 1) {
      packBytes = x.buffer.slice();
      pack = decodePack(packBytes);
    } else if (x.object === 2) supplied = decodePlay(x.buffer, old);
    else ({ pack, play: supplied, packBytes } = decodeBundle(x.buffer));
    const bad = conflict(x);
    if (bad) throw new PackError(bad, 0);

    const same = !!old && pack.cid === old.cid;
    let play;
    let reasons = 0;
    if (supplied) play = { ...supplied, pack_rev: pack.rev };
    else if (same && !reset) {
      const merged = reconcile(old, a.play, pack);
      play = merged.state;
      if (merged.lossy) reasons |= 4;
    } else play = freshPlay(pack, 0);
    if (a) {
      if (!same) reasons |= 1;
      if (reset || x.object !== 1) reasons |= 2;
      if (x.object !== 2 && same && pack.rev <= old.rev && !equal(packBytes, a.packBytes)) reasons |= 8;
    }

    const activate = () => {
      const stored = { packBytes, play: canonPlay({ ...play, seq: seqHigh() + 1 }) };
      if (x.object === 2) slots[act] = stored;
      else {
        const target = act < 0 ? 0 : 1 - act;
        slots[target] = stored;
        act = target;
      }
      commitAck(x.txn, 0);
    };
    if (reasons) ask(x, reasons, pack, activate, play);
    else activate();
  }

  function ask(/** @type {any} */ x, /** @type {number} */ reasons, /** @type {any} */ pack, /** @type {()=>void} */ apply, /** @type {any} */ play) {
    x.prompt = { reasons, msLeft: 20000, pack, apply, play };
    send('PROMPT', x.txn, { reasons, seconds: 20 });
  }

  function onRollback() {
    if (!open) return error('E_NOT_AUTHORISED', 0);
    if (xfer) return error('E_BUSY', 0);
    if (act < 0 || !slots[1 - act]) return error('E_NO_OBJECT', 0, 0);
    xfer = { kind: 'rollback', txn: 0, age: 0, quiet: 0 };
    ask(xfer, 16, decodePack(slots[1 - act].packBytes), () => {
      const target = 1 - act;
      slots[target] = { packBytes: slots[target].packBytes, play: { ...slots[target].play, seq: seqHigh() + 1 } };
      act = target;
      xfer = null;
      suspended = null;
      succeeded = true;
      send('ROLLBACK_ACK', 0, { rev: activeRev(), seq: curSeq() });
    }, slots[1 - act].play);
  }

  function onGet(/** @type {any} */ f, /** @type {Uint8Array} */ frame) {
    if (!open) return error('E_NOT_AUTHORISED', f.txn);
    if (!newRequest(f, frame)) return;
    lastTxn = f.txn;
    if (!CAPS[f.object]) return error('E_UNSUPPORTED', f.txn, f.object);
    const a = current();
    if (!a) return error('E_NO_OBJECT', f.txn, f.object);
    const data = f.object === 1 ? a.packBytes.slice() : f.object === 2 ? encodePlay(a.play) : encodeBundle(a.packBytes, encodePlay(a.play));
    const begin = send('BEGIN', f.txn, {
      object: f.object, flags: 0, length: data.length, crc32: crc32(data), expect_rev: activeRev(), base_seq: curSeq(),
    });
    xfer = { kind: 'out', txn: f.txn, data, begin, acked: false, offset: 0, every: ACK_EVERY, age: 0, quiet: 0 };
  }

  /** BEGIN_ACK, ACK and COMMIT_ACK while the box is the sender. */
  function onReadReply(/** @type {any} */ f, /** @type {number} */ typeByte) {
    const x = xfer;
    if (!x || x.kind !== 'out' || x.txn !== f.txn) {
      if (f.txn > lastTxn) error('E_BAD_STATE', f.txn, typeByte);
      return;
    }
    x.quiet = 0;
    if (f.type === 'COMMIT_ACK') { xfer = null; return; }
    if (f.type === 'BEGIN_ACK') { x.acked = true; x.every = f.ack_every; }
    x.offset = f.next_offset;
    if (f.type === 'ACK' && f.status === 0 && x.offset === x.data.length) { send('COMMIT', x.txn, {}); return; }
    const chunk = frameMax() - 4;
    for (let i = 0, at = x.offset; i < x.every && at < x.data.length; i++, at += chunk) {
      send('DATA', x.txn, { offset: at, data: x.data.slice(at, at + chunk) });
    }
  }

  function handle(/** @type {Uint8Array} */ frame) {
    const f = decodeFrame(frame);
    if (f.error) return error('E_BAD_FRAME', f.txn, f.typeByte);
    idleAge = 0;
    if (f.type === 'HELLO') return onHello(f);
    if (!hello) return error('E_BAD_STATE', f.txn, frame[0]);
    switch (f.type) {
      case 'STAT': return onStat();
      case 'BYE':
        closeLink();
        endSession();
        linked = false;
        return;
      case 'ABORT':
        if (xfer && xfer.txn === f.txn) {
          if (f.mode === 1) suspend(); else xfer = null;
        }
        if (f.mode === 0) suspended = null;
        return send('ABORT_ACK', f.txn, {});
      case 'BEGIN': return onBegin(f, frame);
      case 'GET': return onGet(f, frame);
      case 'DATA': return onData(f);
      case 'COMMIT': return onCommit(f);
      case 'ACK':
      case 'BEGIN_ACK': return onReadReply(f, frame[0]);
      case 'COMMIT_ACK':
        if (xfer?.kind === 'out' && xfer.txn === f.txn) xfer = null;
        return;
      case 'ROLLBACK': return onRollback();
      default: return error('E_BAD_FRAME', f.txn, frame[0]);
    }
  }

  const api = {
    /** Called when the box ends the connection itself. @type {null|(()=>void)} */
    onDrop: null,

    connect(/** @type {number} */ size) {
      endSession();
      linkMax = size;
      linked = !usb;
      connectedAge = 0;
      idleAge = 0;
      return flush();
    },
    disconnect() {
      unlink();
      return flush();
    },
    receive(/** @type {Uint8Array} */ frame) {
      handle(frame);
      return flush();
    },
    advance(/** @type {number} */ ms) {
      if (open) {
        gestureAge += ms;
        if (!linked) {
          windowMs -= ms;
          if (windowMs <= 0) closeLink();
        }
        if (open && gestureAge >= 600000 && !xfer?.prompt) dropByBox(true);
      }
      if (linked) {
        connectedAge += ms;
        idleAge += ms;
        if (!hello && connectedAge >= 30000) dropByBox(false);
        else if (hello && idleAge >= 120000) dropByBox(true);
      }
      const x = xfer;
      if (x?.prompt) {
        x.prompt.msLeft -= ms;
        if (x.prompt.msLeft <= 0) failTransfer('E_PROMPT_TIMEOUT', x.txn);
      } else if (x) {
        x.age += ms;
        x.quiet += ms;
        if (x.rejectedAgo !== null && x.rejectedAgo !== undefined) x.rejectedAgo += ms;
        const total = x.age >= 120000;
        if (total || x.quiet >= 5000) {
          if (x.kind === 'in') error('E_TIMEOUT', x.txn, total ? 1 : 0);
          suspend();
        }
      }
      return flush();
    },
    openWindow() {
      open = true;
      windowMs = 60000;
      gestureAge = 0;
      succeeded = false;
    },
    closeWindow() {
      dropByBox(true);
    },
    /** Hold plus on a prompt. */
    accept() {
      if (xfer?.prompt) xfer.prompt.apply();
      return flush();
    },
    /** Tap minus on a prompt. */
    decline() {
      if (xfer?.prompt) failTransfer('E_USER_DECLINED', xfer.txn, 0);
      return flush();
    },
    /** Play at the table: n damage on the active character. */
    damage(/** @type {number} */ n) {
      const a = current();
      // Input is frozen while a push is arriving or a prompt is up (protocol 3.3).
      if (!a || xfer?.kind === 'in' || xfer?.kind === 'rollback') return;
      const next = arithmetic(activePack(), a.play, 'damage', n);
      if (JSON.stringify(next) !== JSON.stringify(canonPlay(a.play))) slots[act] = { packBytes: a.packBytes, play: { ...next, seq: seqHigh() + 1 } };
    },
    snapshot() {
      const view = (/** @type {any} */ s) => (s ? { packBytes: s.packBytes, pack: decodePack(s.packBytes), play: canonPlay(s.play) } : null);
      return {
        epoch,
        active: view(current()),
        rollback: view(act < 0 ? null : slots[1 - act]),
        windowMs: open ? windowMs : 0,
        link: open ? 1 : 0,
        linked,
        succeeded,
        receiving: xfer?.kind === 'in' ? { offset: xfer.offset, length: xfer.length } : null,
        prompt: xfer?.prompt ? { reasons: xfer.prompt.reasons, msLeft: xfer.prompt.msLeft, pack: xfer.prompt.pack, play: xfer.prompt.play } : null,
      };
    },
  };
  return api;
}
