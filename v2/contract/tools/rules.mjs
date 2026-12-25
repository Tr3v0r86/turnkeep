// Reconciliation (pack 3.3), rest and fixed arithmetic (pack 4). Inputs and outputs are canonical JSON.
import { fullPlay, canonPlay, RULES_2014 } from './pack.mjs';

const rulesOf = (p) => ({ ...RULES_2014, ...(p.rules || {}) });
const slotsOf = (p) => Array.from({ length: 9 }, (_, i) => (p.cast && p.cast.slots && p.cast.slots[i]) || 0);
const pactOf = (p) => (p.cast && p.cast.pact ? p.cast.pact[1] : 0);
// Any change that leaves hp at 0 ends concentration (pack 4).
const settle = (s) => canonPlay(s.hp === 0 ? { ...s, conc: 0 } : s);

export function reconcile(oldPack, state, newPack) {
  const s = fullPlay(state);
  let lossy = false;
  const cap = (n, max) => { if (n > max) { lossy = true; return max; } return n; };
  if (s.hp !== 0) {
    let hp = newPack.core.hp_max - (oldPack.core.hp_max - s.hp);
    if (hp < 1) { hp = 1; lossy = true; }
    s.hp = hp;
  }
  const slots = slotsOf(newPack);
  s.slots_spent = s.slots_spent.map((n, i) => cap(n, slots[i]));
  s.pact_spent = cap(s.pact_spent, pactOf(newPack));
  for (const [key, list, col] of [['res_spent', newPack.res || [], 2], ['hd_spent', newPack.hd || [], 1]]) {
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

export function rest(pack, state, kind) {
  const s = fullPlay(state);
  const r = rulesOf(pack);
  s.ini = null; // both rests clear tonight's initiative
  for (const e of pack.res || []) {
    const amount = kind === 'long' ? e[4] : e[3];
    const spent = s.res_spent[e[0]] || 0;
    s.res_spent[e[0]] = amount === 255 ? 0 : Math.max(0, spent - amount);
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

function arithmetic(pack, state, verb, n) {
  const s = fullPlay(state);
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

// Applies a rules-case action; seq rises by one only if something changed.
export function apply(pack, state, action) {
  const [verb, arg] = Object.entries(action)[0];
  let next;
  let lossy;
  if (verb === 'push') ({ state: next, lossy } = reconcile(pack, state, arg));
  else if (verb === 'rest') next = rest(pack, state, arg);
  else next = arithmetic(pack, state, verb, arg);
  if (JSON.stringify(next) !== JSON.stringify(canonPlay(state))) next = { ...next, seq: state.seq + 1 };
  return lossy === undefined ? { expect: next } : { expect: next, lossy };
}
