// Session log, object 5 (ROUND3-SPEC.md 3.M): encode, decode and the summary the app shows.
export const KIND = { damage: 1, heal: 2, temp: 3, death: 4, short_rest: 5, long_rest: 6, undo: 7, sheet: 8 };
const HEAD = 16;
const SIZE = 8;

// entries: [{ kind, arg, amount, hp, temp }], oldest first. next: number the next event will get.
export function encodeLog({ next, cid, entries }) {
  const b = Buffer.alloc(HEAD + SIZE * entries.length);
  b[0] = 1;
  b[1] = entries.length;
  b[2] = SIZE;
  b.writeUInt32LE(next, 4);
  b.write(cid, 8, 8, 'hex');
  entries.forEach((e, i) => {
    const at = HEAD + SIZE * i;
    b[at] = e.kind;
    b[at + 1] = e.arg;
    b.writeUInt16LE(e.amount, at + 2);
    b.writeUInt16LE(e.hp, at + 4);
    b.writeUInt16LE(e.temp, at + 6);
  });
  return b;
}

// Each entry gets n, its event number. Returns null if the bytes are not a version 1 log.
export function decodeLog(b) {
  if (b.length < HEAD || b[0] !== 1 || b[2] < SIZE || b.length < HEAD + b[1] * b[2]) return null;
  const next = b.readUInt32LE(4);
  const entries = Array.from({ length: b[1] }, (_, i) => {
    const at = HEAD + b[2] * i;
    return {
      n: next - b[1] + i, kind: b[at], arg: b[at + 1], amount: b.readUInt16LE(at + 2),
      hp: b.readUInt16LE(at + 4), temp: b.readUInt16LE(at + 6),
    };
  });
  return { next, cid: b.toString('hex', 8, 16), entries };
}

// since: the `next` remembered from the last read, null if none. Returns null if there is nothing new.
export function summarise(log, since = null) {
  const first = log.next - log.entries.length;
  const known = since !== null && since <= log.next; // a lower next means everything is new
  const from = known ? since : first;
  const fresh = log.entries.filter((e) => e.n >= from);
  if (!fresh.length) return null;
  const before = log.entries.filter((e) => e.n < from && e.kind >= 1 && e.kind <= 8).pop();
  let hp = before ? before.hp : null; // HP before the next entry, if known
  const cancelled = new Set();
  const counted = [];
  let stack = []; // entries an undo can still cancel
  for (const e of fresh) {
    if (e.kind < 1 || e.kind > 8) continue;
    if (e.kind <= 6) {
      const item = { ...e, before: hp };
      counted.push(item);
      stack.push(item);
    } else if (e.kind === KIND.undo) {
      for (let i = 0; i < e.arg && stack.length; i++) cancelled.add(stack.pop());
    } else stack = []; // a new sheet: nothing earlier can be undone, and nothing is cancelled
    hp = e.hp;
  }
  const standing = counted.filter((e) => !cancelled.has(e));
  const of = (kind) => standing.filter((e) => e.kind === kind);
  const sum = (kind) => of(kind).reduce((a, e) => a + e.amount, 0);
  const end = fresh[fresh.length - 1].hp;
  return {
    damage: sum(KIND.damage), healed: sum(KIND.heal), lowest: Math.min(end, ...standing.map((e) => e.hp)),
    // Damage is never logged at 0 HP, so an unknown "before" counts as up.
    down: of(KIND.damage).filter((e) => e.hp === 0 && e.before !== 0).length,
    short_rests: of(KIND.short_rest).length, long_rests: of(KIND.long_rest).length, hp_end: end,
    lost: known && since < first,
  };
}

// ---- vectors/log/ ----
const CID = '4d41524156414c45';
const ev = (kind, arg, amount, hp, temp = 0) => ({ kind: KIND[kind], arg, amount, hp, temp });
export const LOGS = {
  // damage 7, damage 2, undo of both, damage 40, one pass, heal 4, long rest
  example: {
    next: 7, cid: CID,
    entries: [ev('damage', 0, 7, 33), ev('damage', 0, 2, 31), ev('undo', 2, 0, 40), ev('damage', 0, 40, 0),
      ev('death', 0x10, 0, 0), ev('heal', 0, 4, 4), ev('long_rest', 0, 0, 40)],
  },
  // damage 5, damage 3 (more than 3 s later), undo, undo, damage 4
  'undo-twice': {
    next: 5, cid: CID,
    entries: [ev('damage', 0, 5, 35), ev('damage', 0, 3, 32), ev('undo', 1, 0, 35), ev('undo', 1, 0, 40), ev('damage', 0, 4, 36)],
  },
};
