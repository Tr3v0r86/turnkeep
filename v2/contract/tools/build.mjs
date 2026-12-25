// Builds every vector file in memory and checks it against the reference values of VECTORS.md.
import { readFileSync } from 'node:fs';
import { crc32, crcHex } from './crc32.mjs';
import { encodeFrame, wrap, unwrapStream } from './frames.mjs';
import { encodePack, encodePlay, encodeBundle, canonPlay } from './pack.mjs';
import { PACKS, PLAYS, MARA } from './fixtures.mjs';
import { codecCases, judge, rulesCases, RULES_EXPECT } from './cases.mjs';
import { TRANSCRIPTS, record, stats } from './transcripts.mjs';
import { ledgerScenarios } from './ledger.mjs';
import { partyVectors } from './party.mjs';
import { LOGS, encodeLog, decodeLog, summarise } from './log.mjs';
import { portraitVector } from './portrait.mjs';

// ---- reference values copied from VECTORS.md ----
const REF_PACK = { 'mara-vale': [392, '079cc3ce'], 'mara-vale-rev8': [392, 'e27d94ed'], 'bram-thorn': [301, 'c5b7a346'], 'worst-ascii': [1242] };
const REF_PLAY = {
  'fresh-first': [22, '7e4882e0'], mid: [41, '1f75fe17'], 'fresh-after-reset': [23, 'fa869cbe'], 'keep-rev8': [42, 'ca05caec'],
  'after-rollback': [42, 'bb7d5b3e'], 'short-rest': [36, 'e289d66f'], 'long-rest': [27, '5d05d351'], 'bram-fresh': [22, '51451b50'],
  'mid-ini': [46, 'b05020ab'],
  'bram-switched': [23, 'c85724f4'], 'bundle-mara-mid': [434, 'e5ae039b'],
};
const REF_FRAMES = {
  '01-clean-20': [30, 8, '28854dff3faf9521'], '02-clean-244': [7, 5, '391e60965ba5a469'], '03-rejected-chunk': [31, 8, '5151ac06fd9c9ac7'],
  '04-crc-mismatch': [12, 9, '73c74e66f1be9fb4'], '05-revision-conflict': [9, 7, '0f472b2eeb566309'],
  '06-auth-prompt-timeout': [8, 7, '795c034fb884503e'], '07-auth-window-closed': [10, 8, '30c628d588a80dc9'],
  '08-abort-resume': [32, 9, '55aaca8e952ea37d'], '09-abort-discard': [15, 6, '6526d4a5a9b4c947'], '10-drop-resume': [19, 9, '50d8685a61233e05'],
  '11-identical': [7, 5, 'c9a29e836d92b893'], '12-read-play': [7, 7, '4f570dc1ced46a62'], '13-switch-rollback': [9, 9, 'f3c7135a9b9bff24'],
  '14-party': [18, 16, 'd8585380a19a5da2'], '15-setup': [9, 8, 'a70b2074156bf817'],
  '16-log': [17, 13, '1a0a453b79b2d548'], '17-portrait-remove': [13, 12, '196462c608107d82'],
};

// ---- reference values copied from PARTY-LINK.md 3.4 and ROUND3-SPEC.md 3.M and 4.2 ----
const REF_CODES = [
  ['MARA42', '03175cad55d9495954d13d143274eacc', 'AE1C'], ['BRAM42', 'b7ff0a0a2eebc700de5261d651e79dd8', 'BD38'],
];
const REF_BEACONS = {
  P1: ['00001b00280005004d6172612056616c650000000000000000000000',
    '544b01c31a2bed5e0100000001000000095ecd431dd5d75e29197624284e1e17e78d6a0095c8ca27f4d60208c9cd8a4d2960d22d'],
  P2: ['01000000180000004272616d2054686f726e00000000000000000000',
    '544b01c33c4d3412070000002c0100007edb2c52739b75ec778f3e8451f8439413fb150b51bbcb4996e024c6746a9ca578db5e53'],
  P3: ['08001b00280005004d6172612056616c650000000000000000000000',
    '544b01c31a2bed5e01000000020000005084d755ede6ad6880303aa5653aeaccdcba77dde69797e094af2b8b0ba72fdc74885305'],
  P4: ['0000e703e703e70357b7575757575757575757575757575757575757',
    '544b01c35e6ffffffffffffffffffffffe95f1621d1ffc728e1b582c1f02fab222b4706d0ed1e2573b55f32d17db5026da4e41b3'],
  P5: ['00001b00280005004d6172612056616c650000000000000000000000',
    '544b01c31a2bed5e0100000001000000bf68b513ed5b828b7c9647954c9fcafd5795c931fed8dde00ad489bb112281536ce63d36'],
  P6: ['01750000280000004d6172612056616c650000000000000000000000',
    '544b01c31a2bed5e0100000003000000f3586060f03a2ed72d207ddc89e7b60b974c62decc09e041bdd59fbaa50441d6e4e4b5d1'],
  P7: ['20751b00280005004d6172612056616c650000000000000000000000',
    '544b01c31a2bed5e01000000040000009a55a21cbfe4e36961621b215bdb262677756ff5012cda3bc05c9f494bb4280f12b84e0e'],
  P8: ['6000010001000000444d000000000000000000000000000000000000',
    '544b01c37a8b777702000000010000009cd99d41f4d54dc7e9738ab76b465c9bf33347d04036473d9125a86c2963d74e1f76642c'],
  P9: ['4000010001000000444d000000000000000000000000000000000000',
    '544b01c37a8b77770200000002000000c8d161f97469bf56f6aa9a0ccce6aef43ef51b74163cb07ab98c9a022b4f1f869912c783'],
};
const REF_LOGS = {
  example: ['01070800070000004d41524156414c450100070021000000010002001f00000007020000280000000100280000000000041000000000000002000400040000000600000028000000',
    'ae6fda09', { damage: 40, healed: 4, lowest: 0, down: 1, long_rests: 1, short_rests: 0, hp_end: 40 }],
  'undo-twice': ['01050800050000004d41524156414c4501000500230000000100030020000000070100002300000007010000280000000100040024000000',
    '61d4bf56', { damage: 4, healed: 0, lowest: 36, down: 0, hp_end: 36 }],
};

export function build() {
  const files = new Map();
  const problems = [];
  const need = (ok, msg) => { if (!ok) problems.push(msg); };
  const text = (path, s) => files.set(path, Buffer.from(s, 'utf8'));
  const json = (path, v) => text(path, JSON.stringify(v, null, 2) + '\n');
  const object = (path, bytes, [size, crc]) => {
    files.set(path + '.cbor', bytes);
    text(path + '.hex', bytes.toString('hex') + '\n');
    need(bytes.length === size, `${path}: ${bytes.length} bytes, VECTORS.md says ${size}`);
    need(!crc || crcHex(bytes) === crc, `${path}: crc ${crcHex(bytes)}, VECTORS.md says ${crc}`);
  };

  const packBytes = {};
  for (const [name, p] of Object.entries(PACKS)) {
    packBytes[name] = encodePack(p);
    json(`packs/${name}.json`, p);
    object(`packs/${name}`, packBytes[name], REF_PACK[name]);
  }
  for (const [name, s] of Object.entries(PLAYS)) {
    json(`play/${name}.json`, canonPlay(s));
    object(`play/${name}`, encodePlay(s), REF_PLAY[name]);
  }
  object('play/bundle-mara-mid', encodeBundle(packBytes['mara-vale'], encodePlay(PLAYS.mid)), REF_PLAY['bundle-mara-mid']);

  // checksums.json
  const crcCases = [
    ['K1', Buffer.from('123456789'), 'cbf43926'], ['K2', Buffer.alloc(0), '00000000'], ['K3', Buffer.from([0]), 'd202ef8d'],
    ['K4', Buffer.from(Array.from({ length: 256 }, (_, i) => i)), '29058c73'],
  ].map(([id, input, want]) => {
    need(crcHex(input) === want, `${id}: ${crcHex(input)}`);
    return { id, input_hex: input.toString('hex'), crc32: crcHex(input) };
  });
  const s3 = encodeFrame('BEGIN', 1, { object: 1, flags: 0, length: packBytes['mara-vale'].length, crc32: crc32(packBytes['mara-vale']), expect_rev: 0, base_seq: 0 });
  const serial = [
    ['S1', Buffer.from('01000200', 'hex'), '0201020205fbdaceab00'], ['S2', Buffer.from('0401', 'hex'), '0704016de7b25200'],
    ['S3', s3, '04020101078801cec39c0701010101010101059c92951800'],
  ].map(([id, frame, want]) => {
    const wire = wrap(frame);
    need(wire.toString('hex') === want, `${id}: ${wire.toString('hex')}`);
    return { id, frame_hex: frame.toString('hex'), wire_hex: wire.toString('hex') };
  });
  const flipped = Buffer.from(serial[1].wire_hex, 'hex');
  flipped[2] ^= 1;
  const streams = [
    ['S4', Buffer.concat([Buffer.from('boot ok\0'), Buffer.from(serial[0].wire_hex, 'hex')]), [serial[0].frame_hex]],
    ['S5', flipped, []],
  ].map(([id, wire, want]) => {
    const got = unwrapStream(wire).map((f) => f.toString('hex'));
    need(JSON.stringify(got) === JSON.stringify(want), `${id}: ${JSON.stringify(got)}`);
    return { id, wire_hex: wire.toString('hex'), frames_hex: got };
  });
  json('checksums.json', { crc32: crcCases, serial, serial_streams: streams });

  const codec = codecCases();
  for (const c of codec) {
    const got = judge(c);
    need(got.expect === c.expect && got.detail === c.detail, `${c.id}: decoder says ${got.expect} ${got.detail}, expected ${c.expect} ${c.detail}`);
  }
  json('codec-cases.json', codec);

  const rules = rulesCases();
  for (const c of rules) {
    const [want, lossy] = RULES_EXPECT[c.id];
    for (const [k, v] of Object.entries(want)) {
      const got = c.expect[k] === undefined ? null : c.expect[k];
      need(JSON.stringify(got) === JSON.stringify(v), `${c.id}: ${k} is ${JSON.stringify(got)}, expected ${JSON.stringify(v)}`);
    }
    need(lossy === undefined || c.lossy === lossy, `${c.id}: lossy is ${c.lossy}, expected ${lossy}`);
    need(c.expect.seq === (c.id === 'R23a' ? c.state.seq : c.state.seq + 1), `${c.id}: seq ${c.expect.seq}`);
  }
  const named = (id) => rules.find((c) => c.id === id).expect;
  need(JSON.stringify(named('R01')) === JSON.stringify(canonPlay(PLAYS['keep-rev8'])), 'R01 differs from play/keep-rev8');
  json('rules-cases.json', rules);

  for (const t of TRANSCRIPTS) {
    const r = record(t);
    const s = stats(r.lines);
    const [out, inn, check] = REF_FRAMES[t.id];
    need(s.out === out && s.in === inn, `${t.id}: ${s.out} > and ${s.in} <, VECTORS.md says ${out} and ${inn}`);
    need(s.check === check, `${t.id}: check ${s.check}, VECTORS.md says ${check}`);
    const [packName, playName] = t.end;
    const a = r.dev.active;
    need(a && a.packBytes.equals(packBytes[packName]) && encodePlay(a.play).equals(files.get(`play/${playName}.cbor`)), `${t.id}: end state differs`);
    text(`frames/${t.id}.frames`, r.text);
  }

  const ledger = ledgerScenarios();
  problems.push(...ledger.failures);
  for (const sc of ledger.files) json(`ledger/${sc.id}.json`, sc);

  text('OPEN-QUESTIONS.md', readFileSync(new URL('./open-questions.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n'));

  const party = partyVectors();
  for (const [code, key, tag] of REF_CODES) {
    const got = party.codes.find((c) => c.code === code);
    need(got.key === key && got.tag === tag, `party code ${code}: ${got.key} ${got.tag}`);
  }
  for (const b of party.beacons) {
    const [body, frame] = REF_BEACONS[b.id];
    need(b.body === body, `${b.id}: body ${b.body}`);
    need(b.frame === frame, `${b.id}: frame ${b.frame}`);
  }
  json('party.json', party);

  for (const [name, log] of Object.entries(LOGS)) {
    const bytes = encodeLog(log);
    const [hex, crc, want] = REF_LOGS[name];
    need(bytes.toString('hex') === hex && crcHex(bytes) === crc, `log/${name}: ${bytes.toString('hex')} ${crcHex(bytes)}`);
    const summary = summarise(decodeLog(bytes));
    for (const [k, v] of Object.entries(want)) need(summary[k] === v, `log/${name}: ${k} is ${summary[k]}, expected ${v}`);
    text(`log/${name}.hex`, bytes.toString('hex') + '\n');
    json(`log/${name}.json`, { length: bytes.length, crc32: crcHex(bytes), ...decodeLog(bytes), summary });
  }

  const portrait = portraitVector();
  need(portrait.crc32 === 'e3ce0c50' && portrait.head_hex === '010180804d41524156414c4500000000', `portrait ${portrait.crc32}`);
  need(portrait.remove.crc32 === 'af96a98e' && portrait.remove.hex === '010100004d41524156414c4500000000', `portrait remove ${portrait.remove.crc32}`);
  json('portrait/test.json', portrait);

  const manifest = [...files.keys()].sort().map((path) => ({ path, bytes: files.get(path).length, crc32: crcHex(files.get(path)) }));
  json('manifest.json', { files: manifest });
  return { files, problems, packBytes, counts: { codec: codec.length, rules: rules.length, frames: TRANSCRIPTS.length, ledger: ledger.files.length } };
}
