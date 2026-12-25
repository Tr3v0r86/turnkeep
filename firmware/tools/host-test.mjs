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
  cc([...STRICT, ...INC, '-o', VECEXE, ...CORE, HOST('vec.c'), HOST('ccm_host.c')], 'vec');
  // the generated fonts and raster.c are host-only, so they are not held to -pedantic
  cc(['-std=c99', '-Wall', '-Werror', '-Wno-unused-function', '-fsanitize=undefined', ...INC, '-o', SIM, ...CORE, ...FONTS, HOST('sim.c'),
    HOST('kv_mem.c'), HOST('flash_mem.c'), HOST('ccm_host.c'), HOST('raster.c'), ...(process.platform === 'win32' ? [] : ['-lm'])], 'sim');
  cc([...STRICT, '-O1', ...INC, '-o', UNIT, ...CORE, HOST('unit.c'), HOST('kv_mem.c'), HOST('flash_mem.c'), HOST('ccm_host.c')], 'unit');
  console.log('built build-host/turnkeep-sim, vec, unit');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
if (args.includes('--build-only')) process.exit(0);

// ---- standalone round 3 programs ----
const coreSrc = (f) => join(FW, 'core', 'src', f);
const standalone = [
  ['r3-ledger', [...CORE, HOST('r3_ledger_test.c'), HOST('kv_mem.c'), HOST('flash_mem.c')], [VEC]],
  ['r3-dice', [HOST('r3_dice.c'), coreSrc('dice.c')], []],
  ['r3-log', [HOST('r3_log.c'), coreSrc('log.c'), coreSrc('wire.c')], []],
  ['r3-party', [...CORE, HOST('r3_party.c'), HOST('ccm_host.c'), HOST('kv_mem.c')], []],
  ['r3-art', [...CORE, HOST('r3_art.c'), HOST('kv_mem.c'), HOST('flash_mem.c')], [VEC]],
];
for (const [name, srcs, argv] of standalone) {
  run(name, [[name, () => {
    const exe = join(OUT, name + EXE);
    cc([...STRICT, '-O1', ...INC, '-o', exe, ...srcs], name);
    const r = spawnSync(exe, argv, { encoding: 'utf8', maxBuffer: 1 << 26 });
    assert.equal(r.status, 0, (r.stdout + r.stderr).split('\n').filter((l) => /FAIL|error|failed/i.test(l)).join('\n'));
  }]]);
}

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
    res_spent: nonZero(s.res_spent), hd_spent: nonZero(s.hd_spent), death: s.death,
    ...(s.conc ? { conc: s.conc } : {}), ...(s.ini === undefined || s.ini === null ? {} : { ini: s.ini }) });
  const c = sc.config;
  const input = [`@ config undo_ms=${c.undo_ms} wake=${+c.wake_consumes} dim=${+c.start_dim} wake_lock=${c.wake_lock_ms || 0} mark_lock=${c.mark_lock_ms || 0}`,
    `@ load ${hexfile(`packs/${sc.pack}.hex`)} ${encodePlay(play).toString('hex')}`];
  if (s.view === 'ask') input.push('@ ask');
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
    // round 3 fields, checked where a file has them
    for (const [key, none] of [['conc', 0], ['ini', null], ['off_warn', false]]) {
      if (step.after[key] === undefined) continue;
      assert.deepEqual(got[key] ?? none, step.after[key], `t=${step.t} ${key}`);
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
  'dim after 20 s'() {
    const b = new Box([`@ load ${maraHex} ${midHex}`, '@ wait 19980']);
    assert.equal(b.state().dim, false);
    b.do('@ wait 40');
    assert.equal(b.state().dim, true);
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

// ---- round 3 behaviour ----
const vectors = json('party.json');
const beacon = (id) => vectors.beacons.find((b) => b.id === id);
const KEY_OF = Object.fromEntries(vectors.codes.map((c) => [c.code, c.key]));
const MARA_KEY = KEY_OF.MARA42;
const PARTY = (op, key = '00'.repeat(16)) => `> 0b01${String(op).padStart(2, '0')}${key}`;
const SETUP = (op, role) => `> 0c01${String(op).padStart(2, '0')}${String(role).padStart(2, '0')}`;

WANT.PARTY = 16;
WANT.PARTY_RX = 32;

const loaded = (config = '') => [...(config ? [`@ config ${config}`] : []), `@ load ${maraHex} ${midHex}`];
// a box that was given settings over the cable, unplugged again
function joined(extra = [PARTY(1, MARA_KEY)], config = '') {
  return new Box([...loaded(config), '@ carrier usb', '@ window 60', HELLO, ...extra, '@ disconnect', '@ window 0']);
}
const PARTY_SCREEN = ['@ press LR 2500', '@ wait 100'];
const TOOLS = ['@ press LR 100', '@ press R 600'];
const both = (t, down) => [`@ edge ${t} L ${down}`, `@ edge ${t} R ${down}`];
const view = (box) => box.state().view;
function screenOf(box) { return JSON.parse(box.do('@ screen').find((l) => l.startsWith('= ')).slice(2)); }
const texts = (box) => screenOf(box).cmds.filter((c) => c.op === 'text').map((c) => c.text);
const flashing = (box) => screenOf(box).cmds.some((c) => c.op === 'rect' && c.rgb === 'ff5a4f' && c.w === 170);

// runs `steps` waits of 20 ms and returns the beacons sent, with their time
function listen(box, ms) {
  box.lines.push('@ party tx on');
  const from = box.lines.length;
  for (let t = 0; t < ms; t += 20) box.lines.push('@ wait 20');
  const out = sim(box.lines).slice(from);
  const got = [];
  out.forEach((l, i) => l.filter((x) => x.startsWith('~ ')).forEach((x) => got.push({ t: (i + 1) * 20, hex: x.slice(2) })));
  return got;
}
function head(hex) {
  const b = Buffer.from(hex, 'hex');
  return { id: b.toString('hex', 3, 6), epoch: b.readUInt16LE(6), boot: b.readUInt32LE(8), count: b.readUInt32LE(12) };
}
function opened(hex, key = MARA_KEY, own = 'ffffff') {
  const got = vec([`party ${key} ${own} ${hex}`])[0];
  assert.deepEqual(got.accept, [true], 'beacon opens with the party key');
  return got.members[0];
}

run('party', Object.entries({
  'vectors: every beacon is encoded as listed'() {
    for (const b of vectors.beacons) {
      const got = vec([`beacon ${KEY_OF[b.code]} ${b.box} ${b.epoch} ${b.boot} ${b.count} ${b.body}`])[0];
      assert.equal(got.frame, b.frame, b.id);
    }
  },
  'vectors: every beacon is read, every refused one is refused'() {
    for (const b of vectors.beacons) {
      const m = opened(b.frame, KEY_OF[b.code]);
      assert.deepEqual([m.name, m.hp, m.hp_max, m.temp], [b.fields.name, b.fields.hp, b.fields.hp_max, b.fields.temp], b.id);
      assert.equal(m.ini, b.fields.ini ?? -999, b.id);
    }
    for (const x of vectors.refused) {
      const frames = [...x.after.map((id) => beacon(id).frame), x.frame];
      assert.equal(vec([`party ${MARA_KEY} ${x.own} ${frames.join(' ')}`])[0].accept.at(-1), false, x.id);
    }
    const p1 = Buffer.from(beacon('P1').frame, 'hex');
    const lines = [];
    for (let bit = 0; bit < p1.length * 8; bit++) {
      const m = Buffer.from(p1);
      m[bit >> 3] ^= 1 << (bit & 7);
      lines.push(`party ${MARA_KEY} c30000 ${m.toString('hex')}`);
    }
    vec(lines).forEach((r, bit) => assert.deepEqual(r.accept, [false], 'bit ' + bit));
  },
  'no code: nothing is sent and nothing is written'() {
    const box = new Box(loaded());
    assert.equal(listen(box, 6000).length, 0);
    assert.equal(box.state().want & (WANT.PARTY | WANT.PARTY_RX), 0);
    assert.equal(box.state().party, undefined);
  },
  'beacons come at the interval with its jitter'() {
    const got = listen(joined(), 12000);
    assert.ok(got.length >= 5, 'sent ' + got.length);
    assert.equal(got[0].t, 20);
    let last = null;
    for (const [i, b] of got.entries()) {
      const h = head(b.hex);
      assert.equal(h.id, 'c30000');
      assert.equal(h.count, i + 1);
      if (i > 2 && last) {
        const gap = 2000 + ((last.count * 37) & 255);
        assert.equal(b.t - last.t, Math.ceil(gap / 20) * 20, 'gap after count ' + last.count);
      }
      last = { ...h, t: b.t };
    }
    const m = opened(got[0].hex);
    assert.deepEqual([m.name, m.hp, m.hp_max, m.temp], ['Mara Vale', 27, 40, 5]);
  },
  'a change goes out at once, after 150 and after 400 ms'() {
    const box = joined();
    listen(box, 5000);
    box.lines.push('@ press L 100');
    const got = listen(box, 2200).filter((b) => opened(b.hex).temp === 4);
    assert.ok(got.length >= 3, 'repeats');
    assert.deepEqual([got[1].t - got[0].t, got[2].t - got[0].t], [160, 400]);
  },
  'one leaving beacon as the window opens, then silence'() {
    const box = joined();
    listen(box, 3000);
    box.lines.push('@ press LR 1300', '@ wait 500');
    listen(box, 100);
    box.lines.push('@ edge 0 L 1', '@ edge 0 R 1');
    const got = listen(box, 6000);
    assert.equal(view(box), 'link');
    const leaving = got.filter((b) => opened(b.hex).flags & 8);
    assert.equal(leaving.length, 1);
    assert.equal(got.at(-1).hex, leaving[0].hex, 'nothing after it');
  },
  'leaving beacon before sleep, and the sleep bit after it'() {
    const box = joined();
    box.lines.push('@ wait 299000');
    assert.equal(box.state().want & WANT.SLEEP, 0);
    const got = listen(box, 5000);
    assert.equal(got.filter((b) => opened(b.hex).flags & 8).length, 1);
    assert.ok(opened(got.at(-1).hex).flags & 8, 'silent afterwards');
    assert.equal(box.state().want & (WANT.SLEEP | WANT.PARTY), WANT.SLEEP);
  },
  'off sends one leaving beacon, and none when the window already sent it'() {
    const box = joined();
    listen(box, 100);
    box.lines.push('@ edge 0 L 1', '@ edge 0 R 1');
    const got = listen(box, 3200);
    assert.equal(view(box), 'off');
    assert.equal(got.filter((b) => opened(b.hex).flags & 8).length, 1);
    assert.equal(box.state().want & WANT.SLEEP, 0, 'not before the release');
    box.lines.push('@ edge 0 L 0', '@ edge 0 R 0', '@ wait 200');
    assert.equal(box.state().want & (WANT.SLEEP | WANT.PARTY), WANT.SLEEP);
    // window open, sheet, then a hold that turns the box off
    const linked = joined();
    listen(linked, 100);
    linked.lines.push('@ window 60');
    const before = listen(linked, 100);
    linked.lines.push('@ edge 0 L 1', '@ edge 0 R 1');
    const after = listen(linked, 3300);
    assert.equal(view(linked), 'off');
    assert.equal([...before, ...after].filter((b) => opened(b.hex).flags & 8).length, 1);
  },
  'the party screen listens; members age, leave and come back'() {
    const box = joined();
    box.do(`@ party rx ${beacon('P1').frame}`);
    assert.equal(box.state().party.members, 0, 'not listening on the main screen');
    box.do(...PARTY_SCREEN);
    assert.equal(view(box), 'party');
    assert.ok(box.state().want & WANT.PARTY_RX);
    assert.ok(texts(box).includes('listening'));
    box.do('@ wait 10000');
    assert.ok(texts(box).includes('nobody near'));
    box.do(`@ party rx ${beacon('P1').frame}`);
    assert.deepEqual([box.state().party.members, box.state().party.near], [1, 1]);
    assert.ok(texts(box).includes('Mara Vale') && texts(box).includes('27/40') && texts(box).includes('1 near'));
    box.do('@ wait 9000', `@ party rx ${beacon('P1').frame}`, '@ wait 1100');
    assert.equal(box.state().party.near, 0, 'a replay does not refresh');
    box.do(`@ party rx ${beacon('P3').frame}`);
    assert.ok(texts(box).includes('away'));
    assert.equal(box.state().party.near, 0);
  },
  'help flash: ten seconds from the fall, none for a member first heard down'() {
    const box = joined();
    box.do(...PARTY_SCREEN, `@ party rx ${beacon('P1').frame}`);
    assert.ok(!flashing(box));
    box.do(`@ party rx ${beacon('P6').frame}`, '@ wait 100');
    assert.ok(flashing(box), 'red half');
    box.do('@ wait 500');
    assert.ok(!flashing(box), 'black half');
    box.do('@ wait 500');
    assert.ok(flashing(box));
    box.do('@ wait 9000');
    assert.ok(!flashing(box), 'over');
    const late = joined();
    late.do(...PARTY_SCREEN, `@ party rx ${beacon('P6').frame}`, '@ wait 100');
    assert.ok(!flashing(late));
    assert.ok(texts(late).includes('DOWN') && texts(late).includes('17'));
  },
  'received beacons do not keep the box awake'() {
    const box = joined();
    box.do(...PARTY_SCREEN, '@ wait 290000', `@ party rx ${beacon('P1').frame}`, '@ wait 11000');
    assert.ok(box.state().want & WANT.SLEEP);
  },
  'a power cut at any write never repeats a nonce'() {
    const seen = new Set();
    const box = joined();
    for (const fault of [null, 'cut 0', 'cut 1', 'fail 1', null, 'cut 0', null]) {
      if (fault) box.lines.push(`@ reboot ${fault}`);
      else box.lines.push('@ reboot');
      box.lines.push('@ kv ok');
      for (const b of listen(box, 5000)) {
        const h = head(b.hex);
        const nonce = `${h.id} ${h.epoch} ${h.boot} ${h.count}`;
        const at = box.lines.filter((l) => l.startsWith('@ reboot')).length;
        assert.ok(!seen.has(nonce), 'nonce repeated at reboot ' + at);
        seen.add(nonce);
      }
      box.lines = box.lines.filter((l) => l !== '@ party tx on');
    }
    assert.ok(seen.size > 6);
  },
  'a cut between the code and its first counter costs a new epoch'() {
    const box = joined([HELLO]);
    const epoch = box.state().epoch;
    box.lines.push('@ carrier usb', '@ window 60', HELLO, '@ kv cut 1', PARTY(1, MARA_KEY), '@ disconnect', '@ window 0');
    assert.equal(listen(box, 6000).length, 0, 'no counter, no beacon');
    box.lines = box.lines.filter((l) => l !== '@ party tx on');
    box.lines.push('@ kv ok', '@ reboot');
    const got = listen(box, 6000);
    assert.ok(got.length > 0);
    assert.notEqual(head(got[0].hex).epoch, epoch);
  },
  'a lost counter with a failed epoch write sends nothing'() {
    const box = joined([HELLO]);
    box.lines.push('@ carrier usb', '@ window 60', HELLO, '@ kv cut 1', PARTY(1, MARA_KEY), '@ disconnect', '@ window 0',
      '@ kv ok', '@ reboot fail 1');
    assert.equal(listen(box, 6000).length, 0);
    box.do(...PARTY_SCREEN);
    assert.ok(texts(box).includes('party is off') && texts(box).includes('not saved'));
  },
  'a failed counter write sends nothing and says so'() {
    const box = joined();
    box.lines.push('@ reboot fail 1');
    assert.equal(listen(box, 6000).length, 0);
    box.do(...PARTY_SCREEN);
    assert.ok(texts(box).includes('party is off') && texts(box).includes('not saved'));
    assert.equal(box.state().want & (WANT.PARTY | WANT.PARTY_RX), 0);
  },
}));

// a DM box whose plus is held at each of `presses`; its beacons with their times
function dmAsks(ms = 21000, holdMs = 1200, presses = [0]) {
  const dm = joined([PARTY(1, MARA_KEY), SETUP(1, 1)]);
  dm.lines.unshift('@ party id c37a8b');
  dm.lines.push('@ wait 100', '@ party tx on');
  for (const at of presses) dm.lines.push(`@ edge ${120 + at} R 1`, `@ edge ${120 + at + holdMs} R 0`);
  const from = dm.lines.length;
  for (let t = 0; t < ms; t += 20) dm.lines.push('@ wait 20');
  const beacons = sim(dm.lines).slice(from).flatMap((l, i) =>
    l.filter((x) => x.startsWith('~ ')).map((x) => ({ t: (i + 1) * 20, hex: x.slice(2) })));
  return { box: dm, beacons };
}
// the player's lines that receive `beacons` at their own times
function feed(beacons, after = 0) {
  const lines = [];
  let t = after;
  for (const b of beacons) {
    if (b.t > t) { lines.push(`@ wait ${b.t - t}`); t = b.t; }
    lines.push(`@ party rx ${b.hex}`);
  }
  return lines;
}

run('dm', Object.entries({
  'SETUP makes a DM box, it stays one, and back to a player keeps the character'() {
    const box = joined([SETUP(1, 1)]);
    assert.equal(view(box), 'dm');
    assert.equal(box.state().role, 1);
    assert.ok(texts(box).includes('DM') && texts(box).includes('no party code'));
    const before = box.state().play_hex;
    box.do('@ reboot');
    assert.equal(view(box), 'dm');
    box.do('@ window 60', HELLO, SETUP(1, 0), '@ disconnect', '@ window 0', '@ wait 100');
    assert.equal(view(box), 'hp');
    assert.equal(box.state().play_hex, before);
  },
  'an empty DM box does not open the window at boot'() {
    const box = new Box(['@ start empty', '@ carrier usb', HELLO, SETUP(1, 1), '@ disconnect', '@ window 0', '@ reboot']);
    assert.equal(box.state().window_ms, 0);
    assert.equal(view(box), 'dm');
  },
  'board gestures: scroll, dice and back, sheet, link, off'() {
    const box = joined([PARTY(1, MARA_KEY), SETUP(1, 1)]);
    assert.ok(box.state().want & WANT.PARTY_RX);
    box.do('@ press LR 100');
    assert.equal(view(box), 'dice');
    box.do('@ press LR 100');
    assert.equal(view(box), 'dm');
    box.do('@ press LR 1300');
    assert.equal(view(box), 'rest');
    assert.ok(texts(box).includes('hold both: link'));
    box.do('@ press LR 100');
    assert.equal(view(box), 'dm');
    box.do('@ press LR 2500');
    assert.equal(view(box), 'dm', 'a continued hold returns to the board');
    box.do('@ press LR 1300', '@ wait 500', '@ press LR 3300');
    assert.equal(view(box), 'link', 'an armed second hold opens the window and never turns off');
    box.do('@ press LR 100', '@ press LR 3300');
    assert.equal(view(box), 'off');
  },
  'a DM box sleeps after 30 minutes on battery, never on USB'() {
    const box = joined([SETUP(1, 1)]);
    box.do('@ wait 299000');
    assert.equal(box.state().want & WANT.DIM, 0);
    box.do('@ wait 2000');
    assert.ok(box.state().want & WANT.DIM);
    box.do(`@ wait ${24 * 60 * 1000}`);
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do(`@ wait ${2 * 60 * 1000}`);
    assert.ok(box.state().want & WANT.SLEEP);
    const usb = joined([SETUP(1, 1)]);
    usb.do('@ power 80 1', `@ wait ${40 * 60 * 1000}`);
    assert.equal(usb.state().want & (WANT.SLEEP | WANT.DIM), 0);
  },
  'a DM box counts its 30 minutes from the end of external power'() {
    const box = joined([SETUP(1, 1)]);
    box.do('@ power 100 1', `@ wait ${40 * 60 * 1000}`, '@ power 90 0', '@ wait 20');
    assert.equal(box.state().want & (WANT.SLEEP | WANT.DIM), 0);
    box.do(`@ wait ${29 * 60 * 1000}`);
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do(`@ wait ${2 * 60 * 1000}`);
    assert.ok(box.state().want & WANT.SLEEP);
  },
  'a short hold on the board asks nothing'() {
    const { beacons } = dmAsks(3000, 980);
    assert.equal(beacons.length, 0);
  },
  'the DM asks: 20 s of rest beacons, three closing ones, silence'() {
    const { beacons } = dmAsks(23000);
    const flags = beacons.map((b) => opened(b.hex).flags);
    assert.ok(flags.length > 10 && flags.every((f) => (f & 64) && !(f & 8)));
    const closing = flags.filter((f) => !(f & 32));
    assert.equal(closing.length, 3);
    assert.deepEqual(flags.slice(-3), closing);
    assert.ok(Math.abs(beacons.at(-1).t - beacons.at(-3).t - 400) <= 40);
  },
  'the player takes the rest the DM asks for, and can be asked again'() {
    const { beacons } = dmAsks(21000);
    const player = joined();
    player.do(...PARTY_SCREEN, ...feed(beacons.slice(0, 1)), '@ wait 40');
    assert.equal(view(player), 'ask');
    assert.ok(texts(player).includes('LONG REST?') && texts(player).includes('the DM asks'));
    player.do('@ wait 600', '@ press R 1100');
    const s = player.state();
    assert.deepEqual([s.view, s.hp, s.undo_depth, s.toast], ['hp', 40, 1, 'LONG REST']);
  },
  'unanswered, the question comes back with the next request'() {
    // 30 s after the first one began; 35 s when all its closing beacons were lost
    for (const [second, lost] of [[30000, false], [35000, true]]) {
      const { beacons } = dmAsks(second + 2000, 1200, [0, second]);
      const heard = lost ? beacons.filter((b) => b.t > second || (opened(b.hex).flags & 32)) : beacons;
      const player = joined();
      const before = heard.filter((b) => b.t < second);
      const next = heard.find((b) => b.t > second);
      player.do(...PARTY_SCREEN, ...feed(before), `@ wait ${next.t - before.at(-1).t}`);
      assert.equal(view(player), 'party', 'unanswered: back to the party screen');
      player.do(`@ party rx ${next.hex}`, '@ wait 40');
      assert.equal(view(player), 'ask', 'asked again at ' + second);
    }
  },
  'question: P8 asks, P7 does not, P9 ends it, taps never accept'() {
    const box = joined();
    box.do(...PARTY_SCREEN, `@ party rx ${beacon('P7').frame}`, '@ wait 100');
    assert.equal(view(box), 'party', 'no DM flag');
    box.do(`@ party rx ${beacon('P8').frame}`, '@ wait 100');
    assert.equal(view(box), 'ask');
    for (let i = 0; i < 25; i++) box.lines.push('@ wait 500', '@ press R 100');
    assert.equal(view(box), 'ask');
    assert.equal(box.state().hp, 27);
    box.do('@ wait 2000');
    assert.equal(view(box), 'party', 'no answer in 20 s is no');
    box.do(`@ party rx ${beacon('P9').frame}`, '@ wait 100');
    assert.equal(view(box), 'party');
    const main = joined();
    main.do(`@ party rx ${beacon('P8').frame}`, '@ wait 100');
    assert.equal(view(main), 'hp', 'nothing outside the party screen');
  },
  'both held on the question says no on letting go and never turns off'() {
    const box = joined();
    box.do(...PARTY_SCREEN, `@ party rx ${beacon('P8').frame}`, '@ wait 600', '@ press LR 3400');
    assert.equal(view(box), 'party');
    assert.equal(box.state().hp, 27);
  },
}));

function testPicture() { // VECTORS: the 128 x 128 test image
  const art = Buffer.alloc(32784);
  Buffer.from('010180804d41524156414c4500000000', 'hex').copy(art);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) art.writeUInt16LE(((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2), 16 + 2 * (y * 128 + x));
  return art;
}
function chunks(txn, bytes, from = 0, to = bytes.length) {
  const out = [];
  for (let at = from; at < to; at += 240) out.push(data(txn, at, Math.min(240, to - at), bytes));
  return out;
}
const portrait = (bytes, txn = 1) => [begin(txn, bytes, { object: 4 }), ...chunks(txn, bytes), f('COMMIT', txn)];
const WORN = () => loaded('wake_lock=500 dim=1');
run('round3', Object.entries({
  'no sleep at 4:59, sleep at 5:00, with and without a code, none while linked'() {
    const box = new Box(loaded());
    box.do('@ wait 299960');
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do('@ wait 60');
    assert.equal(box.state().want & WANT.SLEEP, WANT.SLEEP);
    const party = joined();
    party.do('@ wait 299900');
    assert.equal(party.state().want & WANT.SLEEP, 0);
    party.do('@ wait 200');
    assert.equal(party.state().want & WANT.SLEEP, WANT.SLEEP);
    const linked = new Box(['@ start empty', '@ carrier usb', HELLO]);
    for (let i = 0; i < 4; i++) linked.lines.push('@ wait 100000', f('STAT', 0));
    assert.equal(linked.state().want & WANT.SLEEP, 0);
  },
  'off from every screen'() {
    const screens = {
      hp: [], pools: ['@ press LR 100'], tools: TOOLS, dice: [...TOOLS, '@ press R 100'], party: PARTY_SCREEN,
      rest: ['@ press LR 1300'], pending: ['@ press L 100'],
    };
    for (const [name, lines] of Object.entries(screens)) {
      const box = new Box([...loaded(), ...lines, '@ press LR 3200']);
      assert.equal(view(box), 'off', name);
      assert.ok(box.state().want & WANT.SLEEP, name);
    }
    const held = new Box([...loaded(), '@ press L 100', '@ press LR 3200', '@ reboot']);
    assert.equal(held.state().temp, 4, 'the pending number was stored');
  },
  'the box stays on until both buttons are up'() {
    const box = new Box([...loaded(), '@ edge 20 L 1', '@ edge 20 R 1', '@ until 5000']);
    assert.equal(view(box), 'off');
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do('@ edge 5000 L 0', '@ until 5400');
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do('@ edge 5400 R 0', '@ until 5480');
    assert.equal(box.state().want & WANT.SLEEP, 0);
    box.do('@ until 5600');
    assert.ok(box.state().want & WANT.SLEEP);
  },
  'no off after the window opened, after a cancel, or during a prompt'() {
    const link = new Box([...loaded(), '@ press LR 1300', '@ wait 500', '@ press LR 3400']);
    assert.equal(view(link), 'link');
    const cancel = open(244);
    cancel.do(begin(1), '@ press LR 3400');
    assert.notEqual(view(cancel), 'off');
    const prompt = open(244);
    prompt.do(...whole(1, {}, bram), f('COMMIT', 1), '@ press LR 3400');
    assert.notEqual(view(prompt), 'off');
    const arrives = open(244);
    arrives.do('@ edge 20 L 1', '@ edge 20 R 1', '@ wait 2000', begin(1), '@ wait 2000');
    assert.notEqual(view(arrives), 'off');
  },
  'a hold that cannot open anything counts down on screen from 1200'() {
    // the sheet is not armed yet: the buttons went down again at once
    const box = new Box([...loaded(), '@ press LR 1300', ...both(1500, 1), '@ until 2680']);
    assert.equal(box.state().off_warn, undefined);
    box.do('@ until 2700');
    assert.equal(box.state().off_warn, true);
    assert.ok(texts(box).includes('keep holding: off') && texts(box).includes('let go: stay on'));
    box.do('@ until 4500');
    assert.equal(view(box), 'off');
    assert.ok(texts(box).includes('OFF') && texts(box).includes('let go'));
    const sheet = new Box([...loaded(), ...both(20, 1), '@ until 2000']);
    assert.equal(sheet.state().off_warn, undefined);
    assert.ok(texts(sheet).includes('or hold: party'));
    sheet.do('@ until 2500');
    assert.ok(texts(sheet).includes('let go now') && texts(sheet).includes('or hold: off'));
    const empty = new Box(['@ start empty', '@ press LR 3200']);
    assert.equal(view(empty), 'off');
  },
  'wake lock: a press begun 480 ms after waking is ignored whole, 520 counts'() {
    const wake = ['@ edge 20 L 1', '@ edge 100 L 0'];
    for (const [at, held, temp] of [[500, 100, 5], [540, 100, 4], [500, 3000, 5]]) {
      const box = new Box([...WORN(), ...wake, `@ edge ${at} L 1`, `@ edge ${at + held} L 0`, '@ until 6000']);
      assert.equal(box.state().temp, temp, `press at ${at} held ${held}`);
    }
    const boot = new Box([...loaded('wake_lock=500'), '@ edge 480 L 1', '@ edge 580 L 0', '@ until 4000']);
    assert.equal(boot.state().temp, 5);
    const after = new Box([...loaded('wake_lock=500'), '@ edge 520 L 1', '@ edge 620 L 0', '@ until 4000']);
    assert.equal(after.state().temp, 4);
  },
  'death screen: only at 0 HP with nothing but a save pending'() {
    const box = new Box(loaded());
    box.do('@ edge 20 L 1', '@ edge 20 L 1', '@ wait 100');
    const hurt = new Box([...loaded(), ...Array(32).fill('@ press L 100'), '@ wait 100']);
    assert.ok(texts(hurt).includes('DAMAGE'), 'reaching 0 while counting keeps the main screen');
    hurt.do('@ wait 1600');
    assert.ok(texts(hurt).includes('roll a d20') && texts(hurt).includes('- fail  + pass'));
    hurt.do('@ wait 1600', '@ press R 100', '@ press LR 100', '@ wait 100');
    assert.ok(texts(hurt).includes('HEAL') && !texts(hurt).includes('roll a d20'));
    const hint = (death, line) => {
      const play = encodePlay({ ...json('play/mid.json'), hp: 0, death }).toString('hex');
      assert.ok(texts(new Box([`@ load ${maraHex} ${play}`, '@ wait 100'])).includes(line), line);
    };
    hint([3, 0], '- fail  + heals 1');
    hint([0, 3], '+ heals 1');
  },
  'concentration: the save DC and when there is none'() {
    const on = (hp) => encodePlay({ ...json('play/mid.json'), hp, temp: 0, conc: 255 }).toString('hex');
    const taps = (n) => Array(n).fill('@ press L 100');
    for (const [n, dc] of [[1, 10], [19, 10], [21, 10], [22, 11]]) {
      const box = new Box([`@ load ${maraHex} ${on(40)}`, ...taps(n), '@ wait 1600']);
      assert.equal(box.state().dc, dc, 'damage ' + n);
      assert.ok(texts(box).includes('CON DC ' + dc) && texts(box).includes('C'));
      box.do('@ wait 5000');
      assert.equal(box.state().dc, undefined);
    }
    const downed = new Box([`@ load ${maraHex} ${on(3)}`, ...taps(3), '@ wait 1600']);
    assert.deepEqual([downed.state().dc, downed.state().conc], [undefined, undefined]);
    downed.do('@ press LR 100');
    assert.equal(downed.state().conc, 255, 'undo brings it back');
  },
  'dice never change the play state, and follow the random source'() {
    const box = new Box([...loaded(), ...TOOLS, '@ press R 100']);
    const before = box.state();
    assert.equal(before.view, 'dice');
    box.do('@ rnd fff0,0013', '@ press R 100');
    assert.deepEqual([box.state().die, box.state().roll], [20, [20]], 'fff0 is drawn again');
    box.do('@ rnd 0000,0004', '@ press R 600');
    assert.deepEqual(box.state().roll, [1, 5]);
    for (let i = 0; i < 30; i++) box.lines.push('@ press R 100', '@ press L 100');
    const after = box.state();
    assert.deepEqual([after.play_hex, after.seq], [before.play_hex, before.seq]);
    box.do('@ wait 30100');
    assert.equal(view(box), 'hp');
  },
  'undo bar: full, half, gone'() {
    const bar = (box) => screenOf(box).cmds.find((c) => c.op === 'rect' && c.y === 267)?.w;
    const box = new Box([...loaded(), '@ press L 100', '@ until 1420']);
    assert.equal(box.state().undo_depth, 1);
    box.do('@ press LR 1300', '@ wait 500', '@ press R 100');
    assert.equal(box.state().toast, 'LONG REST');
    box.do('@ wait 2300');
    assert.ok(Math.abs(bar(box) - 77) <= 6, 'half: ' + bar(box));
    box.do('@ wait 2600');
    assert.ok(!bar(box));
  },
  'initiative shows on the main screen and a rest clears it'() {
    const box = new Box([...loaded(), ...TOOLS, '@ press LR 100', '@ press LR 100', '@ press R 100', '@ press R 100']);
    assert.equal(box.state().ini, 11);
    box.do('@ wait 11000');
    assert.ok(!texts(box).includes('in 11'), 'left out: it does not fit beside the temp HP');
    box.do(...Array(5).fill('@ press L 100'), '@ wait 7000');
    assert.ok(texts(box).includes('in 11') && !texts(box).includes('+5 temp'));
    box.do('@ reboot');
    assert.equal(box.state().ini, 11);
    box.do('@ press LR 1300', '@ wait 500', '@ press L 100');
    assert.equal(box.state().ini, undefined);
  },
  'session log: the two example logs, read back over the link'() {
    const start = () => new Box([`@ load ${maraHex} ${hexfile('play/fresh-first.hex')}`]);
    const taps = (side, n) => Array(n).fill(`@ press ${side} 100`);
    const readLog = (box) => {
      box.do('@ window 60', '@ connect 244', HELLO);
      const head = box.one(f('GET', 1, { object: 5 }));
      assert.equal(head.type, 'BEGIN');
      return collect(box, f('BEGIN_ACK', 1, { next_offset: 0, ack_every: 8 })).toString('hex');
    };
    const twice = start();
    twice.do(...taps('L', 5), '@ wait 4000', ...taps('L', 3), '@ wait 1400', '@ press LR 100', '@ wait 200',
      '@ press LR 100', '@ wait 200', ...taps('L', 4), '@ wait 1400');
    assert.equal(readLog(twice), hexfile('log/undo-twice.hex'));
    const full = start();
    full.do(...taps('L', 7), '@ wait 1300', ...taps('L', 2), '@ wait 1400', '@ press LR 100', '@ wait 200',
      ...taps('L', 40), '@ wait 3000', '@ press R 100', '@ wait 4000', '@ press R 100', '@ press LR 100',
      ...taps('R', 3), '@ wait 1600', '@ press LR 1300', '@ wait 500', '@ press R 100', '@ wait 200');
    assert.equal(readLog(full), hexfile('log/example.hex'));
  },
  'portrait: stored, shown on the resting face, kept over a restart'() {
    const art = testPicture();
    assert.equal(crc32(art), 0xe3ce0c50);
    const box = open(244);
    box.err(begin(1, Buffer.alloc(32785), { object: 4 }), 'E_TOO_LARGE', 4);
    box.err(begin(2, Buffer.alloc(4097)), 'E_TOO_LARGE', 1);
    const reply = () => box.frames(...portrait(art, 3)).find((x) => x.type === 'COMMIT_ACK');
    const first = reply();
    assert.deepEqual([first.result, first.seq, first.rev], [0, box.state().seq, 7]);
    assert.equal(box.frames(...portrait(art, 4)).find((x) => x.type === 'COMMIT_ACK').result, 1, 'unchanged');
    box.do('@ disconnect', '@ window 0', '@ reboot', '@ wait 21000');
    const shown = screenOf(box).cmds;
    assert.ok(shown.some((c) => c.op === 'image' && c.x === 21 && c.y === 24 && c.w === 128));
    box.do('@ press L 100', '@ wait 3000');
    // half sent, dropped, then a sheet arrives instead: the stored picture comes back
    const other = Buffer.from(art);
    other.fill(0x55, 16);
    box.do('@ window 60', '@ connect 244', HELLO, begin(5, other, { object: 4 }), ...chunks(5, other, 0, 4800),
      '@ disconnect', '@ connect 244', HELLO, ...whole(6), f('COMMIT', 6), '@ disconnect', '@ window 0', '@ wait 21000');
    assert.equal(box.state().rev, 8);
    assert.ok(screenOf(box).cmds.some((c) => c.op === 'image'));
    const remove = Buffer.from('010100004d41524156414c4500000000', 'hex');
    box.do('@ press L 100', '@ wait 3000', '@ window 60', '@ connect 244', HELLO);
    const gone = box.frames(begin(7, remove, { object: 4, expect_rev: 8 }), data(7, 0, 16, remove), f('COMMIT', 7));
    assert.equal(gone.find((x) => x.type === 'COMMIT_ACK').result, 0);
    box.do('@ disconnect', '@ window 0', '@ wait 21000');
    assert.ok(!screenOf(box).cmds.some((c) => c.op === 'image'));
  },
  'portrait: DATA past the announced length is refused'() {
    const box = open(244);
    const small = Buffer.alloc(100);
    box.do(begin(1, small, { object: 4 }));
    box.err(data(1, 0, 240, Buffer.alloc(240)), 'E_LENGTH');
  },
}));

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
  if (r.status !== 0 || groups.length !== 11) record('unit-exit', 0, 1, [`status ${r.status} ${r.signal || ''} ${(r.stderr || '').slice(0, 1500)}`]);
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
  const partyShot = [loadMid, '@ carrier usb', '@ window 60', HELLO, PARTY(1, MARA_KEY), '@ disconnect', '@ window 0'];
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
    'zero-hp-stable': [`@ load ${maraHex} ${encodePlay({ ...json('play/mid.json'), hp: 0, death: [3, 1], temp: 0 }).toString('hex')}`, '@ wait 100'],
    tools: [loadMid, ...TOOLS, '@ wait 200'],
    dice: [loadMid, ...TOOLS, '@ press R 100', '@ rnd 0013,0000', '@ press R 600'],
    'concentration': [loadMid, ...TOOLS, '@ press LR 100', '@ press R 100', '@ wait 11000', '@ press L 100', '@ press L 100', '@ wait 1400'],
    face: [loadMid, '@ carrier usb', '@ window 60', HELLO, ...portrait(testPicture()), '@ disconnect', '@ window 0', '@ wait 21000'],
    countdown: [loadMid, '@ press LR 1300', ...both(1500, 1), '@ until 3300'],
    'red-bar': [loadMid, ...both(20, 1), '@ until 2700'],
    off: [loadMid, '@ press LR 3200'],
    party: [...partyShot, ...PARTY_SCREEN, ...['P1', 'P2', 'P4'].map((id) => `@ party rx ${beacon(id).frame}`), '@ wait 100'],
    board: [...partyShot, '@ window 60', HELLO, SETUP(1, 1), '@ disconnect', '@ window 0',
      ...['P6', 'P2', 'P4'].map((id) => `@ party rx ${beacon(id).frame}`), '@ wait 100'],
    ask: [...partyShot, ...PARTY_SCREEN, `@ party rx ${beacon('P8').frame}`, '@ wait 100'],
    'rest-unarmed': [loadMid, ...both(20, 1), '@ until 1500'],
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
