// Test helpers: vector loading, a fake clock, a scripted box and a direct in-memory link.
import { readFileSync, readdirSync } from 'node:fs';
import { toHex, fromHex } from '../src/core/bytes.js';

const root = new URL('../../../contract/vectors/', import.meta.url);
export const bytes = (path) => new Uint8Array(readFileSync(new URL(path, root)));
export const text = (path) => readFileSync(new URL(path, root), 'utf8');
export const json = (path) => JSON.parse(text(path));
export const list = (dir) => readdirSync(new URL(dir, root)).sort();

/** Manual clock. advance() fires timers in order and lets promises run between them. */
export function fakeClock() {
  let now = 0;
  let next = 1;
  const timers = new Map();
  const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
  return {
    now: () => now,
    setTimeout(fn, ms) { timers.set(next, { at: now + ms, fn }); return next++; },
    clearTimeout(id) { timers.delete(id); },
    async advance(ms) {
      const end = now + ms;
      await settle();
      for (;;) {
        let first = null;
        for (const [id, t] of timers) if (t.at <= end && (!first || t.at < first[1].at)) first = [id, t];
        if (!first) break;
        timers.delete(first[0]);
        now = first[1].at;
        first[1].fn();
        await settle();
      }
      now = end;
    },
    /** Run timers until the promise settles. */
    async run(promise, step = 500, limit = 2000) {
      let done = false;
      promise.then(() => { done = true; }, () => { done = true; });
      // Real work (key derivation) can outlast the step count on a slow machine, so also allow wall-clock time.
      const until = Date.now() + 15000;
      for (let i = 0; i < limit || Date.now() < until; i++) {
        await settle();
        if (done) return promise;
        await this.advance(step);
        if (i >= limit) await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error('did not settle');
    },
  };
}

export const parseFrames = (name) => {
  const lines = text(`frames/${name}`).split('\n').filter((l) => l && !l.startsWith('#'));
  return lines.map((l) => ({ kind: l[0], text: l.slice(2) }));
};

/** A box that answers each expected host frame with the lines that follow it, and fails on anything else. */
export function scriptedBox(name, clock) {
  const lines = parseFrames(name).filter((l) => !(l.kind === '@' && /^(start|carrier|end)/.test(l.text)));
  let at = 0;
  let closed = true;
  const failures = [];
  const t = {
    kind: 'sim', name: 'scripted', failures,
    onFrame: () => {}, onClose: () => {},
    left: () => lines.slice(at).filter((l) => l.kind !== '@').length,
    async open() {
      while (lines[at]?.kind === '@') at++;
      closed = false;
    },
    async close() { closed = true; },
    async write(frame) {
      if (closed) throw new Error('closed');
      const line = lines[at];
      if (!line || line.kind !== '>' || line.text !== toHex(frame)) {
        failures.push(`wrote ${toHex(frame)}, expected ${line ? line.kind + ' ' + line.text : 'nothing'}`);
        throw new Error('unexpected write');
      }
      at++;
      emit();
    },
  };
  function emit() {
    while (at < lines.length && lines[at].kind !== '>') {
      const line = lines[at];
      if (line.kind === '<') { at++; t.onFrame(fromHex(line.text)); continue; }
      if (line.text === 'disconnect') { at++; closed = true; t.onClose(); return; }
      if (line.text.startsWith('wait ')) {
        at++;
        const ms = Number(line.text.slice(5));
        setImmediate(async () => { await clock.advance(ms); emit(); });
        return;
      }
      at++;
    }
  }
  return t;
}

/**
 * A synchronous link to a box object (receive returns frames). Options inject faults:
 * onWrite(frame, n) may return 'drop' (lose the frame) or 'cut' (link dies before delivery);
 * onReply(frame, deliver) may return 'drop' or 'cut'.
 */
export function directLink(box, { frameMax = 244, onWrite, onReply, onOpen } = {}) {
  let connected = false;
  let n = 0;
  const t = {
    kind: 'sim', name: 'direct', written: [],
    onFrame: () => {}, onClose: () => {},
    frameMax,
    async open() {
      onOpen?.(t);
      box.connect(t.frameMax);
      connected = true;
    },
    async close() {
      if (!connected) return;
      connected = false;
      box.disconnect();
    },
    async write(frame) {
      if (!connected) throw new Error('not connected');
      await null;
      t.written.push(frame);
      const action = onWrite?.(frame, n++);
      if (action === 'drop') return;
      if (action === 'cut') return t.cut();
      t.deliver(box.receive(frame));
    },
    deliver(frames) {
      for (const f of frames) {
        if (!connected) return;
        const action = onReply?.(f);
        if (action === 'drop') continue;
        if (action === 'cut') return t.cut();
        t.onFrame(f);
      }
    },
    cut() {
      connected = false;
      box.disconnect();
      t.onClose();
    },
  };
  return t;
}
