// PACK and PLAY codec and validation (CHARACTER-PACK-V2.md 1 to 3).
import { encode, decode, DecodeError } from './cbor.mjs';

export class Refuse extends Error {
  constructor(code, detail = 0) { super(code + ' ' + detail); this.code = code; this.detail = detail; }
}

const IDENT = ['name', 'ancestry', 'cls', 'level'];
const RULES = ['set', 'flags', 'lr_hp_pct', 'lr_hd_pct', 'lr_hd_min', 'lr_exh', 'exh_max'];
const CORE = ['hp_max', 'ac', 'speed', 'init', 'prof', 'pp', 'hd_mod'];
const CAST = ['dc', 'atk', 'slots', 'pact'];
const TOP = ['v', 'cid', 'rev', 'ident', 'rules', 'core', 'abil', 'saves', 'save_prof', 'cast', 'res', 'hd', 'quick'];
const PLAY = ['v', 'cid', 'pack_rev', 'seq', 'hp', 'temp', 'slots_spent', 'pact_spent', 'res_spent', 'hd_spent', 'death', 'cond', 'exh', 'conc', 'ini'];
export const RULES_2014 = { set: 2014, flags: 0x37, lr_hp_pct: 100, lr_hd_pct: 50, lr_hd_min: 1, lr_exh: 1, exh_max: 6 };

const toMap = (obj, names) => new Map(names.flatMap((n, i) => (obj[n] === undefined ? [] : [[i, obj[n]]])));
const fromMap = (map, names) => Object.fromEntries(names.flatMap((n, i) => (map.has(i) ? [[n, map.get(i)]] : [])));
const trimZeros = (a) => { const o = a.slice(); while (o.length && o[o.length - 1] === 0) o.pop(); return o; };

// Canonical JSON -> Map tree, applying the encoder choices of 1.2.
export function packToMap(p) {
  const m = toMap(p, TOP);
  m.set(1, Buffer.from(p.cid, 'hex'));
  m.set(3, toMap(p.ident, IDENT));
  if (p.rules) m.set(4, toMap(p.rules, RULES));
  m.set(5, toMap(p.core, CORE));
  if (p.cast) {
    const cast = { ...p.cast };
    if (cast.slots) { cast.slots = trimZeros(cast.slots); if (!cast.slots.length) delete cast.slots; }
    const c = toMap(cast, CAST);
    if (c.size) m.set(9, c); else m.delete(9);
  }
  if (p.res && !p.res.length) m.delete(10);
  if (p.hd) { if (p.hd.length) m.set(11, p.hd.slice().sort((a, b) => b[0] - a[0])); else m.delete(11); }
  if (p.quick) {
    if (p.quick.length) m.set(12, p.quick.map((q) => (q.length > 4 && q[4] === 0 ? q.slice(0, 4) : q)));
    else m.delete(12);
  }
  return m;
}
export const encodePack = (p) => encode(packToMap(p));

const isUint = (v, lo = 0, hi = 0xffffffff) => typeof v === 'number' && v >= lo && v <= hi;
const isInt = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
const isText = (v, max) => {
  if (typeof v !== 'string') return false;
  const chars = [...v];
  if (chars.length < 1 || chars.length > max) return false;
  return chars.every((c) => { const n = c.codePointAt(0); return n > 31 && n !== 127; });
};
const isArr = (v, lo, hi) => Array.isArray(v) && v.length >= lo && v.length <= hi;
const unique = (list) => new Set(list).size === list.length;
const opt = (map, key, ok) => !map.has(key) || ok(map.get(key));

const CHECK = {
  1: [true, (v) => v instanceof Uint8Array && v.length === 8],
  2: [true, (v) => isUint(v, 1)],
  3: [true, (v) => v instanceof Map && v.has(0) && isText(v.get(0), 20) && opt(v, 1, (x) => isText(x, 16))
    && opt(v, 2, (x) => isText(x, 24)) && opt(v, 3, (x) => isUint(x, 1, 20))],
  4: [false, (v) => v instanceof Map && [[0, 0, 65535], [1, 0, 255], [2, 0, 100], [3, 0, 100], [4, 0, 20], [5, 0, 6], [6, 1, 10]]
    .every(([k, lo, hi]) => opt(v, k, (x) => isUint(x, lo, hi)))],
  5: [true, (v) => v instanceof Map && v.has(0) && isUint(v.get(0), 1, 999) && opt(v, 1, (x) => isUint(x, 0, 99))
    && opt(v, 2, (x) => isUint(x, 0, 995)) && opt(v, 3, (x) => isInt(x, -20, 20)) && opt(v, 4, (x) => isUint(x, 0, 20))
    && opt(v, 5, (x) => isUint(x, 0, 99)) && opt(v, 6, (x) => isInt(x, -20, 20))],
  6: [false, (v) => isArr(v, 6, 6) && v.every((x) => isUint(x, 1, 30))],
  7: [false, (v) => isArr(v, 6, 6) && v.every((x) => isInt(x, -30, 30))],
  8: [false, (v) => isUint(v, 0, 63)],
  9: [false, (v) => v instanceof Map && opt(v, 0, (x) => isUint(x, 0, 99)) && opt(v, 1, (x) => isInt(x, -20, 99))
    && opt(v, 2, (x) => isArr(x, 1, 9) && x.every((n) => isUint(n, 0, 99)))
    && opt(v, 3, (x) => isArr(x, 2, Infinity) && isUint(x[0], 1, 9) && isUint(x[1], 1, 99))],
  10: [false, (v) => isArr(v, 0, 12) && v.every((e) => isArr(e, 5, Infinity) && isUint(e[0], 1, 250) && isText(e[1], 10)
    && isUint(e[2], 1, 250) && isUint(e[3], 0, 255) && isUint(e[4], 0, 255)) && unique(v.map((e) => e[0]))],
  11: [false, (v) => isArr(v, 0, 4) && v.every((e) => isArr(e, 2, Infinity) && [6, 8, 10, 12].includes(e[0]) && isUint(e[1], 1, 40))
    && unique(v.map((e) => e[0]))],
  12: [false, (v) => isArr(v, 0, 12) && v.every((e) => isArr(e, 4, Infinity) && isUint(e[0], 1, 250) && isUint(e[1])
    && isText(e[2], 16) && isText(e[3], 40) && (e.length < 5 || isUint(e[4], 0, 255))) && unique(v.map((e) => e[0]))],
};

function parse(bytes, opts) {
  try { return decode(bytes, opts); } catch (e) { if (e instanceof DecodeError) throw new Refuse('E_DECODE'); throw e; }
}
function checkVersion(map) {
  if (!(map instanceof Map)) throw new Refuse('E_PACK_INVALID', 0);
  const v = map.get(0);
  if (!isArr(v, 2, Infinity) || !isUint(v[0]) || !isUint(v[1])) throw new Refuse('E_PACK_INVALID', 0);
  if (v[0] !== 2) throw new Refuse('E_PACK_VERSION', 2);
  if (v[1] > 255) throw new Refuse('E_PACK_INVALID', 0);
}

// Known fields only, canonical JSON names.
function mapToPack(m) {
  const p = fromMap(m, TOP);
  p.v = p.v.slice(0, 2);
  p.cid = p.cid.toString('hex');
  p.ident = fromMap(m.get(3), IDENT);
  if (m.has(4)) p.rules = fromMap(m.get(4), RULES);
  p.core = fromMap(m.get(5), CORE);
  if (m.has(9)) { p.cast = fromMap(m.get(9), CAST); if (p.cast.pact) p.cast.pact = p.cast.pact.slice(0, 2); }
  if (p.res) p.res = p.res.map((e) => e.slice(0, 5));
  if (p.hd) p.hd = p.hd.map((e) => e.slice(0, 2));
  if (p.quick) p.quick = p.quick.map((e) => (e[4] ? e.slice(0, 5) : e.slice(0, 4)));
  return p;
}

export function validatePackMap(m) {
  checkVersion(m);
  for (let key = 1; key <= 12; key++) {
    const [required, ok] = CHECK[key];
    if (!m.has(key)) { if (required) throw new Refuse('E_PACK_INVALID', key); continue; }
    if (!ok(m.get(key))) throw new Refuse('E_PACK_INVALID', key);
  }
  return mapToPack(m);
}
export const decodePack = (bytes) => validatePackMap(parse(bytes));

// ---- play state ----
export function fullPlay(s) {
  const slots = Array.from({ length: 9 }, (_, i) => (s.slots_spent || [])[i] || 0);
  return {
    v: s.v || [2, 0], cid: s.cid, pack_rev: s.pack_rev, seq: s.seq, hp: s.hp, temp: s.temp || 0, slots_spent: slots,
    pact_spent: s.pact_spent || 0, res_spent: { ...(s.res_spent || {}) }, hd_spent: { ...(s.hd_spent || {}) },
    death: (s.death || [0, 0]).slice(), cond: s.cond || 0, exh: s.exh || 0, conc: s.conc || 0,
    ini: s.ini === undefined ? null : s.ini, // 0 is a real initiative; null is none
  };
}
// Canonical form of 3.1: defaults omitted.
export function canonPlay(s) {
  const f = fullPlay(s);
  const out = { v: f.v.slice(0, 2), cid: f.cid, pack_rev: f.pack_rev, seq: f.seq, hp: f.hp };
  if (f.temp) out.temp = f.temp;
  const slots = trimZeros(f.slots_spent);
  if (slots.length) out.slots_spent = slots;
  if (f.pact_spent) out.pact_spent = f.pact_spent;
  for (const key of ['res_spent', 'hd_spent']) {
    const entries = Object.entries(f[key]).filter(([, n]) => n).sort((a, b) => a[0] - b[0]);
    if (entries.length) out[key] = Object.fromEntries(entries);
  }
  if (f.death[0] || f.death[1]) out.death = f.death;
  for (const key of ['cond', 'exh', 'conc']) if (f[key]) out[key] = f[key];
  // Writing key 14 needs minor version 1 or higher.
  if (f.ini !== null) { out.ini = f.ini; out.v = [out.v[0], Math.max(out.v[1], 1)]; }
  return out;
}
export function playToMap(json) {
  const m = toMap(json, PLAY);
  m.set(1, Buffer.from(json.cid, 'hex'));
  for (const [key, i] of [['res_spent', 8], ['hd_spent', 9]]) {
    if (json[key]) m.set(i, new Map(Object.entries(json[key]).map(([k, n]) => [Number(k), n])));
  }
  return m;
}
export const encodePlay = (s) => encode(playToMap(canonPlay(s)));

// pack is the canonical JSON the state will run on. Returns canonical play JSON (pack_rev and seq as sent).
export function validatePlayMap(m, pack) {
  checkVersion(m);
  const cid = m.get(1);
  if (!(cid instanceof Uint8Array) || cid.length !== 8) throw new Refuse('E_PACK_INVALID', 0x81);
  if (cid.toString('hex') !== pack.cid) throw new Refuse('E_CID_MISMATCH');
  const bad = (key) => { throw new Refuse('E_PACK_INVALID', 0x80 + key); };
  const slotsMax = (pack.cast && pack.cast.slots) || [];
  const pactMax = pack.cast && pack.cast.pact ? pack.cast.pact[1] : 0;
  const rules = { ...RULES_2014, ...(pack.rules || {}) };
  const spentMap = (v, max) => v instanceof Map && [...v].every(([k, n]) => max.has(k) && isUint(n, 0, max.get(k)));
  const resMax = new Map((pack.res || []).map((e) => [e[0], e[2]]));
  const hdMax = new Map((pack.hd || []).map((e) => [e[0], e[1]]));
  const quick = new Set((pack.quick || []).map((e) => e[0]));
  const checks = {
    2: [true, (v) => isUint(v, 1)], 3: [true, (v) => isUint(v)], 4: [true, (v) => isUint(v, 0, pack.core.hp_max)],
    5: [false, (v) => isUint(v, 0, 999)],
    6: [false, (v) => isArr(v, 0, 9) && v.every((n, i) => isUint(n, 0, slotsMax[i] || 0))],
    7: [false, (v) => isUint(v, 0, pactMax)], 8: [false, (v) => spentMap(v, resMax)], 9: [false, (v) => spentMap(v, hdMax)],
    10: [false, (v) => isArr(v, 2, 2) && v.every((n) => isUint(n, 0, 3))], 11: [false, (v) => isUint(v)],
    12: [false, (v) => isUint(v, 0, rules.exh_max)], 13: [false, (v) => v === 0 || v === 255 || (isUint(v, 1, 250) && quick.has(v))],
    14: [false, (v) => isInt(v, -20, 60)],
  };
  for (let key = 2; key <= 14; key++) {
    const [required, ok] = checks[key];
    if (!m.has(key)) { if (required) bad(key); continue; }
    if (!ok(m.get(key))) bad(key);
  }
  const s = fromMap(m, PLAY);
  s.cid = cid.toString('hex');
  s.v = s.v.slice(0, 2);
  for (const key of ['res_spent', 'hd_spent']) if (s[key]) s[key] = Object.fromEntries(s[key]);
  return canonPlay(s);
}
export const decodePlay = (bytes, pack) => validatePlayMap(parse(bytes), pack);

export const encodeBundle = (packBytes, playBytes) => Buffer.concat([Buffer.from([0x82]), packBytes, playBytes]);
// Returns { pack, play, packBytes }. The pack bytes are cut out whole, unknown content included.
export function decodeBundle(bytes) {
  const top = parse(bytes, { bundle: true });
  if (!Array.isArray(top) || top.length !== 2 || !top.every((x) => x instanceof Map)) throw new Refuse('E_DECODE');
  const pack = validatePackMap(top[0]);
  const play = validatePlayMap(top[1], pack);
  // Deterministic input: re-encoding the decoded map gives the original bytes.
  return { pack, play, packBytes: encode(top[0]) };
}
export function freshPlay(pack, seq) {
  return { v: [2, 0], cid: pack.cid, pack_rev: pack.rev, seq, hp: pack.core.hp_max };
}
