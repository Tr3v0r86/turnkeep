#!/usr/bin/env node
// Builds the portable core with zig cc and runs every host test.
//   node tools/host-test.mjs [--only name] [--shots] [--build-only]
// TK_PYTHON overrides the Python that carries the ziglang package.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { crc32 } from '../../v2/contract/tools/crc32.mjs';
import { encodeFrame, decodeFrame, E } from '../../v2/contract/tools/frames.mjs';
import { encodePack, decodePack, decodePlay, encodePlay, canonPlay } from '../../v2/contract/tools/pack.mjs';
import { MARA, MARA_REV8, BRAM } from '../../v2/contract/tools/fixtures.mjs';

const FW = fileURLToPath(new URL('..', import.meta.url));
const VEC = join(FW, '..', 'v2', 'contract', 'vectors');
const OUT = join(FW, 'build-host');
const PY = process.env.TK_PYTHON
  || join(homedir(), '.venvs', 'turnkeep-fw', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const EXE = process.platform === 'win32' ? '.exe' : '';
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const CORE = readdirSync(join(FW, 'core', 'src')).filter((f) => f.endsWith('.c')).map((f) => join(FW, 'core', 'src', f));
const FONTDIR = join(FW, 'boards', 'tdisplay-s3-v2', 'main', 'fonts');
const FONTS = ['h104', 'h90', 'b28', 'b20', 'r20'].map((f) => join(FONTDIR, `tk_${f}.c`));
const HOST = (f) => join(FW, 'hosttest', f);
const STRICT = ['-std=c99', '-Wall', '-Wextra', '-Werror', '-pedantic', '-fsanitize=undefined', '-g'];
const INC = ['-DLV_LVGL_H_INCLUDE_SIMPLE', '-I', join(FW, 'core', 'include'), '-I', join(FW, 'hosttest'), '-I', join(FW, 'hosttest', 'shim')];

const results = [];
function record(name, pass, total, failures = []) {
  results.push({ name, pass, total, failures });
  console.log(`${pass === total && total > 0 ? 'ok  ' : 'FAIL'} ${name.padEnd(12)} ${pass}/${total}`);
  for (const f of failures.slice(0, 8)) console.log('       ' + String(f).replace(/\n/g, '\n       '));
  if (failures.length > 8) console.log(`       ... ${failures.length - 8} more`);
}
// list: [label, fn]; fn throws to fail
function run(name, list) {
  if (only && only !== name) return;
  const failures = [];
  for (const [label, fn] of list) {
    try { fn(); } catch (e) { failures.push(`${label}: ${e.message.split('\n').slice(0, 12).join('\n')}`); }
  }
  record(name, list.length - failures.length, list.length, failures);
}

function cc(argv, label) {
  const r = spawnSync(PY, ['-m', 'ziglang', 'cc', ...argv], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`${label} did not compile:\n${r.error || ''}${r.stderr}`);
}

mkdirSync(OUT, { recursive: true });
const SIM = join(OUT, 'turnkeep-sim' + EXE);
const VECEXE = join(OUT, 'vec' + EXE);
const UNIT = join(OUT, 'unit' + EXE);
try {
  cc([...STRICT, ...INC, '-o', VECEXE, ...CORE, HOST('vec.c')], 'vec');
  // the generated fonts and raster.c are host-only, so they are not held to -pedantic
  cc(['-std=c99', '-Wall', '-Werror', '-Wno-unused-function', '-fsanitize=undefined', ...INC, '-o', SIM, ...CORE, ...FONTS, HOST('sim.c'),
    HOST('kv_mem.c'), HOST('raster.c'), ...(process.platform === 'win32' ? [] : ['-lm'])], 'sim');
  cc([...STRICT, '-O1', ...INC, '-o', UNIT, ...CORE, HOST('unit.c'), HOST('kv_mem.c')], 'unit');
  console.log('built build-host/turnkeep-sim, vec, unit');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
if (args.includes('--build-only')) process.exit(0);

// ---- static checks ----
run('purity', CORE.concat(readdirSync(join(FW, 'core', 'include')).map((f) => join(FW, 'core', 'include', f))).map((path) => [path, () => {
  for (const m of readFileSync(path, 'utf8').matchAll(/#include\s+([<"])([^>"]+)[>"]/g)) {
    const ok = m[1] === '<' ? ['stdint.h', 'stdbool.h', 'stddef.h', 'string.h'].includes(m[2]) : /^tk_\w+\.h$/.test(m[2]);
    assert.ok(ok, 'forbidden include ' + m[2]);
  }
}]));

run('frames', CORE.map((path) => [path, () => {
  cc(['-std=c99', '-Os', '-Wframe-larger-than=256', '-Werror', ...INC, '-c', path, '-o', join(OUT, 'frame.o')], 'frame check');
}]).concat([['a 300 byte local must be rejected', () => {
  const src = join(OUT, 'big_frame.c');
  writeFileSync(src, 'void use(char*);\nvoid f(void){char b[300];use(b);}\n');
  assert.throws(() => cc(['-std=c99', '-Os', '-Wframe-larger-than=256', '-Werror', '-c', src, '-o', join(OUT, 'big.o')], 'x'));
}]]));

run('ui-shim', [['ui_lvgl.c compiles against the stand-in header (not LVGL)', () => {
  const src = join(FW, 'boards', 'tdisplay-s3-v2', 'main', 'ui_lvgl.c');
  cc([...STRICT, ...INC, '-c', src, '-o', join(OUT, 'ui.o')], 'ui_lvgl');
}]]);

// ---- vectors ----
const json = (p) => JSON.parse(readFileSync(join(VEC, p), 'utf8'));
const hexfile = (p) => readFileSync(join(VEC, p), 'utf8').trim();
function vec(lines) {
  const r = spawnSync(VECEXE, [], { input: lines.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error('vec exited ' + r.status + ' ' + r.stderr);
  return r.stdout.trim().split(/\r?\n/).map((l) => JSON.parse(l));
}

const sums = json('checksums.json');
run('checksums', [
  ...sums.crc32.map((c) => [c.id, () => assert.equal(vec(['crc ' + c.input_hex])[0].crc32, c.crc32)]),
  ...sums.serial.map((c) => [c.id, () => {
    assert.equal(vec(['wrap ' + c.frame_hex])[0].wire, c.wire_hex);
    assert.deepEqual(vec(['unwrap ' + c.wire_hex])[0].frames, [c.frame_hex]);
  }]),
  ...sums.serial_streams.map((c) => [c.id, () => assert.deepEqual(vec(['unwrap ' + c.wire_hex])[0].frames, c.frames_hex)]),
]);

const maraHex = hexfile('packs/mara-vale.hex');
const rev8Hex = hexfile('packs/mara-vale-rev8.hex');
const midHex = hexfile('play/mid.hex');
const maraJson = json('packs/mara-vale.json');
const plain = (v) => JSON.parse(JSON.stringify(v));

run('codec', json('codec-cases.json').map((c) => [c.id + ' ' + c.note, () => {
  const line = c.object === 'play' ? `play ${maraHex} ${c.hex}` : `${c.object} ${c.hex}`;
  const got = vec([line])[0];
  assert.equal(got.expect, c.expect);
  assert.equal(got.detail, c.detail);
  if (c.expect !== 'ok') return;
  if (c.object === 'pack') assert.deepEqual(got.json, plain(decodePack(Buffer.from(c.hex, 'hex'))));
  if (c.object === 'play') assert.deepEqual(got.json, plain(decodePlay(Buffer.from(c.hex, 'hex'), maraJson)));
}]));

run('files', [
  ...readdirSync(join(VEC, 'packs')).filter((f) => f.endsWith('.hex')).map((f) => [f, () => {
    const got = vec(['pack ' + hexfile('packs/' + f)])[0];
    assert.deepEqual(got.json, json('packs/' + f.replace('.hex', '.json')));
  }]),
  ...readdirSync(join(VEC, 'play')).filter((f) => f.endsWith('.hex') && !f.startsWith('bundle')).map((f) => [f, () => {
    const pack = f.startsWith('bram') ? 'bram-thorn' : f === 'keep-rev8.hex' ? 'mara-vale-rev8' : 'mara-vale';
    const got = vec([`play ${hexfile(`packs/${pack}.hex`)} ${hexfile('play/' + f)}`])[0];
    assert.equal(got.expect, 'ok');
    assert.equal(got.encoded, hexfile('play/' + f));
    assert.deepEqual(got.json, json('play/' + f.replace('.hex', '.json')));
  }]),
]);

const packOf = (p) => (typeof p === 'string' ? json(`packs/${p}.json`) : p);
run('rules', json('rules-cases.json').map((c) => [c.id, () => {
  const [verb, arg] = Object.entries(c.action)[0];
  const value = verb === 'push' ? encodePack(packOf(arg)).toString('hex') : String(arg);
  const got = vec([`rule ${encodePack(packOf(c.pack)).toString('hex')} ${encodePlay(c.state).toString('hex')} ${verb} ${value}`])[0];
  assert.deepEqual(got.expect, c.expect);
  if (c.lossy !== undefined) assert.equal(got.lossy, c.lossy);
}]));

// ---- simulator ----
function sim(lines) {
  const r = spawnSync(SIM, [], { input: lines.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('simulator exited ' + r.status + '\n' + r.stderr.slice(0, 600));
  const out = [];
  let cur = [];
  for (const l of r.stdout.split(/\r?\n/)) {
    if (l === 'ok') { out.push(cur); cur = []; } else if (l.startsWith('err ')) throw new Error(`${l} after "${lines[out.length]}"`);
    else if (l) cur.push(l);
  }
  assert.equal(out.length, lines.length, 'one ok per input line');
  return out;
}

run('transcripts', readdirSync(join(VEC, 'frames')).sort().map((file) => [file, () => {
  const lines = readFileSync(join(VEC, 'frames', file), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
  const input = [];
  const expect = []; // frames expected after input[i]
  const add = (l) => { input.push(l); expect.push([]); };
  const usb = lines.includes('@ carrier usb');
  const frameMax = (from) => { // from the next HELLO_ACK in the file
    const ack = lines.slice(from).find((l) => l.startsWith('< 81'));
    return Buffer.from(ack.slice(2), 'hex').readUInt16LE(3);
  };
  let end = null;
  lines.forEach((l, i) => {
    if (l.startsWith('> ')) return add(l);
    if (l.startsWith('< ')) return expect[expect.length - 1].push(l);
    const item = l.slice(2);
    if (item === 'start mid' || item === 'start empty') {
      add(item === 'start empty' ? '@ start empty' : `@ load ${maraHex} ${midHex}`);
      if (usb) { add('@ carrier usb'); add('@ window 0'); } else { add('@ window 42'); add(`@ connect ${frameMax(i)}`); }
    } else if (item === 'window open') add('@ window 60');
    else if (item === 'connect') add(`@ connect ${frameMax(i)}`);
    else if (item.startsWith('end ')) end = item.slice(4);
    else if (item !== 'carrier usb' && item !== 'player agrees') add('@ ' + item);
    return undefined;
  });
  add('@ state');
  const out = sim(input);
  for (let i = 0; i < input.length - 1; i++) assert.deepEqual(out[i], expect[i], `replies to "${input[i].slice(0, 60)}"`);
  const state = JSON.parse(out[input.length - 1][0].slice(2));
  if (end === 'empty') { assert.equal(state.rev, 0); return; }
  const [pack, play] = end.split(' ');
  assert.equal(state.pack_crc, crc32(readFileSync(join(VEC, `packs/${pack}.cbor`))).toString(16).padStart(8, '0'), 'pack');
  assert.equal(state.play_hex, hexfile(`play/${play}.hex`), 'play');
}]));

const KEYS = ['view', 'row', 'pending', 'hp', 'temp', 'slots_spent', 'res_spent', 'hd_spent', 'death', 'undo_depth', 'dim'];
const nonZero = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n));
run('ledger', readdirSync(join(VEC, 'ledger')).sort().map((file) => [file, () => {
  const sc = json('ledger/' + file);
  const pack = json(`packs/${sc.pack}.json`);
  const s = sc.start;
  const play = canonPlay({ v: [2, 0], cid: pack.cid, pack_rev: pack.rev, seq: 1, hp: s.hp, temp: s.temp, slots_spent: s.slots_spent,
    res_spent: nonZero(s.res_spent), hd_spent: nonZero(s.hd_spent), death: s.death });
  const c = sc.config;
  const input = [`@ config undo_ms=${c.undo_ms} wake=${+c.wake_consumes} dim=${+c.start_dim}`,
    `@ load ${hexfile(`packs/${sc.pack}.hex`)} ${encodePlay(play).toString('hex')}`];
  const marks = [];
  for (const step of sc.steps) {
    for (const [side, down] of step.edges) input.push(`@ edge ${step.t} ${side} ${down}`);
    input.push(`@ until ${step.t}`, '@ state');
    marks.push([input.length - 1, step]);
  }
  const out = sim(input);
  for (const [at, step] of marks) {
    if (!step.after) continue;
    const got = JSON.parse(out[at].find((l) => l.startsWith('= ')).slice(2));
    for (const key of KEYS) {
      assert.ok(isDeepStrictEqual(got[key], step.after[key]),
        `t=${step.t} ${key}: got ${JSON.stringify(got[key])}, expected ${JSON.stringify(step.after[key])}`);
    }
  }
}]));

// ---- session behaviour (VECTORS 6.4, protocol timers) ----
const rev8 = Buffer.from(rev8Hex, 'hex');
const bram = Buffer.from(hexfile('packs/bram-thorn.hex'), 'hex');
const mara = Buffer.from(maraHex, 'hex');
const playBytes = Buffer.from(midHex, 'hex');
const f = (type, txn, fields) => '> ' + encodeFrame(type, txn, fields).toString('hex');
const HELLO = f('HELLO', 0, { protocol: 2, flags: 0 });
const begin = (txn, bytes = rev8, extra = {}) => f('BEGIN', txn, {
  object: 1, flags: 0, length: bytes.length, crc32: crc32(bytes), expect_rev: 7, base_seq: 0, ...extra,
});
const data = (txn, offset, size = 16, bytes = rev8) => f('DATA', txn, { offset, data: bytes.subarray(offset, offset + size) });

class Box {
  constructor(lines = []) { this.lines = [...lines]; }
  // runs the whole script again (it is deterministic) and returns the output of the new lines
  do(...more) {
    const from = this.lines.length;
    this.lines.push(...more);
    return sim(this.lines).slice(from).flat();
  }
  frames(...more) { return this.do(...more).filter((l) => l.startsWith('< ')).map((l) => decodeFrame(Buffer.from(l.slice(2), 'hex'))); }
  one(...more) { const r = this.frames(...more); assert.equal(r.length, 1, 'one reply, got ' + r.map((x) => x.type)); return r[0]; }
  none(...more) { const r = this.frames(...more); assert.equal(r.length, 0, 'no reply, got ' + r.map((x) => x.type + ' ' + (x.code ?? ''))); }
  err(line, name, detail = 0) { const r = this.one(line); assert.deepEqual([r.type, r.code, r.detail], ['ERROR', E[name], detail]); }
  state() { return JSON.parse(this.do('@ state').find((l) => l.startsWith('= ')).slice(2)); }
}
const mid = () => new Box([`@ load ${maraHex} ${midHex}`, '@ window 42']);
function open(frameMax = 20) {
  const b = mid();
  b.do(`@ connect ${frameMax}`, HELLO);
  return b;
}
const whole = (txn, extra = {}, bytes = rev8) => [begin(txn, bytes, extra), data(txn, 0, 240, bytes),
  ...(bytes.length > 240 ? [data(txn, 240, 240, bytes)] : [])];
const WANT = { ADVERTISE: 1, DISCONNECT: 2, DIM: 4, SLEEP: 8 };
function collect(box, ...more) { // DATA frames of a read, as bytes
  return Buffer.concat(box.frames(...more).filter((x) => x.type === 'DATA').map((x) => x.data));
}
function read(object, frameMax) {
  const b = open(frameMax);
  const head = b.one(f('GET', 1, { object }));
  assert.equal(head.type, 'BEGIN');
  let got = collect(b, f('BEGIN_ACK', 1, { next_offset: 0, ack_every: 8 }));
  let commit = null;
  for (let i = 0; i < 80 && !commit; i++) {
    const frames = b.frames(f('ACK', 1, { next_offset: got.length, status: 0 }));
    commit = frames.find((x) => x.type === 'COMMIT');
    got = Buffer.concat([got, ...frames.filter((x) => x.type === 'DATA').map((x) => x.data)]);
  }
  assert.ok(commit, 'device sends COMMIT');
  assert.equal(got.length, head.length);
  assert.equal(crc32(got), head.crc32);
  b.none(f('COMMIT_ACK', 1, { rev: 0, seq: 0, result: 0 }));
  return got;
}

run('session', Object.entries({
  'duplicate chunk is rejected'() {
    const b = open(); b.do(begin(1), data(1, 0));
    const r = b.one(data(1, 0));
    assert.deepEqual([r.status, r.next_offset], [1, 16]);
  },
  'two rejections inside 500 ms give one ACK'() {
    const b = open(); b.do(begin(1));
    b.one(data(1, 32));
    b.none(data(1, 48));
    b.do('@ wait 500');
    b.one(data(1, 64));
  },
  'data past the end'() { const b = open(244); b.do(begin(1, rev8.subarray(0, 100))); b.err(data(1, 0, 240), 'E_LENGTH'); },
  'COMMIT early'() { const b = open(); b.do(begin(1)); b.err(f('COMMIT', 1), 'E_LENGTH'); },
  'COMMIT repeated after its reply'() {
    const b = open(244); b.do(...whole(1));
    const a = b.one(f('COMMIT', 1));
    assert.equal(a.type, 'COMMIT_ACK');
    assert.deepEqual(b.one(f('COMMIT', 1)), a);
  },
  'BEGIN while open, then a reused txn'() {
    const b = open(); b.do(begin(1));
    b.err(begin(2), 'E_BUSY');
    b.do(f('ABORT', 1, { mode: 0, reason: 0 }));
    b.err(begin(1), 'E_BAD_STATE', 2);
  },
  'unknown type, object and flag bits'() {
    const b = open();
    b.err('> 5500', 'E_BAD_FRAME', 0x55);
    b.err(begin(1, rev8, { object: 9 }), 'E_UNSUPPORTED', 9);
    b.err(begin(2, rev8, { flags: 4 }), 'E_UNSUPPORTED', 4);
    b.err('> 0201', 'E_BAD_FRAME', 2);
  },
  'PACK of 4097 bytes'() { open().err(begin(1, rev8, { length: 4097 }), 'E_TOO_LARGE', 1); },
  'PLAY with a stale base_seq, then FORCE'() {
    const b = open(244);
    const stale = { object: 2, base_seq: 22 };
    b.err(begin(1, playBytes, stale), 'E_SEQ_CONFLICT');
    b.one(begin(2, playBytes, { ...stale, flags: 2 }));
    b.do(f('DATA', 2, { offset: 0, data: playBytes }));
    assert.equal(b.one(f('COMMIT', 2)).type, 'PROMPT');
    const r = b.one('@ prompt accept');
    assert.deepEqual([r.type, r.seq], ['COMMIT_ACK', 24]);
  },
  'gap timeout then resume, with the PUSH FAILED toast'() {
    const b = open(); b.do(begin(1), data(1, 0));
    b.err('@ wait 5000', 'E_TIMEOUT', 0);
    assert.equal(b.state().toast, 'PUSH FAILED');
    assert.equal(b.one(begin(2)).next_offset, 16);
  },
  'total timeout at 120 s'() {
    const b = open(); b.do(begin(1));
    const lines = [];
    for (let i = 0; i < 29; i++) lines.push('@ wait 4000', data(1, 64));
    b.do(...lines);
    b.err('@ wait 4000', 'E_TIMEOUT', 1);
  },
  'prompt declined'() {
    const b = open(244); b.do(...whole(1, { flags: 1 }));
    b.one(f('COMMIT', 1));
    b.err('@ prompt decline', 'E_USER_DECLINED');
    assert.equal(b.state().rev, 7);
  },
  'frames before HELLO, and HELLO with protocol 3'() {
    const b = mid(); b.do('@ connect 20');
    b.err(f('STAT', 0), 'E_BAD_STATE', 6);
    assert.equal(b.do(f('HELLO', 0, { protocol: 3, flags: 0 }))[0], '< 7f000302');
    b.err(f('STAT', 0), 'E_BAD_STATE', 6);
  },
  'window timer across a drop'() {
    const b = open();
    b.do('@ wait 100000', '@ disconnect');
    assert.equal(b.state().window_ms, 42000);
    b.do('@ wait 30000', '@ connect 20', '@ disconnect');
    assert.equal(b.state().window_ms, 20000);
    b.do('@ wait 20000');
    assert.equal(b.state().window_ms, 0);
  },
  'window closes after a success once the host leaves'() {
    const b = open(244); b.do(...whole(1), f('COMMIT', 1));
    assert.ok(b.state().window_ms > 0);
    b.do('@ disconnect');
    assert.equal(b.state().window_ms, 0);
  },
  'connected with no HELLO for 30 s'() {
    const b = mid(); b.do('@ connect 20', '@ wait 29980');
    assert.equal(b.state().want & WANT.DISCONNECT, 0);
    b.do('@ wait 40');
    const s = b.state();
    assert.equal(s.want & WANT.DISCONNECT, WANT.DISCONNECT);
    assert.ok(s.window_ms > 0, 'the window resumes');
  },
  'session idle for 120 s closes the window'() {
    const b = open(); b.do('@ wait 119980');
    assert.ok(b.state().window_ms > 0);
    b.do('@ wait 40');
    const s = b.state();
    assert.deepEqual([s.window_ms, s.want & WANT.DISCONNECT], [0, WANT.DISCONNECT]);
  },
  'ten minute hard limit'() {
    const b = open();
    for (let i = 0; i < 5; i++) b.lines.push('@ wait 100000', f('STAT', 0));
    b.do('@ wait 99000');
    assert.ok(b.state().window_ms > 0);
    b.do('@ wait 1100');
    assert.equal(b.state().window_ms, 0);
  },
  'BYE drops the suspended transfer and closes'() {
    const b = open(); b.do(begin(1), data(1, 0), f('BYE', 0));
    assert.equal(b.state().window_ms, 0);
    b.do('@ disconnect', '@ window 60', '@ connect 20', HELLO);
    assert.equal(b.one(begin(1)).next_offset, 0);
  },
  'holding both while receiving cancels'() {
    const b = open(); b.do(begin(1), data(1, 0));
    assert.equal(b.state().screen, 'receiving');
    b.none('@ press L 100', '@ press R 100');
    const r = b.one('@ press LR 1300');
    assert.deepEqual([r.type, r.code, r.detail], ['ERROR', E.E_USER_DECLINED, 1]);
    assert.equal(b.one(begin(2)).next_offset, 0);
  },
  'sender resends once after 3 s, then drops the read'() {
    const b = open(20);
    b.do(f('GET', 1, { object: 1 }));
    const first = collect(b, f('BEGIN_ACK', 1, { next_offset: 0, ack_every: 8 }));
    assert.equal(first.length, 128);
    b.none('@ wait 2980');
    assert.ok(first.equals(collect(b, '@ wait 20')), 'same eight chunks again');
    b.none('@ wait 2000');
    b.none(f('ACK', 1, { next_offset: 128, status: 0 }));
  },
  'offset past the object is ignored, ack_every 0 is 1'() {
    const b = open(20);
    b.do(f('GET', 1, { object: 1 }));
    assert.equal(collect(b, f('BEGIN_ACK', 1, { next_offset: 0, ack_every: 0 })).length, 16);
    b.none(f('ACK', 1, { next_offset: 4000, status: 0 }));
  },
  'GET PACK at frame_max 20'() { assert.ok(read(1, 20).equals(mara)); },
  'GET BUNDLE at frame_max 244'() { assert.equal(read(3, 244).toString('hex'), hexfile('play/bundle-mara-mid.hex')); },
  'push a BUNDLE'() {
    const bundle = Buffer.concat([Buffer.from([0x82]), rev8, playBytes]);
    const b = open(244); b.do(begin(1, bundle, { object: 3, base_seq: 23 }));
    for (let at = 0; at < bundle.length; at += 240) b.do(data(1, at, 240, bundle));
    const p = b.one(f('COMMIT', 1));
    assert.deepEqual([p.type, p.reasons], ['PROMPT', 2]);
    assert.equal(b.one('@ prompt accept').type, 'COMMIT_ACK');
    const s = b.state();
    assert.deepEqual([s.rev, s.hp, s.seq], [8, 27, 24]);
  },
  'the other carrier is busy'() {
    const b = open(244);
    b.do('@ carrier usb');
    b.err(HELLO, 'E_BUSY');
    b.err(f('STAT', 0), 'E_BUSY');
    b.do('@ carrier ble');
    assert.equal(b.one(f('STAT', 0)).type, 'STAT_ACK');
  },
  'USB with the window closed answers HELLO and STAT only'() {
    const b = new Box([`@ load ${maraHex} ${midHex}`, '@ carrier usb']);
    assert.equal(b.one(HELLO).link, 0);
    assert.equal(b.one(f('STAT', 0)).type, 'STAT_ACK');
    b.err(f('GET', 1, { object: 1 }), 'E_NOT_AUTHORISED');
    b.err(f('ROLLBACK', 0), 'E_NOT_AUTHORISED');
  },
  'empty box: PLAY and GET have no object, ROLLBACK too'() {
    const b = new Box(['@ start empty', '@ connect 244']);
    assert.equal(b.one(HELLO).link, 1);
    b.err(begin(1, playBytes, { object: 2, expect_rev: 0 }), 'E_NO_OBJECT', 2);
    b.err(f('GET', 2, { object: 1 }), 'E_NO_OBJECT', 1);
    b.err(f('ROLLBACK', 0), 'E_NO_OBJECT');
    assert.equal(b.one(f('STAT', 0)).slots, 0);
  },
  'activation failure is E_STORAGE and keeps the old character'() {
    const b = open(244); b.do(...whole(1), '@ kv fail 2');
    b.err(f('COMMIT', 1), 'E_STORAGE');
    const s = b.state();
    assert.deepEqual([s.rev, s.seq, s.toast], [7, 23, 'PUSH FAILED']);
  },
  'link window by gesture, LINK screen, both closes'() {
    const b = new Box([`@ load ${maraHex} ${midHex}`]);
    assert.equal(b.state().window_ms, 0);
    b.do('@ press LR 1300', '@ wait 500', '@ press LR 1300');
    let s = b.state();
    assert.equal(s.screen, 'link');
    assert.ok(s.window_ms > 58000 && (s.want & WANT.ADVERTISE));
    b.do('@ press L 100', '@ press R 100');
    assert.equal(b.state().screen, 'link');
    b.do('@ press LR 100');
    s = b.state();
    assert.deepEqual([s.screen, s.window_ms], ['hp', 0]);
  },
  'a push that ends without success goes back to LINK'() {
    const screen = (b) => b.state().screen;
    const words = (b) => JSON.parse(b.do('@ screen')[0].slice(2)).cmds.map((c) => c.text);
    const asked = () => { const b = open(244); b.do(...whole(1, { flags: 1 })); b.one(f('COMMIT', 1)); return b; };
    let b = asked(); b.do('@ prompt decline');
    assert.equal(screen(b), 'link', 'declined');
    assert.ok(!words(b).includes('PUSH FAILED'), 'a decline has no message');
    b = asked(); b.do('@ wait 600', '@ press L 100');
    assert.equal(screen(b), 'link', 'declined by button');
    b = asked(); b.do('@ wait 20000');
    assert.equal(screen(b), 'link', 'prompt timeout');
    assert.ok(words(b).includes('PUSH FAILED'));
    b = open(); b.do(begin(1), data(1, 0), '@ disconnect');
    assert.equal(screen(b), 'link', 'dropped link');
    b.do('@ press L 100', '@ wait 1500');
    assert.deepEqual([screen(b), b.state().hp], ['link', 27], 'single presses do nothing');
    b.do('@ press LR 100');
    assert.deepEqual([screen(b), b.state().window_ms], ['hp', 0], 'both closes');
    b = open(); b.do(begin(1), data(1, 0), '@ press LR 1300');
    assert.equal(screen(b), 'link', 'cancelled on the box');
    b = open(244); b.do(...whole(1, {}, bram), f('COMMIT', 1), '@ prompt accept');
    assert.equal(screen(b), 'hp', 'success returns the main screen');
    b.do(f('ROLLBACK', 0), '@ prompt decline');
    assert.equal(screen(b), 'hp', 'and it stays after a later refusal');
  },
  'LINK screen leaves when the window times out'() {
    const b = new Box([`@ load ${maraHex} ${midHex}`, '@ press LR 1300', '@ wait 500', '@ press LR 1300', '@ wait 61000']);
    assert.equal(b.state().screen, 'hp');
  },
  'dim after 20 s, sleep after 30 min, never while linked'() {
    const b = new Box([`@ load ${maraHex} ${midHex}`, '@ wait 19980']);
    assert.equal(b.state().dim, false);
    b.do('@ wait 40');
    assert.equal(b.state().dim, true);
    b.do(`@ wait ${30 * 60 * 1000}`);
    assert.equal(b.state().want & WANT.SLEEP, WANT.SLEEP);
    const linked = new Box(['@ start empty', '@ carrier usb', HELLO]);
    for (let i = 0; i < 1; i++) linked.lines.push('@ wait 100000', f('STAT', 0));
    assert.equal(linked.state().want & WANT.SLEEP, 0);
  },
  'a press made while receiving, released after COMMIT_ACK, does nothing'() {
    for (const side of ['L', 'R']) {
      const b = open(244); b.do(begin(1), `@ edge 200 ${side} 1`, '@ until 300', data(1, 0, 240), data(1, 240, 240));
      assert.equal(b.one(f('COMMIT', 1)).type, 'COMMIT_ACK');
      const before = b.state();
      b.do(`@ edge 400 ${side} 0`, '@ until 3000');
      const s = b.state();
      assert.deepEqual([s.hp, s.temp, s.pending, s.seq], [before.hp, before.temp, null, before.seq]);
    }
  },
  'minus held from receiving past the end commits nothing'() {
    const b = open(244); b.do(begin(1), '@ edge 200 L 1', '@ until 300', data(1, 0, 240), data(1, 240, 240), f('COMMIT', 1),
      '@ until 2500', '@ edge 2500 L 0', '@ until 5000');
    const s = b.state();
    assert.deepEqual([s.rev, s.hp, s.temp, s.pending, s.seq], [8, 35, 5, null, 24]);
  },
  'minus down when the link drops takes no damage'() {
    const b = open(244); b.do(begin(1), '@ edge 200 L 1', '@ until 300', '@ disconnect', '@ edge 400 L 0', '@ until 3000');
    const s = b.state();
    assert.deepEqual([s.hp, s.temp, s.pending, s.seq], [27, 5, null, 23]);
    assert.equal(s.screen, 'link'); // 4.1: the window is still open
    b.do('@ press LR 100', '@ wait 500', '@ press L 100', '@ wait 2000'); // close it: the buttons work again
    assert.equal(b.state().seq, 24);
  },
  'rollback keeps the pending number of the outgoing sheet'() {
    const b = open(244);
    b.do(...whole(1, {}, bram), f('COMMIT', 1), '@ prompt accept', '@ wait 2000', '@ press R 60');
    assert.ok(b.state().pending);
    const was = b.state();
    b.do(f('ROLLBACK', 0), '@ prompt accept', f('ROLLBACK', 0), '@ prompt accept');
    const s = b.state();
    assert.equal(s.rev, was.rev);
    assert.equal(s.hp + s.temp, was.hp + was.temp + 1);
  },
  'a rollback that cannot be saved says so on screen'() {
    const b = open(244);
    b.do(...whole(1, {}, bram), f('COMMIT', 1), '@ prompt accept', f('ROLLBACK', 0), '@ kv fail 1');
    b.err('@ prompt accept', 'E_STORAGE');
    const s = b.state();
    assert.deepEqual([s.rev, s.toast], [1, 'PUSH FAILED']);
  },
  'PLAY push over a pending number is refused at BEGIN'() {
    const b = open(244); b.do('@ press L 60');
    b.err(begin(1, playBytes, { object: 2, base_seq: 23 }), 'E_SEQ_CONFLICT');
    const s = b.state();
    assert.deepEqual([s.pending, s.seq], [null, 24]);
    b.one(begin(2, playBytes, { object: 2, base_seq: 24 }));
  },
  'COMMIT after an overrun or a timeout repeats the error'() {
    const b = open(244); b.do(begin(1, rev8.subarray(0, 100)), data(1, 0, 240));
    b.err(f('COMMIT', 1), 'E_LENGTH');
    b.do(begin(2), '@ wait 5100');
    b.err(f('COMMIT', 2), 'E_TIMEOUT', 0);
  },
  'a sheet refused at the last write is not the rollback copy'() {
    const b = open(244); b.do(...whole(1), '@ kv fail 4');
    b.err(f('COMMIT', 1), 'E_STORAGE');
    b.do('@ kv ok');
    assert.equal(b.one(f('STAT', 0)).slots, 1);
    b.err(f('ROLLBACK', 0), 'E_NO_OBJECT');
    b.do('@ reboot');
    assert.deepEqual([b.state().rev, b.state().slots], [7, 1]);
  },
  'resume after HELLO'() {
    const b = open(); b.do(begin(1), data(1, 0), HELLO);
    assert.equal(b.one(begin(1)).next_offset, 16);
  },
  'a long resource name keeps its value on the rest sheet'() {
    const label = '\u00b7'.repeat(10);
    const pack = encodePack({ ...MARA, res: [[1, label, 250, 255, 255]] });
    const play = encodePlay(canonPlay({ v: [2, 0], cid: MARA.cid, pack_rev: MARA.rev, seq: 1, hp: 40, res_spent: { 1: 250 } }));
    const b = new Box([`@ load ${pack.toString('hex')} ${play.toString('hex')}`, '@ press LR 1300', '@ wait 500']);
    const shown = JSON.parse(b.do('@ screen')[0].slice(2)).cmds.map((c) => c.text);
    assert.ok(shown.includes(label + ' 0>250'), JSON.stringify(shown));
  },
  'storage fault is on the empty screen'() {
    const b = new Box(['@ start empty', '@ storage fault']);
    const view = JSON.parse(b.do('@ screen')[0].slice(2));
    assert.equal(view.overflow, false);
    assert.ok(view.cmds.some((c) => c.text === 'NO STORAGE'));
  },
}).map(([name, fn]) => [name, fn]));

// ---- prompt buttons (protocol 3.4) ----
function prompting(before = []) {
  const b = open(244);
  b.do(...whole(1, { flags: 1 }), ...before);
  b.one(f('COMMIT', 1));
  return b;
}
run('prompt', Object.entries({
  'a hold that began before the prompt never accepts'() {
    const b = open(244);
    b.do(...whole(1, { flags: 1 }), '@ edge 0 R 1', '@ until 2000');
    b.one(f('COMMIT', 1));
    b.none('@ wait 5000');
    assert.equal(b.state().screen, 'prompt');
  },
  'a plus press starting within 500 ms never accepts'() {
    const b = prompting();
    b.none('@ edge 200 R 1', '@ until 3000', '@ edge 3020 R 0', '@ until 3200');
    assert.equal(b.state().screen, 'prompt');
  },
  'a minus press starting within 500 ms never declines'() {
    const b = prompting();
    b.none('@ edge 200 L 1', '@ until 1000', '@ edge 1020 L 0', '@ until 1400');
    assert.equal(b.state().screen, 'prompt');
  },
  'a prompt replaced between two polls starts its own timer'() {
    const b = prompting(); b.do('@ wait 1000', HELLO, ...whole(1, { flags: 1 }));
    b.one(f('COMMIT', 1));
    b.none('@ press R 2000'); // begins 20 ms after the new prompt
    assert.equal(b.state().screen, 'prompt');
    assert.equal(b.one('@ press R 1100').type, 'COMMIT_ACK');
  },
  'HELLO takes the prompt down and nothing is written'() {
    const b = prompting();
    b.do(HELLO, '@ wait 100');
    const s = b.state();
    assert.deepEqual([s.screen, s.rev, s.prompt], ['link', 7, null]);
  },
  'reason 4: a rollback asks'() {
    const b = open(244); b.do(...whole(1, {}, bram), f('COMMIT', 1), '@ prompt accept');
    assert.equal(b.one(f('ROLLBACK', 0)).reasons, 16);
  },
  'reason 8: same character, rev not newer'() {
    const pack = encodePack({ ...MARA, core: { ...MARA.core, ac: 19 } }); // rev 7, other bytes
    const b = open(244); b.do(...whole(1, {}, pack));
    assert.equal(b.one(f('COMMIT', 1)).reasons, 8);
  },
  'tap plus does nothing'() { const b = prompting(); b.none('@ wait 600', '@ press R 100'); assert.equal(b.state().screen, 'prompt'); },
  '980 ms held does not accept, 1000 ms does'() {
    const b = prompting();
    b.none('@ edge 600 R 1', '@ until 1580');
    const r = b.one('@ until 1600');
    assert.equal(r.type, 'COMMIT_ACK');
  },
  'released at 1000 ms does not accept'() {
    const b = prompting();
    b.none('@ edge 600 R 1', '@ edge 1600 R 0', '@ until 2400');
    assert.equal(b.state().screen, 'prompt');
  },
  'tap minus declines'() {
    const b = prompting(); b.do('@ wait 600');
    const r = b.one('@ press L 100');
    assert.deepEqual([r.code, r.detail], [E.E_USER_DECLINED, 0]);
  },
  'tap both declines'() {
    const b = prompting(); b.do('@ wait 600');
    assert.equal(b.one('@ press LR 100').code, E.E_USER_DECLINED);
  },
  'silence for 20 s'() {
    const b = prompting();
    b.none('@ wait 19980');
    assert.equal(b.one('@ wait 20').code, E.E_PROMPT_TIMEOUT);
    assert.equal(b.state().hp, 27);
  },
  'the answering press does not count on the main screen'() {
    const b = prompting(); b.do('@ edge 600 R 1', '@ until 2500', '@ edge 2520 R 0', '@ until 6000');
    const s = b.state();
    assert.deepEqual([s.screen, s.hp, s.temp, s.pending], ['hp', 48, 0, null]);
  },
}).map(([name, fn]) => [name, fn]));

// ---- storage: power cut after every step, failed saves ----
function cutRuns(prefix, action, oldState, newState) {
  const seen = new Set();
  for (let n = 0; n <= 8; n++) {
    const b = new Box([...prefix, `@ kv cut ${n}`, ...action, '@ reboot']);
    const s = b.state();
    const got = JSON.stringify([s.rev, s.pack_crc, s.hp, s.seq]);
    const which = got === JSON.stringify(oldState) ? 'old' : got === JSON.stringify(newState) ? 'new' : null;
    assert.ok(which, `cut after ${n} writes left ${got}`);
    seen.add(which);
  }
  assert.ok(seen.has('old') && seen.has('new'), 'both outcomes are reached');
}
const crcHex = (b) => crc32(b).toString(16).padStart(8, '0');
const MID_STATE = [7, crcHex(mara), 27, 23];
const loadMid = `@ load ${maraHex} ${midHex}`;
const session = [loadMid, '@ window 60', '@ connect 244', HELLO];
run('store', Object.entries({
  'cut during activate'() { cutRuns([...session, ...whole(1)], [f('COMMIT', 1)], MID_STATE, [8, crcHex(rev8), 35, 24]); },
  'cut during a play save'() { cutRuns([loadMid], ['@ press L 100', '@ wait 2000'], MID_STATE, [7, crcHex(mara), 27, 24]); },
  'cut during rollback'() {
    const prefix = [...session, ...whole(1, {}, bram), f('COMMIT', 1), '@ prompt accept', f('ROLLBACK', 0)];
    cutRuns(prefix, ['@ prompt accept'], [1, crcHex(bram), 24, 24], [7, crcHex(mara), 27, 25]);
  },
  'a failed save reverts and says so'() {
    const b = new Box([loadMid, '@ kv fail 1', '@ press L 100', '@ wait 1500']);
    const s = b.state();
    assert.deepEqual([s.hp, s.temp, s.seq, s.undo_depth, s.toast], [27, 5, 23, 0, 'NOT SAVED']);
  },
  'seq keeps rising across a reboot'() {
    const b = new Box([loadMid, '@ press L 100', '@ wait 2000', '@ reboot', '@ press L 100', '@ wait 2000']);
    assert.equal(b.state().seq, 25);
  },
}).map(([name, fn]) => [name, fn]));

// ---- C unit groups ----
if (!only || ['filter', 'view', 'boot', 'link', 'fuzz', 'unit'].includes(only)) {
  const r = spawnSync(UNIT, [VEC], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = (r.stdout || '').split(/\r?\n/);
  const notes = lines.filter((l) => l && !l.startsWith('group '));
  for (const n of notes) console.log('     ' + n);
  const groups = lines.filter((l) => l.startsWith('group '));
  for (const g of groups) {
    const [, name, pass, total] = g.split(' ');
    record(name, +pass, +total);
  }
  if (r.status !== 0 || groups.length !== 5) record('unit-exit', 0, 1, [`status ${r.status} ${r.signal || ''} ${(r.stderr || '').slice(0, 1500)}`]);
}

// ---- fonts ----
run('fonts', [22, 28].map((size) => [`bold ${size} against lv_font_conv`, () => {
  const r = spawnSync(PY, ['-I', join(FW, 'tools', 'fonts', 'ttf2lv.py'), '--compare',
    join(FW, 'os', 'trevos', 'ui', 'fonts', `plex_sans_b_${size}.c`), 'IBMPlexSans-Bold.ttf', String(size)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
}]));

// ---- screenshots ----
function png(ppm, path) {
  const head = /^P6\n(\d+) (\d+)\n255\n/.exec(ppm.subarray(0, 30).toString('latin1'));
  const [w, h] = [+head[1], +head[2]];
  const px = ppm.subarray(head[0].length);
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, body) => {
    const b = Buffer.alloc(body.length + 12);
    b.writeUInt32BE(body.length, 0);
    b.write(type, 4, 'latin1');
    body.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + body.length)), 8 + body.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
if (args.includes('--shots')) {
  const dir = join(OUT, 'shots');
  mkdirSync(dir, { recursive: true });
  const fresh = `@ load ${maraHex} ${hexfile('play/fresh-first.hex')}`;
  const down = encodePlay({ ...json('play/mid.json'), hp: 0, death: [1, 2], temp: 0 }).toString('hex');
  const shots = {
    main: [loadMid, '@ wait 100'],
    'main-full': [fresh, '@ wait 100'],
    'pending-damage': [loadMid, '@ press L 100', '@ press L 100', '@ wait 300'],
    'after-damage': [loadMid, '@ press L 100', '@ wait 1600'],
    'zero-hp': [`@ load ${maraHex} ${down}`, '@ wait 100'],
    pools: [loadMid, '@ press LR 100', '@ wait 200'],
    rest: [loadMid, '@ press LR 1300', '@ wait 500'],
    ring: [loadMid, '@ edge 20 L 1', '@ edge 20 R 1', '@ until 900'],
    link: [loadMid, '@ press LR 1300', '@ wait 500', '@ press LR 1300', '@ wait 2000'],
    receiving: [...session, begin(1), data(1, 0, 240)],
    prompt: [...session, ...whole(1, {}, bram), f('COMMIT', 1)],
    empty: ['@ start empty', '@ wait 2000'],
  };
  run('shots', Object.entries(shots).map(([name, lines]) => [name, () => {
    const ppm = join(dir, name + '.ppm');
    sim([...lines, '@ shot ' + ppm]);
    png(readFileSync(ppm), join(dir, name + '.png'));
    rmSync(ppm);
  }]));
}

const bad = results.filter((r) => r.pass !== r.total || r.total === 0);
const total = results.reduce((a, r) => a + r.total, 0);
const passed = results.reduce((a, r) => a + r.pass, 0);
console.log(`\nhost tests: ${passed} passed, ${total - passed} failed, ${results.length} groups`);
process.exit(bad.length ? 1 : 0);
