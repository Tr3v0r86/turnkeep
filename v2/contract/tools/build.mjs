// Builds every vector file in memory and checks it against the reference values of VECTORS.md.
import { readFileSync } from 'node:fs';
import { crc32, crcHex } from './crc32.mjs';
import { encodeFrame, wrap, unwrapStream } from './frames.mjs';
import { encodePack, encodePlay, encodeBundle, canonPlay } from './pack.mjs';
import { PACKS, PLAYS, MARA } from './fixtures.mjs';
import { codecCases, judge, rulesCases, RULES_EXPECT } from './cases.mjs';
import { TRANSCRIPTS, record, stats } from './transcripts.mjs';
import { ledgerScenarios } from './ledger.mjs';

// ---- reference values copied from VECTORS.md ----
const REF_PACK = { 'mara-vale': [392, '079cc3ce'], 'mara-vale-rev8': [392, 'e27d94ed'], 'bram-thorn': [301, 'c5b7a346'], 'worst-ascii': [1242] };
const REF_PLAY = {
  'fresh-first': [22, '7e4882e0'], mid: [41, '1f75fe17'], 'fresh-after-reset': [23, 'fa869cbe'], 'keep-rev8': [42, 'ca05caec'],
  'after-rollback': [42, 'bb7d5b3e'], 'short-rest': [36, 'e289d66f'], 'long-rest': [27, '5d05d351'], 'bram-fresh': [22, '51451b50'],
  'bram-switched': [23, 'c85724f4'], 'bundle-mara-mid': [434, 'e5ae039b'],
};
const REF_FRAMES = {
  '01-clean-20': [30, 8, '28854dff3faf9521'], '02-clean-244': [7, 5, '391e60965ba5a469'], '03-rejected-chunk': [31, 8, '5151ac06fd9c9ac7'],
  '04-crc-mismatch': [12, 9, '73c74e66f1be9fb4'], '05-revision-conflict': [9, 7, '0f472b2eeb566309'],
  '06-auth-prompt-timeout': [8, 7, '795c034fb884503e'], '07-auth-window-closed': [10, 8, '30c628d588a80dc9'],
  '08-abort-resume': [32, 9, '55aaca8e952ea37d'], '09-abort-discard': [15, 6, '6526d4a5a9b4c947'], '10-drop-resume': [19, 9, '50d8685a61233e05'],
  '11-identical': [7, 5, 'c9a29e836d92b893'], '12-read-play': [7, 7, '4f570dc1ced46a62'], '13-switch-rollback': [9, 9, 'f3c7135a9b9bff24'],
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
  const s3 = encodeFrame('BEGIN', 1, { object: 1, flags: 0, length: 392, crc32: crc32(packBytes['mara-vale']), expect_rev: 0, base_seq: 0 });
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

  const manifest = [...files.keys()].sort().map((path) => ({ path, bytes: files.get(path).length, crc32: crcHex(files.get(path)) }));
  json('manifest.json', { files: manifest });
  return { files, problems, packBytes, counts: { codec: codec.length, rules: rules.length, frames: TRANSCRIPTS.length, ledger: ledger.files.length } };
}
