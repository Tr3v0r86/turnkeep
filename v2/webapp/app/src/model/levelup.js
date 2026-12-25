// @ts-check
// Level-up helper (ROUND3-SPEC.md 3.L). One class. The tables are numbers from memory: check them against SRD 5.1.
import { modifier, profBonus } from './derive.js';

export const CASTERS = Object.freeze(['none', 'full', 'half', 'third', 'pact']);

const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1]];

/** Slots per spell level for full, half and third casters. */
export function slotsFor(/** @type {string} */ type, /** @type {number} */ level) {
  if (type === 'full') return FULL[level - 1].slice();
  if (type === 'half') return level < 2 ? [] : FULL[Math.ceil(level / 2) - 1].slice();
  if (type === 'third') return level < 3 ? [] : FULL[Math.ceil(level / 3) - 1].slice();
  return [];
}

export const pactFor = (/** @type {number} */ level) => ({
  level: Math.min(5, Math.ceil(level / 2)),
  max: level === 1 ? 1 : level < 11 ? 2 : level < 17 ? 3 : 4,
});

const trimmed = (/** @type {any[]} */ slots) => {
  const out = slots.map((n) => n || 0);
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
};
const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b);

/** The caster type, only if the current slots match exactly one table at the current level. */
export function guessCaster(/** @type {any} */ draft) {
  const level = draft.ident.level;
  if (!Number.isInteger(level) || level < 1 || level > 20) return null;
  const slots = trimmed(draft.cast.slots);
  const pact = draft.cast.pact;
  const found = ['full', 'half', 'third'].filter((t) => !pact && slots.length && same(slots, slotsFor(t, level)));
  if (pact && !slots.length && same({ level: pact.level, max: pact.max }, pactFor(level))) found.push('pact');
  return found.length === 1 ? found[0] : null;
}

export const canLevelUp = (/** @type {any} */ c) => {
  const l = c.draft.ident.level;
  return Number.isInteger(l) && l >= 1 && l <= 19;
};

const slotWords = (/** @type {number[]} */ s) => (s.length ? s.join(', ') : 'none');
const pactWords = (/** @type {any} */ p) => (p ? `${p.max ?? '--'} at level ${p.level ?? '--'}` : 'none');

/**
 * The old and new values, each with whether it starts ticked. Nothing is changed.
 * @param {any} c @param {{die?:number, caster?:string|null}} [choice]
 */
export function planLevelUp(c, choice = {}) {
  const d = c.draft;
  const level = d.ident.level;
  const next = level + 1;
  const caster = choice.caster !== undefined ? choice.caster : c.app.caster || guessCaster(d);
  const dice = d.hd.map((e) => e[0]);
  const die = dice.includes(choice.die) ? choice.die : dice[0];
  /** @type {{id:string, label:string, from:any, to:any, tick:boolean, value?:any}[]} */
  const rows = [{ id: 'level', label: 'Level', from: level, to: next, tick: true }];
  const prof = c.app.auto.prof ? profBonus(level) : d.core.prof;
  rows.push({ id: 'prof', label: 'Proficiency bonus', from: prof ?? '--', to: profBonus(next), tick: c.app.auto.prof });
  const row = d.hd.find((e) => e[0] === die);
  if (row) {
    const have = row[1] || 0;
    rows.push({ id: 'hd', label: `Hit dice d${die}`, from: have, to: Math.min(40, have + 1), tick: true });
    const hp = d.core.hp_max;
    if (Number.isInteger(hp)) {
      const gain = Math.max(1, die / 2 + 1 + (modifier(d.abil[2]) ?? 0));
      rows.push({ id: 'hp', label: 'Maximum HP', from: hp, to: Math.min(999, hp + gain), tick: true });
    }
  }
  const tick = dice.length <= 1;
  if (caster === 'full' || caster === 'half' || caster === 'third') {
    const value = slotsFor(caster, next);
    rows.push({ id: 'slots', label: 'Spell slots', from: slotWords(trimmed(d.cast.slots)), to: slotWords(value), tick, value });
  } else if (caster === 'pact') {
    const value = pactFor(next);
    rows.push({ id: 'pact', label: 'Pact slots', from: pactWords(d.cast.pact), to: pactWords(value), tick, value });
  }
  return { rows, caster, die, dice };
}

/** Changes the draft only. @param {any} c @param {ReturnType<typeof planLevelUp>} plan @param {Set<string>} ticked */
export function applyLevelUp(c, plan, ticked) {
  const d = c.draft;
  c.app.caster = plan.caster;
  for (const r of plan.rows) {
    if (!ticked.has(r.id)) continue;
    if (r.id === 'level') d.ident.level = r.to;
    else if (r.id === 'prof') { if (!c.app.auto.prof) d.core.prof = r.to; }
    else if (r.id === 'hd') d.hd.find((e) => e[0] === plan.die)[1] = r.to;
    else if (r.id === 'hp') d.core.hp_max = r.to;
    else if (r.id === 'slots') d.cast.slots = Array.from({ length: 9 }, (_, i) => r.value[i] ?? null);
    else d.cast.pact = { ...r.value };
  }
}
