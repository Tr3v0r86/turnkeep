// Regenerates in memory, compares byte for byte, then round-trips what is on disk.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from './build.mjs';
import { OUT, differences, list } from './disk.mjs';
import { crcHex } from './crc32.mjs';
import { encode, decode } from './cbor.mjs';
import { decodePack, decodePlay, encodePack, encodePlay, decodeBundle, encodeBundle } from './pack.mjs';
import { decodeFrame, encodeFrame, wrap, unwrapStream } from './frames.mjs';
import { Host } from './host.mjs';
import { TRANSCRIPTS, makeDevice, applyEnv } from './transcripts.mjs';
import { prototypeSelfCheck } from './ledger.mjs';
import { MARA } from './fixtures.mjs';

let failed = false;
function section(name, errors, summary) {
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name}: ${summary}`);
  for (const e of errors) console.log('     ' + e);
  if (errors.length) failed = true;
}
const read = (p) => readFileSync(join(OUT, p));

const built = build();
section('reference values of VECTORS.md', built.problems,
  `${built.counts.codec} codec cases, ${built.counts.rules} rules cases, ${built.counts.frames} transcripts, ${built.counts.ledger} ledger scenarios`);
section('byte for byte', differences(built.files), `${built.files.size} files regenerated`);

{
  const errors = [];
  const manifest = JSON.parse(read('manifest.json')).files;
  for (const m of manifest) {
    const b = read(m.path);
    if (b.length !== m.bytes || crcHex(b) !== m.crc32) errors.push(m.path);
  }
  if (manifest.length !== list().length - 1) errors.push('manifest does not list every other file');
  section('manifest', errors, `${manifest.length} entries`);
}
{
  const errors = [];
  let n = 0;
  for (const path of list().filter((p) => p.endsWith('.cbor'))) {
    const bytes = read(path);
    const stem = path.slice(0, -5);
    n++;
    if (read(stem + '.hex').toString() !== bytes.toString('hex') + '\n') errors.push(path + ': hex differs');
    if (path.startsWith('packs/')) {
      const json = JSON.parse(read(stem + '.json'));
      if (JSON.stringify(decodePack(bytes)) === undefined || !encodePack(decodePack(bytes)).equals(bytes)) errors.push(path + ': decode, encode');
      if (!encodePack(json).equals(bytes)) errors.push(path + ': JSON does not encode to the bytes');
    } else if (path.includes('bundle')) {
      const b = decodeBundle(bytes);
      if (!encodeBundle(b.packBytes, encodePlay(b.play)).equals(bytes)) errors.push(path + ': bundle round trip');
    } else {
      const pack = path.includes('bram') ? decodePack(read('packs/bram-thorn.cbor'))
        : decodePack(read(path.includes('keep-rev8') ? 'packs/mara-vale-rev8.cbor' : 'packs/mara-vale.cbor'));
      if (!encodePlay(decodePlay(bytes, pack)).equals(bytes)) errors.push(path + ': decode, encode');
      if (!encodePlay(JSON.parse(read(stem + '.json'))).equals(bytes)) errors.push(path + ': JSON does not encode to the bytes');
    }
    if (!encode(decode(bytes, { bundle: path.includes('bundle') })).equals(bytes)) errors.push(path + ': generic CBOR round trip');
  }
  section('object round trips', errors, `${n} objects`);
}
{
  const errors = [];
  let frames = 0;
  for (const t of TRANSCRIPTS) {
    const lines = read(`frames/${t.id}.frames`).toString().split('\n').filter((l) => l && l[0] !== '#');
    for (const l of lines.filter((x) => x[0] !== '@')) {
      const raw = Buffer.from(l.slice(2), 'hex');
      const f = decodeFrame(raw);
      frames++;
      if (f.error || !encodeFrame(f.type, f.txn, f).equals(raw)) errors.push(`${t.id}: frame round trip ${l}`);
      const back = unwrapStream(wrap(raw));
      if (back.length !== 1 || !back[0].equals(raw)) errors.push(`${t.id}: serial wrap ${l}`);
    }
    errors.push(...replayDevice(t, lines), ...replayHost(t, lines));
  }
  section('transcripts', errors, `${TRANSCRIPTS.length} files, ${frames} frames round-tripped, replayed against device and host`);
}
{
  const results = prototypeSelfCheck();
  section('prototype self-check 4 to 11, 15, 16', results.filter((r) => !r.pass).map((r) => `${r.id} ${r.name}: ${r.detail}`), `${results.length} cases`);
}

// Device test as VECTORS.md 6.1 describes it. The link frame size comes from the next HELLO_ACK.
function replayDevice(t, lines) {
  const errors = [];
  const nextMax = (i) => Buffer.from(lines.slice(i).find((l) => l.startsWith('< 81')).slice(2), 'hex').readUInt16LE(3);
  let dev;
  let pending = [];
  for (let i = 0; i < lines.length; i++) {
    const [mark, rest] = [lines[i][0], lines[i].slice(2)];
    if (mark === '<') {
      const got = pending.shift();
      if (!got || got.toString('hex') !== rest) errors.push(`${t.id} device: expected ${rest}, got ${got && got.toString('hex')}`);
      continue;
    }
    if (pending.length) errors.push(`${t.id} device: extra frames ${pending.map((f) => f.toString('hex'))}`);
    pending = [];
    if (mark === '>') pending = dev.receive(Buffer.from(rest, 'hex'));
    else if (rest.startsWith('start ')) {
      const usb = lines[i + 1] === '@ carrier usb';
      dev = makeDevice(rest.slice(6), usb ? 'usb' : 'ble');
      dev.connect(usb ? 244 : nextMax(i));
    } else if (rest.startsWith('end ')) {
      const [pack, play] = rest.slice(4).split(' ');
      const a = dev.active;
      if (!a || !a.packBytes.equals(read(`packs/${pack}.cbor`)) || !encodePlay(a.play).equals(read(`play/${play}.cbor`))) errors.push(`${t.id} device: end state`);
    } else pending = applyEnv(dev, rest, rest === 'connect' ? nextMax(i) : 0);
  }
  return errors;
}

// Host test: a scripted fake device answers each ">" line with the "<" lines that follow it.
function replayHost(t, lines) {
  const wire = lines.filter((l) => l[0] === '>' || l[0] === '<');
  const queue = [];
  let at = 0;
  const gen = t.script(new Host());
  let input;
  try {
    for (let r = gen.next(); !r.done; r = gen.next(input)) {
      const a = r.value;
      input = undefined;
      if (a.send) {
        const line = '> ' + a.send.toString('hex');
        if (wire[at] !== line) return [`${t.id} host: emitted ${line}, file has ${wire[at]}`];
        for (at++; wire[at] && wire[at][0] === '<'; at++) queue.push(Buffer.from(wire[at].slice(2), 'hex'));
      } else if (a.recv) {
        input = queue.shift();
        if (!input) return [`${t.id} host: waiting with nothing to receive`];
      } else if (a.poll) input = queue.shift() || null;
    }
  } catch (e) {
    return [`${t.id} host: ${e.message}`];
  }
  return at === wire.length && !queue.length ? [] : [`${t.id} host: stopped at ${at} of ${wire.length}`];
}

console.log(`\nMara Vale pack: ${built.packBytes['mara-vale'].length} bytes (crc ${crcHex(built.packBytes['mara-vale'])})`);
console.log(`Bram Thorn pack: ${built.packBytes['bram-thorn'].length} bytes (crc ${crcHex(built.packBytes['bram-thorn'])})`);
console.log(failed ? 'check-vectors: FAILED' : 'check-vectors: all checks passed');
process.exit(failed ? 1 : 0);
