// @ts-check
// Reconciliation (pack document 3.3), rest and fixed arithmetic (4). Inputs and outputs are canonical JSON.
import { fullPlay, canonPlay } from './pack.js';

export const RULES_2014 = Object.freeze({ set: 2014, flags: 0x37, lr_hp_pct: 100, lr_hd_pct: 50, lr_hd_min: 1, lr_exh: 1, exh_max: 6 });
export const RULES_2024 = Object.freeze({ set: 2024, flags: 0x37, lr_hp_pct: 100, lr_hd_pct: 100, lr_hd_min: 1, lr_exh: 1, exh_max: 6 });

export const rulesOf = (/** @type {any} */ pack) => ({ ...RULES_2014, ...(pack.rules || {}) });
export const slotsOf = (/** @type {any} */ pack) => Array.from({ length: 9 }, (_, i) => pack.cast?.slots?.[i] || 0);
export const pactOf = (/** @type {any} */ pack) => (pack.cast?.pact ? pack.cast.pact[1] : 0);

/** Any change that leaves hp at 0 ends concentration (pack document 4). */
const settle = (/** @type {any} */ s) => canonPlay(s.hp === 0 ? { ...s, conc: 0 } : s);

/** @param {any} oldPack @param {any} play @param {any} newPack */
export function reconcile(oldPack, play, newPack) {
  const s = fullPlay(play);
  let lossy = false;
  const cap = (/** @type {number} */ n, /** @type {number} */ max) => {
    if (n > max) { lossy = true; return max; }
    return n;
  };
  if (s.hp !== 0) {
    let hp = newPack.core.hp_max - (oldPack.core.hp_max - s.hp);
    if (hp < 1) { hp = 1; lossy = true; }
    s.hp = hp;
  }
  const slots = slotsOf(newPack);
  s.slots_spent = s.slots_spent.map((n, i) => cap(n, slots[i]));
  s.pact_spent = cap(s.pact_spent, pactOf(newPack));
  for (const [key, list, col] of /** @type {[('res_spent'|'hd_spent'), any[], number][]} */ (
    [['res_spent', newPack.res || [], 2], ['hd_spent', newPack.hd || [], 1]])) {
    for (const id of Object.keys(s[key])) {
      const entry = list.find((e) => e[0] === Number(id));
      s[key][id] = cap(s[key][id], entry ? entry[col] : 0);
    }
  }
  s.exh = cap(s.exh, rulesOf(newPack).exh_max);
  if (s.conc >= 1 && s.conc <= 250 && !(newPack.quick || []).some((q) => q[0] === s.conc)) s.conc = 0;
  s.pack_rev = newPack.rev;
  return { state: settle(s), lossy };
}

/** @param {any} pack @param {any} play @param {'short'|'long'} kind */
export function rest(pack, play, kind) {
  const s = fullPlay(play);
  const r = rulesOf(pack);
  s.ini = null; // both rests clear tonight's initiative
  for (const e of pack.res || []) {
    const amount = kind === 'long' ? e[4] : e[3];
    s.res_spent[e[0]] = amount === 255 ? 0 : Math.max(0, (s.res_spent[e[0]] || 0) - amount);
  }
  if (kind === 'short') {
    if (r.flags & 4) s.pact_spent = 0;
    if (r.flags & 8) s.slots_spent = [];
    return settle(s);
  }
  s.hp = Math.max(s.hp, Math.floor((pack.core.hp_max * r.lr_hp_pct) / 100));
  if (r.flags & 16) s.temp = 0;
  if (r.flags & 1) s.slots_spent = [];
  if (r.flags & 2) s.pact_spent = 0;
  const total = (pack.hd || []).reduce((a, e) => a + e[1], 0);
  let back = Math.max(r.lr_hd_min, Math.floor((total * r.lr_hd_pct) / 100));
  for (const [die] of (pack.hd || []).slice().sort((a, b) => b[0] - a[0])) {
    const n = Math.min(back, s.hd_spent[die] || 0);
    if (n) { s.hd_spent[die] -= n; back -= n; }
  }
  s.exh = Math.max(0, s.exh - r.lr_exh);
  s.death = [0, 0];
  s.conc = 0;
  return settle(s);
}

/** @param {any} pack @param {any} play @param {'damage'|'heal'|'temp'|'fail'|'pass'} verb @param {number} n */
export function arithmetic(pack, play, verb, n) {
  const s = fullPlay(play);
  if (verb === 'damage') {
    const t = Math.min(s.temp, n);
    s.temp -= t;
    s.hp = Math.max(0, s.hp - (n - t));
  } else if (verb === 'heal') s.hp = Math.min(pack.core.hp_max, s.hp + n);
  else if (verb === 'temp') s.temp = Math.min(999, Math.max(s.temp, n));
  else if (verb === 'fail' && s.death[0] >= 3) s.death = [0, 1];
  else if (verb === 'fail') s.death[1] = Math.min(3, s.death[1] + n);
  else if (verb === 'pass') s.death[0] = Math.min(3, s.death[0] + n);
  else throw new Error('unknown action ' + verb);
  if (s.hp > 0) s.death = [0, 0];
  return settle(s);
}

/**
 * Apply one rules-case action. seq rises by one only if something changed.
 * @param {any} pack @param {any} play @param {any} action
 * @returns {{expect:any, lossy?:boolean}}
 */
export function apply(pack, play, action) {
  const [verb, arg] = /** @type {[string, any]} */ (Object.entries(action)[0]);
  let next;
  let lossy;
  if (verb === 'push') ({ state: next, lossy } = reconcile(pack, play, arg));
  else if (verb === 'rest') next = rest(pack, play, arg);
  else next = arithmetic(pack, play, /** @type {any} */ (verb), arg);
  if (JSON.stringify(next) !== JSON.stringify(canonPlay(play))) next = { ...next, seq: play.seq + 1 };
  return lossy === undefined ? { expect: next } : { expect: next, lossy };
}
