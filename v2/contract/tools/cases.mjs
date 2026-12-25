// codec-cases.json (VECTORS.md 4) and rules-cases.json (5).
import { encode, Raw } from './cbor.mjs';
import { packToMap, encodePack, encodePlay, playToMap, encodeBundle, decodePack, decodePlay, decodeBundle, Refuse, canonPlay } from './pack.mjs';
import { apply } from './rules.mjs';
import { MARA, MARA_REV8, BRAM, WORST, PLAYS, edit } from './fixtures.mjs';

const C1 = encodePack(MARA);
// Re-encode Mara Vale after editing its Map tree.
const viaMap = (fn, opts) => { const m = packToMap(MARA); const r = fn(m); return encode(r || m, opts); };
// Edit the byte stream: replace exactly one occurrence.
function patch(bytes, fromHex, toHex) {
  const hex = bytes.toString('hex');
  const at = hex.indexOf(fromHex);
  if (at < 0 || at % 2 || hex.indexOf(fromHex, at + 2) >= 0) throw new Error('patch not unique: ' + fromHex);
  return Buffer.from(hex.slice(0, at) + toHex + hex.slice(at + fromHex.length), 'hex');
}
const sub = (key, fn) => (m) => { fn(m.get(key)); };
const playMap = (name, fn) => { const m = playToMap(PLAYS[name]); fn(m); return encode(m); };

export function codecCases() {
  const out = [];
  const add = (id, object, bytes, expect, detail, note) => out.push({ id, object, hex: bytes.toString('hex'), expect, detail: expect === 'ok' ? null : detail, note });
  const ok = (id, object, bytes, note) => add(id, object, bytes, 'ok', null, note);
  const dec = (id, bytes, note) => add(id, 'pack', bytes, 'E_DECODE', 0, note);
  const inv = (id, detail, bytes, note) => add(id, 'pack', bytes, 'E_PACK_INVALID', detail, note);

  ok('C01', 'pack', C1, 'canonical Mara Vale');
  ok('C02', 'pack', encodePack(BRAM), 'Bram Thorn');
  ok('C03', 'pack', encodePack(WORST), 'worst-ascii');
  ok('C04', 'pack', viaMap((m) => { m.set(23, 'later'); }), 'unknown top-level key 23');
  ok('C05', 'pack', viaMap((m) => { m.set(0, [2, 9]); }), 'higher minor version');
  ok('C06', 'pack', viaMap((m) => { m.set(0, [2, 0, 7]); m.set(10, [[...MARA.res[0], 0], MARA.res[1]]); }), 'extra trailing array elements');
  ok('C07', 'pack', viaMap((m) => { for (const k of [...m.keys()]) if (![0, 1, 2, 3, 5].includes(k)) m.delete(k); m.set(5, new Map([[0, 40]])); }), 'required sections only');
  ok('C08', 'pack', viaMap(sub(3, (i) => i.set(0, 'Zo\u00eb'))), 'code point outside the font, drawn as ?');
  ok('C09', 'pack', viaMap((m) => { m.set(10, [[1, 'Ki \u00b7 pts', 3, 1, 255], [2, '\u00b7'.repeat(10), 1, 255, 255]]); }), 'limits count characters');
  ok('C10', 'pack', viaMap((m) => { m.get(12)[0] = [1, 9, ...MARA.quick[0].slice(2)]; }), 'unknown quick kind, treated as note');

  dec('C20', Buffer.concat([Buffer.from([0xbf]), C1.subarray(1), Buffer.from([0xff])]), 'indefinite-length top map');
  dec('C21', viaMap((m) => {
    const e = [...m];
    const i = e.findIndex(([k]) => k === 5);
    [e[i], e[i + 1]] = [e[i + 1], e[i]];
    return new Map(e);
  }, { keepOrder: true }), 'keys 5 and 6 swapped');
  dec('C22', (() => {
    const at = C1.indexOf(Buffer.from([0x02, 0x07, 0x03, 0xa4]));
    const b = Buffer.concat([C1.subarray(0, at + 2), Buffer.from([0x02, 0x07]), C1.subarray(at + 2)]);
    b[0] += 1;
    return b;
  })(), 'key 2 twice');
  dec('C23', viaMap(sub(5, (c) => c.set(1, new Raw([0xf9, 0x4c, 0x80])))), 'ac as half-float 18.0');
  dec('C24', viaMap(sub(3, (i) => i.set(3, new Raw([0x18, 0x04])))), 'level 4 not in shortest form');
  dec('C25', C1.subarray(0, C1.length - 1), 'last byte missing');
  dec('C26', Buffer.concat([C1, Buffer.from([0])]), 'trailing byte');
  dec('C27', patch(C1, '694d6172612056616c65', '694d617261c220616c65'), 'name holds C2 20');
  dec('C28', viaMap((m) => { m.set(23, [[[[]]]]); }), 'nesting depth 5');
  dec('C29', viaMap((m) => { m.set(23, new Raw([0xf6])); }), 'null');
  add('C30', 'pack', viaMap((m) => { m.set(0, [3, 0]); }), 'E_PACK_VERSION', 2, 'major 3');
  inv('C31', 1, viaMap((m) => { m.delete(1); }), 'cid missing');
  inv('C32', 2, viaMap((m) => { m.set(2, 0); }), 'rev 0');
  inv('C33', 3, viaMap(sub(3, (i) => i.set(0, 'A'.repeat(21)))), 'name of 21 characters');
  inv('C34', 3, viaMap(sub(3, (i) => i.set(2, ''))), 'empty cls');
  inv('C35a', 5, viaMap(sub(5, (c) => c.set(0, 0))), 'hp_max 0');
  inv('C35b', 5, viaMap(sub(5, (c) => c.set(0, 1000))), 'hp_max 1000');
  inv('C36', 6, viaMap((m) => { m.set(6, MARA.abil.slice(0, 5)); }), 'five abilities');
  inv('C37', 9, viaMap(sub(9, (c) => c.set(2, Array(10).fill(1)))), 'ten slot levels');
  inv('C38', 10, viaMap((m) => { m.set(10, [MARA.res[0], [1, ...MARA.res[1].slice(1)]]); }), 'duplicate res id');
  inv('C39', 10, viaMap((m) => { m.set(10, Array.from({ length: 13 }, (_, i) => [i + 1, 'R', 1, 0, 0])); }), '13 res entries');
  inv('C40', 11, viaMap((m) => { m.set(11, [[7, 4]]); }), 'die 7');
  inv('C41', 12, viaMap((m) => { m.get(12)[0] = [1, 0, 'Longsword', 'A'.repeat(41)]; }), 'detail of 41 characters');
  inv('C42', 3, viaMap((m) => { m.get(3).set(0, 'A'.repeat(21)); m.get(5).set(0, 0); }), 'first failing section wins');

  const mid = encodePlay(PLAYS.mid);
  ok('C50', 'play', mid, 'play/mid');
  ok('C51', 'play', playMap('fresh-first', (m) => {
    [[5, 0], [6, [0]], [7, 0], [8, new Map()], [9, new Map()], [10, [0, 0]], [11, 0], [12, 0], [13, 0]].forEach(([k, v]) => m.set(k, v));
  }), 'every optional key written at its default, equal to fresh-first');
  add('C52', 'play', playMap('mid', (m) => m.set(4, 41)), 'E_PACK_INVALID', 132, 'hp 41');
  add('C53', 'play', playMap('mid', (m) => m.set(6, [4])), 'E_PACK_INVALID', 134, 'slots_spent [4]');
  add('C54', 'play', playMap('mid', (m) => m.set(8, new Map([[9, 1]]))), 'E_PACK_INVALID', 136, 'unknown resource id 9');
  add('C55', 'play', encodePlay(PLAYS['bram-fresh']), 'E_CID_MISMATCH', 0, 'play/bram-fresh');
  add('C56', 'play', playMap('mid', (m) => m.set(0, [3, 0])), 'E_PACK_VERSION', 2, 'major 3');
  ok('C57', 'play', encodePlay(PLAYS['mid-ini']), 'play/mid-ini');
  add('C58', 'play', playMap('mid-ini', (m) => m.set(14, 61)), 'E_PACK_INVALID', 142, 'ini 61');
  add('C59', 'play', playMap('mid-ini', (m) => m.set(14, -21)), 'E_PACK_INVALID', 142, 'ini -21');

  ok('C60', 'bundle', encodeBundle(C1, mid), 'play/bundle-mara-mid');
  add('C61', 'bundle', encodeBundle(C1, encodePlay(PLAYS['bram-fresh'])), 'E_CID_MISMATCH', 0, 'Mara pack with Bram play');
  const c62 = Buffer.concat([encodeBundle(C1, mid), Buffer.from([0])]);
  c62[0] = 0x83;
  add('C62', 'bundle', c62, 'E_DECODE', 0, 'three items in the BUNDLE array');
  return out;
}

// Returns { expect, detail } for a case, judged by the reference decoder.
export function judge(c) {
  const bytes = Buffer.from(c.hex, 'hex');
  try {
    if (c.object === 'pack') decodePack(bytes);
    else if (c.object === 'play') decodePlay(bytes, MARA);
    else decodeBundle(bytes);
    return { expect: 'ok', detail: null };
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    return { expect: e.code, detail: e.detail };
  }
}

export function rulesCases() {
  const out = [];
  const base = canonPlay(PLAYS.mid);
  const add = (id, action, { pack = 'mara-vale', packJson = MARA, state = base } = {}) => {
    const r = apply(packJson, state, action);
    out.push({ id, pack, state: canonPlay(state), action, ...r });
    return r.expect;
  };
  const rev8 = (fn = () => {}) => edit(MARA_REV8, fn);
  const custom = (fn) => { const p = edit(MARA, fn); return { pack: p, packJson: p }; };
  const withState = (extra) => canonPlay({ ...base, ...extra });

  add('R01', { push: MARA_REV8 }, {});
  add('R02', { push: rev8((p) => { p.core.hp_max = 20; }) });
  add('R03', { push: rev8((p) => { p.core.hp_max = 10; }) });
  const big = rev8((p) => { p.core.hp_max = 400; });
  const after = add('R04a', { push: big });
  add('R04b', { push: edit(big, (p) => { p.rev = 9; p.core.hp_max = 40; }) }, { pack: big, packJson: big, state: after });
  add('R05', { push: rev8((p) => { p.cast.slots = [1]; }) });
  add('R06', { push: rev8((p) => { p.res = [p.res[0], [3, 'Luck', 2, 0, 255]]; }) });
  add('R07', { push: MARA_REV8 }, { state: withState({ hp: 0, death: [1, 2] }) });
  add('R08', { push: rev8((p) => { p.quick = p.quick.filter((q) => q[0] !== 4); }) }, { state: withState({ conc: 4 }) });
  add('R10', { rest: 'short' });
  add('R11', { rest: 'long' });
  add('R12', { rest: 'short' }, { state: withState({ res_spent: { 1: 3, 2: 1 } }) });
  const half = custom((p) => { p.rules.lr_hd_pct = 50; });
  add('R13', { rest: 'long' }, { ...half, state: withState({ hd_spent: { 10: 3 } }) });
  add('R14', { rest: 'long' }, { ...custom((p) => { p.rules.lr_hd_pct = 50; p.hd = [[10, 5], [6, 3]]; }), state: withState({ hd_spent: { 10: 3, 6: 2 } }) });
  add('R15', { rest: 'long' }, { ...custom((p) => { p.rules.lr_hd_pct = 50; p.hd = [[10, 1]]; }), state: withState({ hd_spent: { 10: 1 } }) });
  add('R16', { rest: 'long' }, custom((p) => { p.rules.flags = 0x27; }));
  add('R17', { rest: 'long' }, { ...custom((p) => { delete p.rules; }), state: withState({ hd_spent: { 10: 3 } }) });
  add('R18', { rest: 'long' }, { state: withState({ hp: 0, death: [0, 2], exh: 2 }) });
  add('R20', { damage: 7 });
  add('R21', { damage: 99 });
  add('R22', { heal: 99 });
  add('R23a', { temp: 3 });
  add('R23b', { temp: 8 });
  add('R24', { heal: 4 }, { state: withState({ hp: 0, death: [1, 2] }) });
  add('R25', { fail: 1 }, { state: withState({ hp: 0, death: [3, 0] }) });
  add('R30', { damage: 99 }, { state: withState({ conc: 4 }) });
  add('R31', { damage: 7 }, { state: withState({ conc: 255 }) });
  add('R32', { heal: 4 }, { state: withState({ hp: 0, death: [1, 2] }) });
  add('R33', { rest: 'short' }, { state: canonPlay(PLAYS['mid-ini']) });
  add('R34', { rest: 'long' }, { state: canonPlay(PLAYS['mid-ini']) });
  return out;
}

// The "Expected" column of VECTORS.md 5, as partial states. null means the field is absent (default).
export const RULES_EXPECT = {
  R01: [{ hp: 35, pack_rev: 8 }, false], R02: [{ hp: 7 }, false], R03: [{ hp: 1 }, true], R04a: [{ hp: 387 }, false],
  R04b: [{ hp: 27, pack_rev: 9 }, false], R05: [{ slots_spent: [1] }, true], R06: [{ res_spent: { 1: 1 } }, true],
  R07: [{ hp: 0, death: [1, 2] }, false], R08: [{ conc: null }, false],
  R10: [canonPlay(PLAYS['short-rest'])], R11: [canonPlay(PLAYS['long-rest'])], R12: [{ res_spent: { 1: 2 } }],
  R13: [{ hd_spent: { 10: 1 } }], R14: [{ hd_spent: { 6: 1 } }], R15: [{ hd_spent: null }], R16: [{ temp: 5 }],
  R17: [{ hd_spent: { 10: 1 } }], R18: [{ hp: 40, death: null, exh: 1 }], R20: [{ temp: null, hp: 25 }],
  R21: [{ temp: null, hp: 0 }], R22: [{ hp: 40, temp: 5 }], R23a: [{ temp: 5, seq: 23 }], R23b: [{ temp: 8 }],
  R24: [{ hp: 4, death: null }], R25: [{ death: [0, 1] }],
  R30: [{ hp: 0, conc: null }], R31: [{ hp: 25, conc: 255 }], R32: [{ hp: 4, conc: null }],
  R33: [{ ini: null, conc: 255 }], R34: [{ ini: null, conc: null, hp: 40 }],
};
