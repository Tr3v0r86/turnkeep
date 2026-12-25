// @ts-check
// A simulated box: the receiver side of TRANSFER-PROTOCOL.md (2.4 to 4.1) and pack document 3.2, 3.3.
// Time only moves through advance(ms). Flash write order and power loss are not modelled.
import { equal, fromHex } from '../core/bytes.js';
import { crc32 } from '../core/crc32.js';
import { T, E, encodeFrame, decodeFrame } from '../core/frames.js';
import { PackError, decodePack, decodePlay, decodeBundle, encodePlay, encodeBundle, canonPlay, freshPlay } from '../core/pack.js';
import { reconcile, arithmetic } from '../core/rules.js';
import { KIND } from '../core/log.js';
import { ART_LEN, ART_REMOVE, ART_SIDE } from '../core/portrait.js';
import { tagFor } from '../core/party.js';

const CAPS = { 1: 4096, 2: 256, 3: 4353, 4: ART_LEN };
const ALLOWED_FLAGS = { 1: 1, 2: 2, 3: 2, 4: 0 };
const LOG_KEPT = 128;
const ACK_EVERY = 8;

/**
 * old: a box from before round 3, without PARTY, SETUP and objects 4 and 5.
 * @param {{epoch?:number, active?:null|{packBytes:Uint8Array, play:any}, window?:number, carrier?:'sim'|'ble'|'usb', old?:boolean}} [opts]
 */
export function createSimBox({ epoch = 0x5eed, active = null, window = 0, carrier = 'sim', old = false } = {}) {
  const usb = carrier === 'usb';
  const slots = [active ? { packBytes: active.packBytes, play: active.play } : null, null];
  let act = active ? 0 : -1;
  /** @type {Uint8Array|null} */
  let partyKey = null;
  let role = 0;
  /** @type {Map<string, {crc:number, bytes:Uint8Array}>} */
  const art = new Map();
  /** @type {{next:number, entries:any[]}} */
  const log = { next: 0, entries: [] };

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

  function logAdd(/** @type {number} */ kind, /** @type {number} */ amount, /** @type {any} */ play) {
    log.entries.push({ kind, arg: 0, amount, hp: play.hp, temp: play.temp || 0 });
    log.entries.splice(0, log.entries.length - LOG_KEPT);
    log.next++;
  }
  /** A different character empties the log; a new sheet for the same one is an event. */
  function logSwitch(/** @type {string} */ oldCid, /** @type {boolean} */ sheet) {
    if (oldCid !== activePack().cid) log.entries = [];
    else if (sheet) logAdd(KIND.sheet, 0, current().play);
  }
  function logBytes() {
    const out = new Uint8Array(16 + 8 * log.entries.length);
    const view = new DataView(out.buffer);
    out.set([1, log.entries.length, 8]);
    view.setUint32(4, log.next, true);
    out.set(fromHex(activePack().cid), 8);
    log.entries.forEach((e, i) => {
      const at = 16 + 8 * i;
      out.set([e.kind, e.arg], at);
      [e.amount, e.hp, e.temp].forEach((n, k) => view.setUint16(at + 2 + 2 * k, n, true));
    });
    return out;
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
    if ((x.object === 2 || x.object === 3) && !(x.flags & 2) && x.baseSeq !== curSeq()) return 'E_SEQ_CONFLICT';
    return null;
  }

  function onBegin(/** @type {any} */ f, /** @type {Uint8Array} */ frame) {
    if (!open) return error('E_NOT_AUTHORISED', f.txn);
    if (!newRequest(f, frame)) return;
    lastTxn = f.txn;
    if (!(old ? [1, 2, 3] : [1, 2, 3, 4]).includes(f.object)) return error('E_UNSUPPORTED', f.txn, f.object);
    if (f.flags & ~ALLOWED_FLAGS[f.object]) return error('E_UNSUPPORTED', f.txn, f.flags);
    if (f.length === 0) return error('E_LENGTH', f.txn);
    if (f.length > CAPS[f.object]) return error('E_TOO_LARGE', f.txn, f.object);
    if ((f.object === 2 || f.object === 4) && !current()) return error('E_NO_OBJECT', f.txn, f.object);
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
    if (x.object === 4) return commitArt(x);
    const a = current();
    const was = activePack();
    const reset = x.object === 1 && (x.flags & 1) !== 0;
    if (x.object === 1 && !reset && a && equal(x.buffer, a.packBytes)) return commitAck(x.txn, 1);

    let pack = was;
    let packBytes = a?.packBytes;
    /** @type {any} */
    let supplied = null;
    if (x.object === 1) {
      packBytes = x.buffer.slice();
      pack = decodePack(packBytes);
    } else if (x.object === 2) supplied = decodePlay(x.buffer, was);
    else ({ pack, play: supplied, packBytes } = decodeBundle(x.buffer));
    const bad = conflict(x);
    if (bad) throw new PackError(bad, 0);

    const same = !!was && pack.cid === was.cid;
    let play;
    let reasons = 0;
    if (supplied) play = { ...supplied, pack_rev: pack.rev };
    else if (same && !reset) {
      const merged = reconcile(was, a.play, pack);
      play = merged.state;
      if (merged.lossy) reasons |= 4;
    } else play = freshPlay(pack, 0);
    if (a) {
      if (!same) reasons |= 1;
      if (reset || x.object !== 1) reasons |= 2;
      if (x.object !== 2 && same && pack.rev <= was.rev && !equal(packBytes, a.packBytes)) reasons |= 8;
    }

    const activate = () => {
      const stored = { packBytes, play: canonPlay({ ...play, seq: seqHigh() + 1 }) };
      const oldCid = was?.cid;
      if (x.object === 2) slots[act] = stored;
      else {
        const target = act < 0 ? 0 : 1 - act;
        slots[target] = stored;
        act = target;
      }
      if (oldCid) logSwitch(oldCid, x.object !== 2);
      commitAck(x.txn, 0);
    };
    if (reasons) ask(x, reasons, pack, activate, play);
    else activate();
  }

  function ask(/** @type {any} */ x, /** @type {number} */ reasons, /** @type {any} */ pack, /** @type {()=>void} */ apply, /** @type {any} */ play) {
    x.prompt = { reasons, msLeft: 20000, pack, apply, play };
    send('PROMPT', x.txn, { reasons, seconds: 20 });
  }

  /** ROUND3-SPEC.md 4.3. A portrait changes no seq or play state. */
  function commitArt(/** @type {any} */ x) {
    const b = x.buffer;
    const remove = b.length === ART_REMOVE && b[2] === 0 && b[3] === 0;
    const full = b.length === ART_LEN && b[2] === ART_SIDE && b[3] === ART_SIDE;
    if (!(remove || full) || b[0] !== 1 || b[1] !== 1) throw new PackError('E_DECODE', 0);
    const cid = activePack().cid;
    if (!equal(b.subarray(4, 12), fromHex(cid))) throw new PackError('E_CID_MISMATCH', 0);
    if (x.expectRev !== activeRev()) throw new PackError('E_REV_CONFLICT', 0);
    const held = art.get(cid);
    if (remove ? !held : held?.crc === x.crc) return commitAck(x.txn, 1);
    if (remove) art.delete(cid);
    else {
      if (!held && art.size === 2) art.delete([...art.keys()].find((k) => k !== cid));
      art.set(cid, { crc: x.crc, bytes: b.slice() });
    }
    commitAck(x.txn, 0);
  }

  /** PARTY-LINK.md 5.1. */
  function onParty(/** @type {any} */ f) {
    if (!open) return error('E_NOT_AUTHORISED', f.txn);
    if (xfer) return error('E_BUSY', f.txn);
    if (f.op > 2 || (f.op === 1 && f.key.every((b) => b === 0))) return error('E_UNSUPPORTED', f.txn, f.op);
    if (f.op !== 0) {
      partyKey = f.op === 1 ? f.key.slice() : null;
      succeeded = true;
    }
    send('PARTY_ACK', 0, { state: partyKey ? 1 : 0, tag: partyKey ? parseInt(tagFor(partyKey), 16) : 0 });
  }

  /** ROUND3-SPEC.md 4.1. */
  function onSetup(/** @type {any} */ f) {
    if (!open) return error('E_NOT_AUTHORISED', f.txn);
    if (xfer) return error('E_BUSY', f.txn);
    if (f.op > 1) return error('E_UNSUPPORTED', f.txn, f.op);
    if (f.role > 1) return error('E_UNSUPPORTED', f.txn, f.role);
    if (f.op === 1) {
      role = f.role;
      succeeded = true;
    }
    const held = current() && art.get(activePack().cid);
    send('SETUP_ACK', 0, { features: 7, role, art_crc32: held ? held.crc : 0, log_next: log.next });
  }

  function onRollback() {
    if (!open) return error('E_NOT_AUTHORISED', 0);
    if (xfer) return error('E_BUSY', 0);
    if (act < 0 || !slots[1 - act]) return error('E_NO_OBJECT', 0, 0);
    xfer = { kind: 'rollback', txn: 0, age: 0, quiet: 0 };
    ask(xfer, 16, decodePack(slots[1 - act].packBytes), () => {
      const target = 1 - act;
      const oldCid = activePack().cid;
      slots[target] = { packBytes: slots[target].packBytes, play: { ...slots[target].play, seq: seqHigh() + 1 } };
      act = target;
      logSwitch(oldCid, false);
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
    if (!(old ? [1, 2, 3] : [1, 2, 3, 5]).includes(f.object)) return error('E_UNSUPPORTED', f.txn, f.object);
    const a = current();
    if (!a) return error('E_NO_OBJECT', f.txn, f.object);
    const data = f.object === 1 ? a.packBytes.slice() : f.object === 2 ? encodePlay(a.play)
      : f.object === 5 ? logBytes() : encodeBundle(a.packBytes, encodePlay(a.play));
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
    if (old && (f.type === 'PARTY' || f.type === 'SETUP')) return error('E_BAD_FRAME', f.txn, frame[0]);
    idleAge = 0;
    if (f.type === 'HELLO') return onHello(f);
    if (!hello) return error('E_BAD_STATE', f.txn, frame[0]);
    switch (f.type) {
      case 'STAT': return onStat();
      case 'PARTY': return onParty(f);
      case 'SETUP': return onSetup(f);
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
        const total = x.age >= (x.object === 4 ? 300000 : 120000);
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
      if (JSON.stringify(next) === JSON.stringify(canonPlay(a.play))) return;
      const lost = a.play.hp + (a.play.temp || 0) - next.hp - (next.temp || 0);
      slots[act] = { packBytes: a.packBytes, play: { ...next, seq: seqHigh() + 1 } };
      if (lost) logAdd(KIND.damage, lost, next);
    },
    snapshot() {
      const view = (/** @type {any} */ s) => (s ? { packBytes: s.packBytes, pack: decodePack(s.packBytes), play: canonPlay(s.play) } : null);
      return {
        epoch,
        role,
        party: !!partyKey,
        art: current() ? art.get(activePack().cid)?.bytes || null : null,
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
