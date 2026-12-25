// @ts-check
// Session log, object 5 (ROUND3-SPEC.md 3.M): decode and the summary shown as "Last session".
import { toHex } from './bytes.js';

export const KIND = Object.freeze({ damage: 1, heal: 2, temp: 3, death: 4, short_rest: 5, long_rest: 6, undo: 7, sheet: 8 });
const HEAD = 16;

/** @param {Uint8Array} b @returns {null|{next:number, cid:string, entries:any[]}} null if not a version 1 log */
export function decodeLog(b) {
  if (b.length < HEAD || b[0] !== 1 || b[2] < 8 || b.length < HEAD + b[1] * b[2]) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const next = v.getUint32(4, true);
  const entries = Array.from({ length: b[1] }, (_, i) => {
    const at = HEAD + b[2] * i;
    return {
      n: next - b[1] + i, kind: b[at], arg: b[at + 1], amount: v.getUint16(at + 2, true),
      hp: v.getUint16(at + 4, true), temp: v.getUint16(at + 6, true),
    };
  });
  return { next, cid: toHex(b.subarray(8, 16)), entries };
}

/**
 * @param {{next:number, entries:any[]}} log @param {number|null} [since] the `next` remembered from the last read
 * @returns {any} null if nothing of kinds 1 to 7 is new: a new sheet alone is no session
 */
export function summarise(log, since = null) {
  const first = log.next - log.entries.length;
  const known = since !== null && since <= log.next; // a lower next means everything is new
  const from = known ? /** @type {number} */ (since) : first;
  const fresh = log.entries.filter((e) => e.n >= from);
  if (!fresh.some((e) => e.kind >= KIND.damage && e.kind <= KIND.undo)) return null;
  const before = log.entries.filter((e) => e.n < from && e.kind >= 1 && e.kind <= 8).pop();
  let hp = before ? before.hp : null; // HP before the next entry, if known
  const cancelled = new Set();
  const counted = [];
  let stack = []; // entries an undo can still cancel
  for (const e of fresh) {
    if (e.kind < 1 || e.kind > 8) continue;
    if (e.kind <= KIND.long_rest) {
      const item = { ...e, before: hp };
      counted.push(item);
      stack.push(item);
    } else if (e.kind === KIND.undo) {
      for (let i = 0; i < e.arg && stack.length; i++) cancelled.add(stack.pop());
    } else stack = []; // a new sheet: nothing earlier can be undone, and nothing is cancelled
    hp = e.hp;
  }
  const standing = counted.filter((e) => !cancelled.has(e));
  const of = (/** @type {number} */ kind) => standing.filter((e) => e.kind === kind);
  const sum = (/** @type {number} */ kind) => of(kind).reduce((a, e) => a + e.amount, 0);
  const end = fresh[fresh.length - 1].hp;
  return {
    damage: sum(KIND.damage), healed: sum(KIND.heal), lowest: Math.min(end, ...standing.map((e) => e.hp)),
    // Damage is never logged at 0 HP, so an unknown "before" counts as up.
    down: of(KIND.damage).filter((e) => e.hp === 0 && e.before !== 0).length,
    short_rests: of(KIND.short_rest).length, long_rests: of(KIND.long_rest).length, hp_end: end,
    lost: known && from < first,
  };
}
