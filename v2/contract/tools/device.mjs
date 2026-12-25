// Reference device side of TRANSFER-PROTOCOL.md, with a simulated clock. Storage is in memory:
// flash write order and power loss (5.2) are not modelled. Each entry point returns the frames emitted.
import { crc32 } from './crc32.mjs';
import { T, E, encodeFrame, decodeFrame } from './frames.mjs';
import { Refuse, decodePack, decodePlay, decodeBundle, encodePlay, encodeBundle, canonPlay, freshPlay } from './pack.mjs';
import { reconcile } from './rules.mjs';
import { encodeLog, KIND } from './log.mjs';
import { tagFor } from './party.mjs';
import { ART_LEN, ART_REMOVE } from './portrait.mjs';

const CAP = { 1: 4096, 2: 256, 3: 4353, 4: ART_LEN }; // what BEGIN accepts
const FLAGS = { 1: 1, 2: 2, 3: 2, 4: 0 };
// What BEGIN and GET know about. An old box (before round 3) has neither object 4 nor 5, nor PARTY, nor SETUP.
const PUSHABLE = [1, 2, 3, 4];
const READABLE = [1, 2, 3, 5];
const OLD_OBJECTS = [1, 2, 3];
const ACK_EVERY = 8;

export class Device {
  // slots: [{ packBytes, play }] x2, act: 0, 1 or null.
  // old: leave out PARTY, SETUP and objects 4 and 5.
  // failStore (settable): the next PARTY, SETUP or portrait write answers E_STORAGE.
  constructor({ slots = [null, null], act = null, epoch = 0x5eed, carrier = 'ble', old = false } = {}) {
    this.old = old;
    this.failStore = false;
    this.writes = 0; // party key, role and portrait writes
    this.partyKey = null;
    this.role = 0;
    this.art = new Map(); // cid -> { crc, bytes }
    this.log = { next: 0, entries: [] };
    this.slots = slots.slice();
    this.act = act;
    this.epoch = epoch;
    this.carrier = carrier;
    this.now = 0;
    this.windowLeft = carrier === 'usb' ? 0 : 42000;
    this.connected = false;
    this.linkMax = 20;
    this.out = [];
    this.resetSession();
    this.suspended = null;
    this.succeeded = false;
  }

  resetSession() {
    this.hello = false;
    this.lastTxn = 0;
    this.xfer = null;
    this.final = null;
  }
  get active() { return this.act === null ? null : this.slots[this.act]; }
  get pack() { return this.active ? decodePack(this.active.packBytes) : null; }
  get rev() { return this.active ? this.pack.rev : 0; }
  get seq() { return Math.max(0, ...this.slots.map((s) => (s ? s.play.seq : 0))); }
  get curSeq() { return this.active ? this.active.play.seq : 0; }
  get windowOpen() { return this.windowLeft > 0; }

  send(type, txn, fields) { this.out.push(encodeFrame(type, txn, fields)); }
  error(code, txn, detail = 0) { this.send('ERROR', txn, { code: E[code], detail }); }
  flush() { const o = this.out; this.out = []; return o; }

  // ---- link events ----
  connect(frameMax) { this.connected = true; this.linkMax = frameMax; this.resetSession(); return this.flush(); }
  disconnect() {
    this.suspend();
    this.connected = false;
    this.resetSession();
    if (this.succeeded) this.windowLeft = 0;
    else if (this.windowLeft > 0) this.windowLeft = Math.max(this.windowLeft, 20000);
    this.succeeded = false;
    return this.flush();
  }
  openWindow() { this.windowLeft = 60000; this.succeeded = false; return this.flush(); }

  suspend() {
    const x = this.xfer;
    // Only a receiving transfer is kept; a timed-out or interrupted read is dropped.
    if (x && x.dir === 'in') this.suspended = x;
    this.xfer = null;
  }

  wait(ms) {
    this.now += ms;
    const x = this.xfer;
    if (!this.connected && this.windowLeft > 0) this.windowLeft = Math.max(0, this.windowLeft - ms);
    if (x && x.prompt) {
      if (this.now >= x.prompt.until) { this.xfer = null; this.finish(x.txn, () => this.error('E_PROMPT_TIMEOUT', x.txn)); }
    } else if (x && x.rollback === undefined) {
      const total = this.now - x.began >= (x.object === 4 ? 300000 : 120000);
      if (total || this.now - x.heard >= 5000) {
        if (x.dir === 'in') this.error('E_TIMEOUT', x.txn, total ? 1 : 0);
        this.suspend();
      }
    }
    return this.flush();
  }

  // Send the final reply of a transfer and remember it for a repeated COMMIT.
  finish(txn, emit) {
    const before = this.out.length;
    emit();
    if (txn) this.final = { txn, frames: this.out.slice(before) };
  }

  receive(frame) {
    const f = decodeFrame(frame);
    if (this.old && (f.type === 'PARTY' || f.type === 'SETUP')) this.error('E_BAD_FRAME', f.txn, frame[0]);
    else if (f.error) this.error('E_BAD_FRAME', f.txn, f.typeByte);
    else this.handle(f, frame);
    return this.flush();
  }

  handle(f, frame) {
    if (f.type === 'HELLO') return this.onHello(f);
    if (!this.hello) return this.error('E_BAD_STATE', f.txn, frame[0]);
    switch (f.type) {
      case 'STAT': return this.onStat();
      case 'PARTY': return this.onParty(f);
      case 'SETUP': return this.onSetup(f);
      case 'BYE': this.xfer = null; this.suspended = null; this.windowLeft = 0; this.resetSession(); return undefined;
      case 'ABORT': return this.onAbort(f);
      case 'BEGIN': return this.onBegin(f, frame);
      case 'GET': return this.onGet(f);
      case 'DATA': return this.onData(f);
      case 'ACK': case 'BEGIN_ACK': return this.onReadReply(f, frame);
      case 'COMMIT': return this.onCommit(f);
      case 'COMMIT_ACK': if (this.xfer && this.xfer.dir === 'out' && this.xfer.txn === f.txn) this.xfer = null; return undefined;
      case 'ROLLBACK': return this.onRollback();
      default: return this.error('E_BAD_FRAME', f.txn, frame[0]);
    }
  }

  onHello(f) {
    if (f.protocol !== 2) return this.error('E_PROTOCOL', 0, 2);
    this.suspend();
    this.resetSession();
    this.hello = true;
    const open = this.windowOpen;
    this.send('HELLO_ACK', 0, {
      protocol: 2, frame_max: this.carrier === 'usb' ? 244 : this.linkMax, obj_max: 4608, link: open ? 1 : 0,
      window_left: Math.ceil(this.windowLeft / 1000), firmware: [2, 0, 0], pack_major: 2, caps: 1, epoch: this.epoch,
    });
    this.connected = true;
    return undefined;
  }

  onStat() {
    const a = this.active;
    const other = this.act === null ? null : this.slots[1 - this.act];
    this.send('STAT_ACK', 0, {
      slots: (a ? 1 : 0) | (other ? 2 : 0),
      cid: a ? Buffer.from(this.pack.cid, 'hex') : Buffer.alloc(8),
      rev: this.rev, seq: this.curSeq,
    });
  }

  // PARTY-LINK.md 5.1.
  onParty(f) {
    if (!this.windowOpen) return this.error('E_NOT_AUTHORISED', f.txn);
    if (this.xfer) return this.error('E_BUSY', f.txn);
    if (f.op > 2 || (f.op === 1 && f.key.every((b) => b === 0))) return this.error('E_UNSUPPORTED', f.txn, f.op);
    if (f.op !== 0) {
      const next = f.op === 1 ? Buffer.from(f.key) : null;
      const same = next ? !!this.partyKey && next.equals(this.partyKey) : !this.partyKey;
      if (!same) {
        if (this.failStore) return this.error('E_STORAGE', f.txn);
        this.partyKey = next;
        this.writes++;
      }
      this.succeeded = true;
    }
    return this.send('PARTY_ACK', 0, { state: this.partyKey ? 1 : 0, tag: this.partyKey ? parseInt(tagFor(this.partyKey), 16) : 0 });
  }

  // ROUND3-SPEC.md 4.1.
  onSetup(f) {
    if (!this.windowOpen) return this.error('E_NOT_AUTHORISED', f.txn);
    if (this.xfer) return this.error('E_BUSY', f.txn);
    if (f.op > 1) return this.error('E_UNSUPPORTED', f.txn, f.op);
    if (f.role > 1) return this.error('E_UNSUPPORTED', f.txn, f.role);
    if (f.op === 1) {
      if (f.role !== this.role) {
        if (this.failStore) return this.error('E_STORAGE', f.txn);
        this.role = f.role;
        this.writes++;
      }
      this.succeeded = true;
    }
    const held = this.active && this.art.get(this.pack.cid);
    return this.send('SETUP_ACK', 0, { features: 7, role: this.role, art_crc32: held ? held.crc : 0, log_next: this.log.next });
  }

  // The session log only records what the link itself causes: a new sheet. Play events come from buttons.
  logSwitch(oldCid, cid, play, sheet) {
    if (oldCid !== cid) this.log.entries = [];
    else if (sheet) {
      this.log.entries.push({ kind: KIND.sheet, arg: 0, amount: 0, hp: play.hp, temp: play.temp || 0 });
      this.log.entries.splice(0, this.log.entries.length - 128);
      this.log.next++;
    }
  }
  logBytes() { return encodeLog({ next: this.log.next, cid: this.pack.cid, entries: this.log.entries }); }

  onAbort(f) {
    const x = this.xfer;
    if (x && x.txn === f.txn) {
      if (f.mode === 1) this.suspend(); else this.xfer = null;
    }
    if (f.mode === 0) this.suspended = null;
    this.send('ABORT_ACK', f.txn);
  }

  // Checks 4 of 3.3 and the table in 2.4. Returns true if the request is new and may be processed.
  txnRules(f, frame) {
    const x = this.xfer;
    if (x && x.txn === f.txn) {
      if (f.type === 'BEGIN' && x.dir === 'in' && x.body.equals(frame.subarray(2, 18))) {
        this.send('BEGIN_ACK', f.txn, { next_offset: x.offset, ack_every: ACK_EVERY });
      } else if (f.type === 'GET' && x.dir === 'out') {
        if (!x.acked) this.out.push(x.beginFrame);
      } else this.error('E_BUSY', f.txn);
      return false;
    }
    if (x) { this.error('E_BUSY', f.txn); return false; }
    if (f.txn <= this.lastTxn) { this.error('E_BAD_STATE', f.txn, frame[0]); return false; }
    return true;
  }

  onBegin(f, frame) {
    if (!this.windowOpen) return this.error('E_NOT_AUTHORISED', f.txn);
    if (!this.txnRules(f, frame)) return undefined;
    this.lastTxn = f.txn;
    if (!(this.old ? OLD_OBJECTS : PUSHABLE).includes(f.object)) return this.error('E_UNSUPPORTED', f.txn, f.object);
    if (f.flags & ~FLAGS[f.object]) return this.error('E_UNSUPPORTED', f.txn, f.flags);
    if (f.length === 0) return this.error('E_LENGTH', f.txn);
    if (f.length > CAP[f.object]) return this.error('E_TOO_LARGE', f.txn, f.object);
    if ((f.object === 2 || f.object === 4) && !this.active) return this.error('E_NO_OBJECT', f.txn, f.object);
    const conflict = this.conflict(f);
    if (conflict) return this.error(conflict, f.txn);
    const body = Buffer.from(frame.subarray(2, 18));
    const s = this.suspended && this.suspended.body.equals(body) ? this.suspended : null;
    this.suspended = null;
    this.xfer = {
      dir: 'in', txn: f.txn, body, object: f.object, flags: f.flags, length: f.length, crc: f.crc32,
      expect_rev: f.expect_rev, base_seq: f.base_seq, buf: s ? s.buf : Buffer.alloc(f.length), offset: s ? s.offset : 0,
      count: 0, rejectedAt: null, began: this.now, heard: this.now,
    };
    return this.send('BEGIN_ACK', f.txn, { next_offset: this.xfer.offset, ack_every: ACK_EVERY });
  }

  // Checks 8 and 9.
  conflict(x) {
    if (x.expect_rev !== this.rev) return 'E_REV_CONFLICT';
    if ((x.object === 2 || x.object === 3) && !(x.flags & 2) && x.base_seq !== this.curSeq) return 'E_SEQ_CONFLICT';
    return null;
  }

  onData(f) {
    const x = this.xfer;
    if (!x || x.dir !== 'in' || x.txn !== f.txn) {
      if (f.txn > this.lastTxn) this.error('E_BAD_STATE', f.txn, T.DATA);
      return;
    }
    if (x.prompt) return;
    x.heard = this.now;
    if (f.offset !== x.offset) {
      if (x.rejectedAt === null || this.now - x.rejectedAt >= 500) {
        x.rejectedAt = this.now;
        x.count = 0;
        this.send('ACK', f.txn, { next_offset: x.offset, status: 1 });
      }
      return;
    }
    if (f.offset + f.data.length > x.length) { this.xfer = null; this.error('E_LENGTH', f.txn); return; }
    f.data.copy(x.buf, x.offset);
    x.offset += f.data.length;
    x.rejectedAt = null;
    x.count++;
    if (x.count >= ACK_EVERY || x.offset === x.length) {
      x.count = 0;
      this.send('ACK', f.txn, { next_offset: x.offset, status: 0 });
    }
  }

  onCommit(f) {
    const x = this.xfer;
    if (!x || x.dir !== 'in' || x.txn !== f.txn) {
      if (this.final && this.final.txn === f.txn) this.out.push(...this.final.frames);
      else if (f.txn > this.lastTxn) this.error('E_BAD_STATE', f.txn, T.COMMIT);
      return;
    }
    if (x.prompt) return;
    try {
      this.commit(x);
    } catch (e) {
      if (!(e instanceof Refuse)) throw e;
      this.xfer = null;
      this.finish(x.txn, () => this.error(e.code, x.txn, e.detail));
    }
  }

  commit(x) {
    if (x.offset !== x.length) throw new Refuse('E_LENGTH');
    if (crc32(x.buf) !== x.crc) throw new Refuse('E_CRC');
    if (x.object === 4) return this.commitArt(x);
    const reset = x.object === 1 && (x.flags & 1) !== 0;
    const a = this.active;
    const old = a ? this.pack : null;
    if (x.object === 1 && !reset && a && x.buf.equals(a.packBytes)) return this.done(x, 1);
    let pack = old;
    let packBytes = a && a.packBytes;
    let supplied = null;
    if (x.object === 1) { packBytes = Buffer.from(x.buf); pack = decodePack(packBytes); }
    else if (x.object === 2) supplied = decodePlay(x.buf, old);
    else ({ pack, play: supplied, packBytes } = decodeBundle(x.buf));
    const conflict = this.conflict(x);
    if (conflict) throw new Refuse(conflict);

    let play;
    let reasons = 0;
    const same = old && pack.cid === old.cid;
    if (supplied) play = { ...supplied, pack_rev: pack.rev };
    else if (same && !reset) {
      const r = reconcile(old, a.play, pack);
      play = r.state;
      if (r.lossy) reasons |= 4;
    } else play = freshPlay(pack, 0);
    if (a) {
      if (!same) reasons |= 1;
      if (reset || x.object !== 1) reasons |= 2;
      if (x.object !== 2 && same && pack.rev <= old.rev && !packBytes.equals(a.packBytes)) reasons |= 8;
    }
    const activate = () => {
      play = canonPlay({ ...play, seq: this.seq + 1 });
      if (x.object === 2) this.slots[this.act] = { packBytes, play };
      else {
        const s = this.act === null ? 0 : 1 - this.act;
        this.slots[s] = { packBytes, play };
        this.act = s;
      }
      if (old) this.logSwitch(old.cid, pack.cid, play, x.object !== 2);
      this.done(x, 0);
    };
    if (reasons) return this.ask(x, reasons, activate);
    return activate();
  }

  // ROUND3-SPEC.md 4.3. A portrait changes no seq, play state or undo history.
  commitArt(x) {
    const b = x.buf;
    const remove = b.length === ART_REMOVE && b[2] === 0 && b[3] === 0;
    const full = b.length === ART_LEN && b[2] === 128 && b[3] === 128;
    if (!(remove || full) || b[0] !== 1 || b[1] !== 1) throw new Refuse('E_DECODE');
    const cid = this.pack.cid;
    if (b.subarray(4, 12).toString('hex') !== cid) throw new Refuse('E_CID_MISMATCH');
    if (x.expect_rev !== this.rev) throw new Refuse('E_REV_CONFLICT');
    const held = this.art.get(cid);
    if (remove ? !held : held && held.crc === x.crc) return this.done(x, 1);
    if (this.failStore) throw new Refuse('E_STORAGE');
    if (remove) this.art.delete(cid);
    else {
      if (!held && this.art.size === 2) this.art.delete([...this.art.keys()].find((k) => k !== cid));
      this.art.set(cid, { crc: x.crc, bytes: Buffer.from(b) });
    }
    this.writes++;
    return this.done(x, 0);
  }

  done(x, result) {
    this.xfer = null;
    this.succeeded = true;
    this.finish(x.txn, () => this.send('COMMIT_ACK', x.txn, { rev: this.rev, seq: this.curSeq, result }));
  }

  ask(x, reasons, apply) {
    x.prompt = { apply, until: this.now + 20000 };
    this.send('PROMPT', x.txn, { reasons, seconds: 20 });
  }
  promptAccept() {
    const x = this.xfer;
    if (x && x.prompt) x.prompt.apply();
    return this.flush();
  }
  promptDecline() {
    const x = this.xfer;
    if (x && x.prompt) { this.xfer = null; this.finish(x.txn, () => this.error('E_USER_DECLINED', x.txn, 0)); }
    return this.flush();
  }

  onRollback() {
    if (!this.windowOpen) return this.error('E_NOT_AUTHORISED', 0);
    if (this.xfer) return this.error('E_BUSY', 0);
    if (this.act === null || !this.slots[1 - this.act]) return this.error('E_NO_OBJECT', 0, 0);
    this.suspended = null;
    const x = { txn: 0, rollback: true };
    this.xfer = x;
    return this.ask(x, 16, () => {
      const s = 1 - this.act;
      const oldCid = this.pack.cid;
      this.slots[s] = { ...this.slots[s], play: { ...this.slots[s].play, seq: this.seq + 1 } };
      this.act = s;
      this.logSwitch(oldCid, this.pack.cid, this.active.play, false);
      this.xfer = null;
      this.succeeded = true;
      this.send('ROLLBACK_ACK', 0, { rev: this.rev, seq: this.curSeq });
    });
  }

  onGet(f) {
    if (!this.windowOpen) return this.error('E_NOT_AUTHORISED', f.txn);
    if (!this.txnRules(f, Buffer.from([T.GET, f.txn, f.object]))) return undefined;
    this.lastTxn = f.txn;
    if (!(this.old ? OLD_OBJECTS : READABLE).includes(f.object)) return this.error('E_UNSUPPORTED', f.txn, f.object);
    const a = this.active;
    if (!a) return this.error('E_NO_OBJECT', f.txn, f.object);
    const data = f.object === 1 ? Buffer.from(a.packBytes) : f.object === 2 ? encodePlay(a.play)
      : f.object === 5 ? this.logBytes() : encodeBundle(a.packBytes, encodePlay(a.play));
    const beginFrame = encodeFrame('BEGIN', f.txn, {
      object: f.object, flags: 0, length: data.length, crc32: crc32(data), expect_rev: this.rev, base_seq: this.curSeq,
    });
    this.xfer = { dir: 'out', txn: f.txn, data, beginFrame, acked: false, began: this.now, heard: this.now };
    this.out.push(beginFrame);
    return undefined;
  }

  onReadReply(f, frame) {
    const x = this.xfer;
    if (!x || x.dir !== 'out' || x.txn !== f.txn) {
      if (f.txn > this.lastTxn) this.error('E_BAD_STATE', f.txn, frame[0]);
      return;
    }
    x.heard = this.now;
    if (f.type === 'BEGIN_ACK') { x.acked = true; x.every = f.ack_every; x.offset = f.next_offset; this.pump(x); return; }
    x.offset = f.next_offset;
    if (f.status === 0 && x.offset === x.data.length) this.send('COMMIT', x.txn);
    else this.pump(x);
  }
  pump(x) {
    const chunk = (this.carrier === 'usb' ? 244 : this.linkMax) - 4;
    let at = x.offset;
    for (let i = 0; i < x.every && at < x.data.length; i++) {
      const data = x.data.subarray(at, at + chunk);
      this.send('DATA', x.txn, { offset: at, data });
      at += data.length;
    }
  }
}
