// @ts-check
// PACK, PLAY STATE and BUNDLE codec and validation (CHARACTER-PACK-V2.md 1 to 3).
// Packs and play states are "canonical JSON": names from the field tables, cid as 16 hex characters.
import { PackError, concat, fromHex, toHex } from './bytes.js';
import { encode, decode } from './cbor.js';

export { PackError };

export const IDENT = ['name', 'ancestry', 'cls', 'level'];
export const RULES = ['set', 'flags', 'lr_hp_pct', 'lr_hd_pct', 'lr_hd_min', 'lr_exh', 'exh_max'];
export const CORE = ['hp_max', 'ac', 'speed', 'init', 'prof', 'pp', 'hd_mod'];
export const CAST = ['dc', 'atk', 'slots', 'pact'];
export const TOP = ['v', 'cid', 'rev', 'ident', 'rules', 'core', 'abil', 'saves', 'save_prof', 'cast', 'res', 'hd', 'quick'];
const PLAY = ['v', 'cid', 'pack_rev', 'seq', 'hp', 'temp', 'slots_spent', 'pact_spent', 'res_spent', 'hd_spent', 'death', 'cond', 'exh', 'conc', 'ini'];

const isObj = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array);
/** Object to integer-keyed Map. Anything that is not an object is passed through for validation to refuse. */
const toMap = (/** @type {any} */ obj, /** @type {string[]} */ names) =>
  (isObj(obj) ? new Map(names.flatMap((n, i) => (obj[n] === undefined ? [] : [[i, obj[n]]]))) : obj);
const fromMap = (/** @type {Map<number, any>} */ map, /** @type {string[]} */ names) =>
  Object.fromEntries(names.flatMap((n, i) => (map.has(i) ? [[n, map.get(i)]] : [])));
const trimZeros = (/** @type {number[]} */ a) => {
  const o = a.slice();
  while (o.length && o[o.length - 1] === 0) o.pop();
  return o;
};
const cidBytes = (/** @type {any} */ cid) => (typeof cid === 'string' && /^[0-9a-f]{16}$/.test(cid) ? fromHex(cid) : cid);

/** Canonical JSON to Map tree, applying the encoder choices of 1.2. @param {any} p */
function packToMap(p) {
  const m = toMap(p, TOP);
  if (!(m instanceof Map)) throw new PackError('E_PACK_INVALID', 0);
  if (p.cid !== undefined) m.set(1, cidBytes(p.cid));
  if (p.ident !== undefined) m.set(3, toMap(p.ident, IDENT));
  if (p.rules !== undefined) m.set(4, toMap(p.rules, RULES));
  if (p.core !== undefined) m.set(5, toMap(p.core, CORE));
  if (isObj(p.cast)) {
    const cast = { ...p.cast };
    if (Array.isArray(cast.slots)) {
      cast.slots = trimZeros(cast.slots);
      if (!cast.slots.length) delete cast.slots;
    }
    const c = toMap(cast, CAST);
    if (c.size) m.set(9, c); else m.delete(9);
  }
  if (Array.isArray(p.res) && !p.res.length) m.delete(10);
  if (Array.isArray(p.hd)) {
    if (p.hd.length) m.set(11, p.hd.slice().sort((a, b) => b[0] - a[0])); else m.delete(11);
  }
  if (Array.isArray(p.quick)) {
    if (p.quick.length) m.set(12, p.quick.map((q) => (Array.isArray(q) && q.length === 5 && q[4] === 0 ? q.slice(0, 4) : q)));
    else m.delete(12);
  }
  return m;
}

/** @param {any} pack */
export const encodePack = (pack) => encode(packToMap(pack));

const isUint = (/** @type {any} */ v, lo = 0, hi = 0xffffffff) => typeof v === 'number' && v >= lo && v <= hi;
const isText = (/** @type {any} */ v, /** @type {number} */ max) => {
  if (typeof v !== 'string') return false;
  const chars = [...v];
  return chars.length >= 1 && chars.length <= max && chars.every((c) => {
    const n = /** @type {number} */ (c.codePointAt(0));
    return n > 31 && n !== 127;
  });
};
const isArr = (/** @type {any} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Array.isArray(v) && v.length >= lo && v.length <= hi;
const unique = (/** @type {any[]} */ list) => new Set(list).size === list.length;
const opt = (/** @type {Map<number, any>} */ map, /** @type {number} */ key, /** @type {(x:any)=>boolean} */ ok) => !map.has(key) || ok(map.get(key));
const isMap = (/** @type {any} */ v) => v instanceof Map;

/** @type {Record<number, [boolean, (v:any)=>boolean]>} */
const CHECK = {
  1: [true, (v) => v instanceof Uint8Array && v.length === 8],
  2: [true, (v) => isUint(v, 1)],
  3: [true, (v) => isMap(v) && v.has(0) && isText(v.get(0), 20) && opt(v, 1, (x) => isText(x, 16))
    && opt(v, 2, (x) => isText(x, 24)) && opt(v, 3, (x) => isUint(x, 1, 20))],
  4: [false, (v) => isMap(v) && [[0, 0, 65535], [1, 0, 255], [2, 0, 100], [3, 0, 100], [4, 0, 20], [5, 0, 6], [6, 1, 10]]
    .every(([k, lo, hi]) => opt(v, k, (x) => isUint(x, lo, hi)))],
  5: [true, (v) => isMap(v) && v.has(0) && isUint(v.get(0), 1, 999) && opt(v, 1, (x) => isUint(x, 0, 99))
    && opt(v, 2, (x) => isUint(x, 0, 995)) && opt(v, 3, (x) => isUint(x, -20, 20)) && opt(v, 4, (x) => isUint(x, 0, 20))
    && opt(v, 5, (x) => isUint(x, 0, 99)) && opt(v, 6, (x) => isUint(x, -20, 20))],
  6: [false, (v) => isArr(v, 6, 6) && v.every((x) => isUint(x, 1, 30))],
  7: [false, (v) => isArr(v, 6, 6) && v.every((x) => isUint(x, -30, 30))],
  8: [false, (v) => isUint(v, 0, 63)],
  9: [false, (v) => isMap(v) && opt(v, 0, (x) => isUint(x, 0, 99)) && opt(v, 1, (x) => isUint(x, -20, 99))
    && opt(v, 2, (x) => isArr(x, 1, 9) && x.every((n) => isUint(n, 0, 99)))
    && opt(v, 3, (x) => isArr(x, 2, Infinity) && isUint(x[0], 1, 9) && isUint(x[1], 1, 99))],
  10: [false, (v) => isArr(v, 0, 12) && v.every((e) => isArr(e, 5, Infinity) && isUint(e[0], 1, 250) && isText(e[1], 10)
    && isUint(e[2], 1, 250) && isUint(e[3], 0, 255) && isUint(e[4], 0, 255)) && unique(v.map((e) => e[0]))],
  11: [false, (v) => isArr(v, 0, 4) && v.every((e) => isArr(e, 2, Infinity) && [6, 8, 10, 12].includes(e[0]) && isUint(e[1], 1, 40))
    && unique(v.map((e) => e[0]))],
  12: [false, (v) => isArr(v, 0, 12) && v.every((e) => isArr(e, 4, Infinity) && isUint(e[0], 1, 250) && isUint(e[1])
    && isText(e[2], 16) && isText(e[3], 40) && (e.length < 5 || isUint(e[4], 0, 255))) && unique(v.map((e) => e[0]))],
};

/** @param {any} map */
function checkVersion(map) {
  if (!isMap(map)) throw new PackError('E_PACK_INVALID', 0);
  const v = map.get(0);
  if (!isArr(v, 2, Infinity) || !isUint(v[0]) || !isUint(v[1])) throw new PackError('E_PACK_INVALID', 0);
  if (v[0] !== 2) throw new PackError('E_PACK_VERSION', 2);
  if (v[1] > 255) throw new PackError('E_PACK_INVALID', 0);
}

/** Known fields only, canonical JSON names. @param {Map<number, any>} m */
function mapToPack(m) {
  const p = fromMap(m, TOP);
  p.v = p.v.slice(0, 2);
  p.cid = toHex(p.cid);
  p.ident = fromMap(p.ident, IDENT);
  if (p.rules) p.rules = fromMap(p.rules, RULES);
  p.core = fromMap(p.core, CORE);
  if (p.cast) {
    p.cast = fromMap(p.cast, CAST);
    if (p.cast.pact) p.cast.pact = p.cast.pact.slice(0, 2);
  }
  if (p.res) p.res = p.res.map((e) => e.slice(0, 5));
  if (p.hd) p.hd = p.hd.map((e) => e.slice(0, 2));
  if (p.quick) p.quick = p.quick.map((e) => (e[4] ? e.slice(0, 5) : e.slice(0, 4)));
  return p;
}

/** @param {any} m */
function validateMap(m) {
  checkVersion(m);
  for (let key = 1; key <= 12; key++) {
    const [required, ok] = CHECK[key];
    if (!m.has(key)) {
      if (required) throw new PackError('E_PACK_INVALID', key);
      continue;
    }
    if (!ok(m.get(key))) throw new PackError('E_PACK_INVALID', key);
  }
  return mapToPack(m);
}

/** @param {Uint8Array} u8 */
export const decodePack = (u8) => validateMap(decode(u8));

/** Runs the device's checks on a canonical JSON pack. Returns the known fields. @param {any} pack */
export const validatePack = (pack) => decodePack(encodePack(pack));

/** @param {any} s every field present, slots_spent nine long */
export function fullPlay(s) {
  return {
    v: s.v || [2, 0],
    cid: s.cid,
    pack_rev: s.pack_rev,
    seq: s.seq,
    hp: s.hp,
    temp: s.temp || 0,
    slots_spent: Array.from({ length: 9 }, (_, i) => (s.slots_spent || [])[i] || 0),
    pact_spent: s.pact_spent || 0,
    res_spent: { ...(s.res_spent || {}) },
    hd_spent: { ...(s.hd_spent || {}) },
    death: (s.death || [0, 0]).slice(),
    cond: s.cond || 0,
    exh: s.exh || 0,
    conc: s.conc || 0,
    ini: s.ini ?? null, // 0 is a real initiative; null is none
  };
}

/** Canonical form of pack document 3.1: defaults omitted. @param {any} s */
export function canonPlay(s) {
  const f = fullPlay(s);
  /** @type {any} */
  const out = { v: f.v.slice(0, 2), cid: f.cid, pack_rev: f.pack_rev, seq: f.seq, hp: f.hp };
  if (f.temp) out.temp = f.temp;
  const slots = trimZeros(f.slots_spent);
  if (slots.length) out.slots_spent = slots;
  if (f.pact_spent) out.pact_spent = f.pact_spent;
  for (const key of /** @type {const} */ (['res_spent', 'hd_spent'])) {
    const entries = Object.entries(f[key]).filter(([, n]) => n).sort((a, b) => Number(a[0]) - Number(b[0]));
    if (entries.length) out[key] = Object.fromEntries(entries);
  }
  if (f.death[0] || f.death[1]) out.death = f.death;
  for (const key of /** @type {const} */ (['cond', 'exh', 'conc'])) if (f[key]) out[key] = f[key];
  // Writing key 14 needs minor version 1 or higher (pack document 3.1).
  if (f.ini !== null) { out.ini = f.ini; out.v = [out.v[0], Math.max(out.v[1], 1)]; }
  return out;
}

/** @param {any} play */
export function encodePlay(play) {
  const json = canonPlay(play);
  const m = toMap(json, PLAY);
  m.set(1, cidBytes(json.cid));
  for (const [key, i] of /** @type {[string, number][]} */ ([['res_spent', 8], ['hd_spent', 9]])) {
    if (json[key]) m.set(i, new Map(Object.entries(json[key]).map(([k, n]) => [Number(k), n])));
  }
  return encode(m);
}

/** @param {any} m @param {any} pack canonical pack the state will run on */
function validatePlayMap(m, pack) {
  checkVersion(m);
  const cid = m.get(1);
  if (!(cid instanceof Uint8Array) || cid.length !== 8) throw new PackError('E_PACK_INVALID', 0x81);
  if (toHex(cid) !== pack.cid) throw new PackError('E_CID_MISMATCH', 0);
  const slotsMax = pack.cast?.slots || [];
  const pactMax = pack.cast?.pact ? pack.cast.pact[1] : 0;
  const exhMax = pack.rules?.exh_max ?? 6;
  const resMax = new Map((pack.res || []).map((e) => [e[0], e[2]]));
  const hdMax = new Map((pack.hd || []).map((e) => [e[0], e[1]]));
  const quick = new Set((pack.quick || []).map((e) => e[0]));
  const spentMap = (/** @type {any} */ v, /** @type {Map<number,number>} */ max) =>
    isMap(v) && [...v].every(([k, n]) => max.has(k) && isUint(n, 0, max.get(k)));
  /** @type {Record<number, [boolean, (v:any)=>boolean]>} */
  const checks = {
    2: [true, (v) => isUint(v, 1)],
    3: [true, (v) => isUint(v)],
    4: [true, (v) => isUint(v, 0, pack.core.hp_max)],
    5: [false, (v) => isUint(v, 0, 999)],
    6: [false, (v) => isArr(v, 0, 9) && v.every((n, i) => isUint(n, 0, slotsMax[i] || 0))],
    7: [false, (v) => isUint(v, 0, pactMax)],
    8: [false, (v) => spentMap(v, resMax)],
    9: [false, (v) => spentMap(v, hdMax)],
    10: [false, (v) => isArr(v, 2, 2) && v.every((n) => isUint(n, 0, 3))],
    11: [false, (v) => isUint(v)],
    12: [false, (v) => isUint(v, 0, exhMax)],
    13: [false, (v) => v === 0 || v === 255 || (isUint(v, 1, 250) && quick.has(v))],
    14: [false, (v) => isUint(v, -20, 60)],
  };
  for (let key = 2; key <= 14; key++) {
    const [required, ok] = checks[key];
    if (!m.has(key)) {
      if (required) throw new PackError('E_PACK_INVALID', 0x80 + key);
      continue;
    }
    if (!ok(m.get(key))) throw new PackError('E_PACK_INVALID', 0x80 + key);
  }
  const s = fromMap(m, PLAY);
  s.cid = toHex(cid);
  s.v = s.v.slice(0, 2);
  for (const key of ['res_spent', 'hd_spent']) if (s[key]) s[key] = Object.fromEntries(s[key]);
  return canonPlay(s);
}

/** @param {Uint8Array} u8 @param {any} activePack */
export const decodePlay = (u8, activePack) => validatePlayMap(decode(u8), activePack);

/** @param {Uint8Array} packBytes @param {Uint8Array} playBytes */
export const encodeBundle = (packBytes, playBytes) => concat([0x82], packBytes, playBytes);

/** The pack bytes come back whole, unknown content included. @param {Uint8Array} u8 */
export function decodeBundle(u8) {
  const top = decode(u8, { bundle: true });
  if (!Array.isArray(top) || top.length !== 2 || !top.every(isMap)) throw new PackError('E_DECODE', 0);
  const pack = validateMap(top[0]);
  const play = validatePlayMap(top[1], pack);
  return { pack, play, packBytes: encode(top[0]) };
}

/** @param {any} pack @param {number} seq */
export const freshPlay = (pack, seq) => ({ v: [2, 0], cid: pack.cid, pack_rev: pack.rev, seq, hp: pack.core.hp_max });
