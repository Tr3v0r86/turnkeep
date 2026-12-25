// Party beacon reference (PARTY-LINK.md 3, ROUND3-SPEC.md 4.2). Node's own crypto, synthetic names only.
import { pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import { crc32 } from './crc32.mjs';

export const BEACON_LEN = 52;
const FLAG = { down: 1, dead: 2, stable: 4, leaving: 8, ask: 32, dm: 64 };

export function normalise(code) {
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length >= 6 && c.length <= 12 ? c : null;
}
export const keyFor = (code) => pbkdf2Sync(normalise(code), 'turnkeep party v1', 200000, 16, 'sha256');
export const tagFor = (key) => (crc32(key) & 0xffff).toString(16).toUpperCase().padStart(4, '0');

// fields: { down, dead, stable, leaving, ask, dm, ini, hp, hp_max, temp, name }. ini null or absent: none.
export function encodeBody(f) {
  const b = Buffer.alloc(28);
  b[0] = Object.entries(FLAG).reduce((v, [k, bit]) => v | (f[k] ? bit : 0), 0);
  b[1] = f.ini === undefined || f.ini === null ? 0 : f.ini + 100;
  b.writeUInt16LE(f.hp, 2);
  b.writeUInt16LE(f.hp_max, 4);
  b.writeUInt16LE(f.temp || 0, 6);
  b.write(f.name, 8, 20, 'latin1');
  return b;
}

// box: 6 hex digits, the last three bytes of the address.
export function header({ box, epoch, boot, count }, version = 1) {
  const h = Buffer.alloc(16);
  h.write('TK', 0, 'latin1');
  h[2] = version;
  h.write(box, 3, 3, 'hex');
  h.writeUInt16LE(epoch, 6);
  h.writeUInt32LE(boot, 8);
  h.writeUInt32LE(count, 12);
  return h;
}

export function seal(key, ids, body, version = 1) {
  const h = header(ids, version);
  const c = createCipheriv('aes-128-ccm', key, h.subarray(3, 16), { authTagLength: 8 });
  c.setAAD(h, { plaintextLength: body.length });
  return Buffer.concat([h, c.update(body), c.final(), c.getAuthTag()]);
}

export function open(key, frame) {
  const d = createDecipheriv('aes-128-ccm', key, frame.subarray(3, 16), { authTagLength: 8 });
  d.setAuthTag(frame.subarray(44));
  d.setAAD(frame.subarray(0, 16), { plaintextLength: 28 });
  try {
    const body = d.update(frame.subarray(16, 44));
    d.final();
    return body;
  } catch {
    return null;
  }
}

// Acceptance checks 1 to 4 of PARTY-LINK.md 3.2. own: this box's id. Returns the member or { refused }.
export function receive(key, own, frame) {
  if (frame.length !== BEACON_LEN || frame.toString('latin1', 0, 2) !== 'TK' || frame[2] !== 1) return { refused: 'format' };
  const box = frame.toString('hex', 3, 6);
  if (box === own) return { refused: 'own' };
  const b = open(key, frame);
  if (!b) return { refused: 'tag' };
  const hp = b.readUInt16LE(2);
  const max = b.readUInt16LE(4);
  const temp = b.readUInt16LE(6);
  if (max < 1 || max > 999 || hp > max || temp > 999 || b[8] === 0) return { refused: 'body' };
  const zero = b.indexOf(0, 8);
  const name = [...b.subarray(8, zero < 0 ? 28 : zero)]
    .map((c) => ((c >= 0x20 && c <= 0x7e) || c === 0xb7 ? String.fromCharCode(c) : '?')).join('');
  const has = (k) => (b[0] & FLAG[k]) !== 0;
  return {
    box, epoch: frame.readUInt16LE(6), boot: frame.readUInt32LE(8), count: frame.readUInt32LE(12),
    down: has('down'), dead: has('dead'), stable: has('stable'), leaving: has('leaving'),
    dm: has('dm'), ask: has('ask') && has('dm'), // the rest flag counts only with the DM flag
    ini: b[1] >= 80 && b[1] <= 160 ? b[1] - 100 : null, hp, hp_max: max, temp, name,
  };
}

// Check 5: last is the previous accepted member of the same id.
export function replayOk(last, next, lastStale) {
  if (!last) return true;
  if (last.epoch !== next.epoch) return lastStale;
  return next.boot > last.boot || (next.boot === last.boot && next.count > last.count);
}

// ---- vectors/party.json ----
const who = (name, hp, hpMax, extra = {}) => ({ name, hp, hp_max: hpMax, temp: 0, ...extra });
const ids = (box, epoch, boot, count) => ({ box, epoch, boot, count });
const MARA_ID = 'c31a2b';
export const BEACONS = [
  ['P1', 'MARA42', ids(MARA_ID, 0x5eed, 1, 1), who('Mara Vale', 27, 40, { temp: 5 })],
  ['P2', 'MARA42', ids('c33c4d', 0x1234, 7, 300), who('Bram Thorn', 0, 24, { down: true })],
  ['P3', 'MARA42', ids(MARA_ID, 0x5eed, 1, 2), who('Mara Vale', 27, 40, { temp: 5, leaving: true })],
  ['P4', 'MARA42', ids('c35e6f', 0xffff, 0xffffffff, 0xffffffff), who('W\u00b7' + 'W'.repeat(18), 999, 999, { temp: 999 })],
  ['P5', 'BRAM42', ids(MARA_ID, 0x5eed, 1, 1), who('Mara Vale', 27, 40, { temp: 5 })],
  ['P6', 'MARA42', ids(MARA_ID, 0x5eed, 1, 3), who('Mara Vale', 0, 40, { down: true, ini: 17 })],
  ['P7', 'MARA42', ids(MARA_ID, 0x5eed, 1, 4), who('Mara Vale', 27, 40, { temp: 5, ini: 17, ask: true })],
  ['P8', 'MARA42', ids('c37a8b', 0x7777, 2, 1), who('DM', 1, 1, { dm: true, ask: true })],
  ['P9', 'MARA42', ids('c37a8b', 0x7777, 2, 2), who('DM', 1, 1, { dm: true })],
];

export function partyVectors() {
  const keys = { MARA42: keyFor('MARA42'), BRAM42: keyFor('BRAM42') };
  const made = Object.fromEntries(BEACONS.map(([id, code, at, f]) => [id, seal(keys[code], at, encodeBody(f))]));
  const beacons = BEACONS.map(([id, code, at, f]) => ({
    id, code, ...at, fields: f, body: encodeBody(f).toString('hex'), frame: made[id].toString('hex'),
  }));

  // Every refusal is judged by a box with code MARA42 and id `own`, after accepting the beacons in `after`.
  const p1 = made.P1;
  const refused = [];
  const bad = (id, note, frame, reason, extra = {}) =>
    refused.push({ id, note, own: 'c30000', after: [], frame: frame.toString('hex'), reason, ...extra });
  const flip = (at) => { const b = Buffer.from(p1); b[at] ^= 1; return b; };
  [['magic', 0, 'format'], ['version', 2, 'format'], ['id', 3, 'tag'], ['epoch', 6, 'tag'], ['boot', 8, 'tag'],
    ['count', 12, 'tag'], ['body', 16, 'tag'], ['tag', 51, 'tag']].forEach(([part, at, reason], i) =>
    bad(`X0${i + 1}`, `P1 with bit 0 of byte ${at} (${part}) flipped`, flip(at), reason));
  bad('X09', 'P1 cut to 51 bytes', p1.subarray(0, 51), 'format');
  bad('X10', 'P1 padded to 53 bytes', Buffer.concat([p1, Buffer.from([0])]), 'format');
  bad('X11', 'correctly sealed with version 2', seal(keys.MARA42, BEACONS[0][2], encodeBody(BEACONS[0][3]), 2), 'format');
  bad('X12', 'P1 again after P3', p1, 'replay', { after: ['P3'] });
  bad('X13', 'P5: sealed with the BRAM42 key', made.P5, 'tag');
  bad('X14', 'P1 received by the box that sent it', p1, 'own', { own: MARA_ID });
  [['X15', 'hp over hp_max', who('Mara Vale', 41, 40)], ['X16', 'hp_max 0', who('Mara Vale', 0, 0)],
    ['X17', 'empty name', who('', 27, 40)], ['X18', 'temp 1000', who('Mara Vale', 27, 40, { temp: 1000 })],
    ['X19', 'hp_max 1000', who('Mara Vale', 27, 1000)]]
    .forEach(([id, note, f], i) => bad(id, note, seal(keys.MARA42, ids(MARA_ID, 0x5eed, 1, 10 + i), encodeBody(f)), 'body'));

  const codes = ['MARA42', 'mara-42', 'BRAM42'].map((code) => ({
    code, normalised: normalise(code), key: keyFor(code).toString('hex'), tag: tagFor(keyFor(code)),
  }));
  return { codes, beacons, refused };
}
