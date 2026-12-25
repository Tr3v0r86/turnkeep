// @ts-check
// The app's character record and the pure function from it to a CharacterPack.
import { toHex, fromHex, PackError } from '../core/bytes.js';
import { encodePack, decodePack } from '../core/pack.js';
import { RULES_2014 } from '../core/rules.js';
import { normaliseText, charCount } from '../core/text.js';
import { derive, derivedValues } from './derive.js';
import { mergeSessions } from './session.js';

/**
 * @typedef {{id:string, createdAt:number, updatedAt:number, draft:any, app:any, maxRev?:number,
 *   published:null|{rev:number, hex:string}, lastPlay:null|{play:any, epoch:number, readAt:number},
 *   portrait?:string, portraitRemoved?:boolean, sessions?:any[]}} Character
 */

export const blankDraft = () => ({
  ident: { name: null, ancestry: null, cls: null, level: null },
  rules: { ...RULES_2014 },
  core: { hp_max: null, ac: null, speed: null, init: null, prof: null, pp: null, hd_mod: null },
  abil: [null, null, null, null, null, null],
  saves: [null, null, null, null, null, null],
  save_prof: null,
  cast: { dc: null, atk: null, slots: [null, null, null, null, null, null, null, null, null], pact: null },
  res: [],
  hd: [],
  quick: [],
});

export const blankApp = () => ({
  castAbility: null,
  caster: null,
  auto: { prof: true, init: true, pp: true, hd_mod: true, dc: true, atk: true, saves: [true, true, true, true, true, true] },
  nextResId: 1,
  nextQuickId: 1,
});

/** @param {{id:string, now:number}} args @returns {Character} */
export function newCharacter({ id, now }) {
  return { id, createdAt: now, updatedAt: now, draft: blankDraft(), app: blankApp(), published: null, lastPlay: null };
}

/** A copy is a different character: new cid, never published. */
export function duplicateCharacter(/** @type {Character} */ c, { id, now }) {
  const copy = { ...structuredClone(c), id, createdAt: now, updatedAt: now, published: null, lastPlay: null };
  delete copy.maxRev;
  delete copy.portraitRemoved;
  delete copy.sessions;
  return copy;
}

/** An imported record taking the place of one already here keeps the highest revision ever known and the latest box reading. */
export function replaceCharacter(/** @type {Character} */ existing, /** @type {Character} */ incoming) {
  const maxRev = Math.max(existing.maxRev || 0, existing.published?.rev || 0, incoming.maxRev || 0, incoming.published?.rev || 0);
  const lastPlay = (existing.lastPlay?.readAt ?? -Infinity) > (incoming.lastPlay?.readAt ?? -Infinity)
    ? existing.lastPlay : incoming.lastPlay;
  const out = { ...incoming, lastPlay, ...(maxRev ? { maxRev } : {}) };
  // The winner keeps its portrait; without one, and without a "remove" mark, it takes the other's.
  if (!out.portrait && !out.portraitRemoved) {
    if (existing.portrait) out.portrait = existing.portrait;
    else if (existing.portraitRemoved) out.portraitRemoved = true;
  }
  const sessions = mergeSessions(existing.sessions, incoming.sessions);
  if (sessions.length) out.sessions = sessions;
  return out;
}

/** Typed text the box will show differently (pack document 1.4: the player sees this before a push). */
export function textChanges(/** @type {any} */ draft) {
  const typed = [draft.ident.name, draft.ident.ancestry, draft.ident.cls,
    ...draft.res.map((e) => e[1]), ...draft.quick.flatMap((e) => [e[2], e[3]])];
  return typed.filter((t) => t && normaliseText(t) !== String(t).trim()).map((t) => `"${t}" becomes "${normaliseText(t)}"`);
}

/** A new resource or quick row with an id that is never reused. Null when the ids run out. */
export function addResource(/** @type {Character} */ c) {
  const id = c.app.nextResId;
  if (id > 250 || c.draft.res.length >= 12) return null;
  c.app.nextResId = id + 1;
  const row = [id, null, null, 0, 255];
  c.draft.res.push(row);
  return row;
}
export function addQuick(/** @type {Character} */ c) {
  const id = c.app.nextQuickId;
  if (id > 250 || c.draft.quick.length >= 12) return null;
  c.app.nextQuickId = id + 1;
  const row = [id, 0, null, null, 0];
  c.draft.quick.push(row);
  return row;
}

const blank = (/** @type {any} */ v) => v === null || v === undefined || v === '';

/**
 * Build the pack the box would receive. Blank fields are left out; text is normalised.
 * @param {Character} c @param {number} rev
 * @returns {{pack:any, issues:{path:string, message:string}[]}}
 */
export function toPack(c, rev) {
  const d = derive(c.draft, c.app);
  /** @type {{path:string, message:string}[]} */
  const issues = [];
  const issue = (/** @type {string} */ path, /** @type {string} */ message) => issues.push({ path, message });

  const num = (/** @type {any} */ v, /** @type {string} */ path, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {string} */ label, required = false) => {
    if (blank(v)) {
      if (required) issue(path, `${label} is needed`);
      return undefined;
    }
    if (!Number.isInteger(v) || v < lo || v > hi) issue(path, `${label} must be a whole number from ${lo} to ${hi}`);
    return v;
  };
  const text = (/** @type {any} */ v, /** @type {string} */ path, /** @type {number} */ max, /** @type {string} */ label, required = false) => {
    const t = normaliseText(v);
    if (!t) {
      if (required) issue(path, `${label} is needed`);
      return undefined;
    }
    if (charCount(t) > max) issue(path, `${label} is ${charCount(t)} characters; the box fits ${max}`);
    return t;
  };
  const set = (/** @type {any} */ obj, /** @type {string} */ key, /** @type {any} */ v) => { if (v !== undefined) obj[key] = v; };
  /** Six scores or six saves: all filled or all blank. */
  const six = (/** @type {any[]} */ list, /** @type {string} */ path, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {string} */ label) => {
    if (list.every(blank)) return undefined;
    const names = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
    return list.map((v, i) => num(v, `${path}.${i}`, lo, hi, `${names[i]} ${label}`, true));
  };

  /** @type {any} */
  const ident = {};
  set(ident, 'name', text(d.ident.name, 'ident.name', 20, 'Name', true));
  set(ident, 'ancestry', text(d.ident.ancestry, 'ident.ancestry', 16, 'Ancestry'));
  set(ident, 'cls', text(d.ident.cls, 'ident.cls', 24, 'Class'));
  set(ident, 'level', num(d.ident.level, 'ident.level', 1, 20, 'Level'));

  const r = d.rules;
  const rules = {
    set: num(r.set, 'rules.set', 0, 65535, 'Ruleset', true),
    flags: num(r.flags, 'rules.flags', 0, 255, 'Rest flags', true),
    lr_hp_pct: num(r.lr_hp_pct, 'rules.lr_hp_pct', 0, 100, 'Long rest HP percent', true),
    lr_hd_pct: num(r.lr_hd_pct, 'rules.lr_hd_pct', 0, 100, 'Long rest hit dice percent', true),
    lr_hd_min: num(r.lr_hd_min, 'rules.lr_hd_min', 0, 20, 'Minimum hit dice back', true),
    lr_exh: num(r.lr_exh, 'rules.lr_exh', 0, 6, 'Exhaustion removed', true),
    exh_max: num(r.exh_max, 'rules.exh_max', 1, 10, 'Exhaustion maximum', true),
  };

  /** @type {any} */
  const core = {};
  set(core, 'hp_max', num(d.core.hp_max, 'core.hp_max', 1, 999, 'Max HP', true));
  set(core, 'ac', num(d.core.ac, 'core.ac', 0, 99, 'AC'));
  set(core, 'speed', num(d.core.speed, 'core.speed', 0, 995, 'Speed'));
  set(core, 'init', num(d.core.init, 'core.init', -20, 20, 'Initiative'));
  set(core, 'prof', num(d.core.prof, 'core.prof', 0, 20, 'Proficiency bonus'));
  set(core, 'pp', num(d.core.pp, 'core.pp', 0, 99, 'Passive perception'));
  set(core, 'hd_mod', num(d.core.hd_mod, 'core.hd_mod', -20, 20, 'Hit die bonus'));

  /** @type {any} */
  const pack = { v: [2, 0], cid: c.id, rev, ident, rules, core };
  set(pack, 'abil', six(d.abil, 'abil', 1, 30, 'score'));
  set(pack, 'saves', six(d.saves, 'saves', -30, 30, 'save'));
  if (!blank(d.save_prof)) pack.save_prof = num(d.save_prof, 'save_prof', 0, 63, 'Save proficiencies');

  /** @type {any} */
  const cast = {};
  set(cast, 'dc', num(d.cast.dc, 'cast.dc', 0, 99, 'Spell save DC'));
  set(cast, 'atk', num(d.cast.atk, 'cast.atk', -20, 99, 'Spell attack bonus'));
  const slots = d.cast.slots.map((v, i) => num(v, `cast.slots.${i}`, 0, 99, `Level ${i + 1} slots`) ?? 0);
  while (slots.length && slots[slots.length - 1] === 0) slots.pop();
  if (slots.length) cast.slots = slots;
  if (d.cast.pact) {
    cast.pact = [
      num(d.cast.pact.level, 'cast.pact.level', 1, 9, 'Pact slot level', true),
      num(d.cast.pact.max, 'cast.pact.max', 1, 99, 'Pact slots', true),
    ];
  }
  if (Object.keys(cast).length) pack.cast = cast;

  if (d.res.length > 12) issue('res', 'The box holds at most 12 resources');
  if (d.res.length) {
    pack.res = d.res.map((e, i) => [
      num(e[0], `res.${i}.id`, 1, 250, 'Resource id', true),
      text(e[1], `res.${i}.label`, 10, 'Resource label', true),
      num(e[2], `res.${i}.max`, 1, 250, 'Uses', true),
      num(e[3], `res.${i}.sr`, 0, 255, 'Short rest reset', true),
      num(e[4], `res.${i}.lr`, 0, 255, 'Long rest reset', true),
    ]);
  }
  if (d.hd.length > 4) issue('hd', 'The box holds at most 4 hit die sizes');
  if (d.hd.length) {
    const seen = new Set();
    pack.hd = d.hd.map((e, i) => {
      if (![6, 8, 10, 12].includes(e[0])) issue(`hd.${i}.die`, 'Hit die must be d6, d8, d10 or d12');
      if (seen.has(e[0])) issue(`hd.${i}.die`, `d${e[0]} is listed twice`);
      seen.add(e[0]);
      return [e[0], num(e[1], `hd.${i}.max`, 1, 40, 'Number of hit dice', true)];
    }).sort((a, b) => /** @type {number} */ (b[0]) - /** @type {number} */ (a[0]));
  }
  if (d.quick.length > 12) issue('quick', 'The box holds at most 12 quick lines');
  if (d.quick.length) {
    pack.quick = d.quick.map((e, i) => {
      const row = [
        num(e[0], `quick.${i}.id`, 1, 250, 'Line id', true),
        num(e[1], `quick.${i}.kind`, 0, 255, 'Kind', true),
        text(e[2], `quick.${i}.label`, 16, 'Line label', true),
        text(e[3], `quick.${i}.detail`, 40, 'Line detail', true),
      ];
      if (e[4]) row.push(num(e[4], `quick.${i}.flags`, 0, 255, 'Flags'));
      return row;
    });
  }

  if (!issues.length) {
    try {
      decodePack(encodePack(pack));
    } catch (e) {
      if (!(e instanceof PackError)) throw e;
      issue('', `The box would refuse this character (${e.code} ${e.detail})`);
    }
  }
  return { pack, issues };
}

export class Unfinished extends Error {
  constructor(/** @type {{path:string, message:string}[]} */ issues) {
    super('This character is not ready: ' + issues.map((i) => i.message).join('; '));
    this.name = 'Unfinished';
    this.issues = issues;
  }
}

/**
 * Bytes to send or export. rev rises only when the bytes change or the box is ahead.
 * @param {Character} c @param {number} [boxRev] revision the box holds for this cid
 * @returns {{bytes:Uint8Array, rev:number, published:{rev:number, hex:string}}}
 */
export function mintPack(c, boxRev = 0) {
  const last = c.published?.rev || 0;
  const known = Math.max(last, c.maxRev || 0, boxRev);
  const probe = toPack(c, last || 1);
  if (probe.issues.length) throw new Unfinished(probe.issues);
  if (c.published && known <= last) {
    const same = encodePack(probe.pack);
    if (toHex(same) === c.published.hex) return { bytes: same, rev: last, published: c.published };
  }
  const rev = 1 + known;
  if (rev > 0xffffffff) {
    throw new Unfinished([{ path: 'rev', message: 'This character has used every revision number. Duplicate it and send the copy.' }]);
  }
  const bytes = encodePack({ ...probe.pack, rev });
  return { bytes, rev, published: { rev, hex: toHex(bytes) } };
}

/**
 * A character from a decoded pack. Derived fields stay on "auto" only where the pack agrees with the rules.
 * @param {any} pack @param {Uint8Array} packBytes @param {number} now @returns {Character}
 */
export function fromPack(pack, packBytes, now) {
  const c = newCharacter({ id: pack.cid, now });
  const d = c.draft;
  const copy = (/** @type {any} */ into, /** @type {any} */ from) => {
    for (const key of Object.keys(into)) if (from?.[key] !== undefined) into[key] = from[key];
  };
  copy(d.ident, pack.ident);
  if (pack.rules) copy(d.rules, pack.rules);
  copy(d.core, pack.core);
  if (pack.abil) d.abil = pack.abil.slice();
  if (pack.saves) d.saves = pack.saves.slice();
  d.save_prof = pack.save_prof ?? null;
  if (pack.cast) {
    d.cast.dc = pack.cast.dc ?? null;
    d.cast.atk = pack.cast.atk ?? null;
    (pack.cast.slots || []).forEach((n, i) => { d.cast.slots[i] = n; });
    if (pack.cast.pact) d.cast.pact = { level: pack.cast.pact[0], max: pack.cast.pact[1] };
  }
  d.res = (pack.res || []).map((e) => e.slice(0, 5));
  d.hd = (pack.hd || []).map((e) => e.slice(0, 2));
  d.quick = (pack.quick || []).map((e) => [e[0], e[1], e[2], e[3], e[4] || 0]);

  // Which ability casts: INT, WIS, CHA in that order.
  if (d.cast.dc !== null || d.cast.atk !== null) {
    for (const i of [3, 4, 5]) {
      const v = derivedValues(d, { ...c.app, castAbility: i });
      if (v.dc === d.cast.dc && v.atk === d.cast.atk) { c.app.castAbility = i; break; }
    }
  }
  const v = derivedValues(d, c.app);
  const auto = c.app.auto;
  auto.prof = v.prof === d.core.prof;
  const after = derivedValues(d, c.app);
  for (const key of /** @type {const} */ (['init', 'pp', 'hd_mod'])) auto[key] = after[key] === d.core[key];
  auto.dc = after.dc === d.cast.dc;
  auto.atk = after.atk === d.cast.atk;
  auto.saves = d.saves.map((s, i) => after.saves[i] === s);

  c.app.nextResId = 1 + Math.max(0, ...d.res.map((e) => e[0]));
  c.app.nextQuickId = 1 + Math.max(0, ...d.quick.map((e) => e[0]));
  c.published = { rev: pack.rev, hex: toHex(packBytes) };
  return c;
}

export const publishedBytes = (/** @type {Character} */ c) => (c.published ? fromHex(c.published.hex) : null);
