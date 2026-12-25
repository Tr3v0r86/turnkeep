// The same button edges through the firmware core and through the reviewed prototype's reducer.
// States are compared to each other, not only to the expected values in the vector files.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { loadPrototype } from '../contract/tools/ledger.mjs';
import { encodePack, encodePlay, canonPlay } from '../webapp/app/src/core/pack.js';
import { encodeFrame } from '../webapp/app/src/core/frames.js';
import { crc32 } from '../webapp/app/src/core/crc32.js';
import { encodePortrait, packPixels } from '../webapp/app/src/core/portrait.js';
import { drawMain, drawPools, drawLink, drawEmpty, drawReceiving, drawPrompt, drawRest, drawFace, drawDm } from '../webapp/app/src/ui/preview.js';
import { ROOT, BUILD, EXE } from './lib/world.mjs';

const VEC = join(ROOT, 'v2', 'contract', 'vectors');
const json = (p) => JSON.parse(readFileSync(join(VEC, p), 'utf8'));
const hex = (p) => readFileSync(join(VEC, p), 'utf8').trim();
const plain = (v) => JSON.parse(JSON.stringify(v));
const KEYS = ['view', 'row', 'pending', 'hp', 'temp', 'slots_spent', 'res_spent', 'hd_spent', 'death', 'undo_depth', 'dim'];
const SAMPLE = 100;
// Random sessions: the last run before round 3 (commit HEAD, 200 seeds) printed 436442 states compared.
// The floor is 90 percent of that. If new views cut sessions short, raise RANDOM; never lower the floor.
const FLOOR = 392798;
const RANDOM = 330;
// Ledger vectors of views the prototype does not have (round 3 spec 8, step 5).
const NEW_IN_ROUND3 = /^L(5\d|6[0-2])$/;

function simulate(lines) {
  const r = spawnSync(join(BUILD, 'turnkeep-sim' + EXE), [], { input: lines.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('simulator exited ' + r.status + ' ' + r.stderr.slice(0, 600));
  if (/^err /m.test(r.stdout)) throw new Error('simulator: ' + /^err .*$/m.exec(r.stdout)[0]);
  return r.stdout.split(/\r?\n/).filter((l) => l.startsWith('= ')).map((l) => JSON.parse(l.slice(2)));
}

/** The prototype counts what remains; the firmware and the files count what is spent. */
function snapshot(proto, app) {
  const s = app.s;
  const c = s.c;
  const d = proto.CHARS[c.id];
  return {
    view: s.view, row: s.view === 'pools' ? s.row : 0,
    pending: s.pend ? { target: s.pend.target, n: s.pend.n } : null,
    hp: c.hp, temp: c.temp, slots_spent: d.slots.map((m, i) => m - c.slots[i]),
    res_spent: Object.fromEntries(d.res.map((x) => [x.id, x.max - c.res[x.id]])),
    hd_spent: { [d.hdDie]: d.hdMax - c.hd }, death: [...c.death], undo_depth: c.hist.length, dim: app.dim,
  };
}

/**
 * Run one scenario through both and compare every sample time until the firmware enters a view in `stopAt`,
 * one the prototype does not have. `samples` counts only the states that were really compared.
 * @returns {{samples:number, stopped:string|null, difference:string|null}}
 */
function compare(proto, { packName, start, config, edges, until, stopAt = [] }) {
  const charId = packName === 'mara-vale' ? 'mara' : 'bram';
  const d = proto.CHARS[charId];
  const pack = json(`packs/${packName}.json`);
  const first = proto.core.fresh(charId);
  Object.assign(first, { hp: start.hp, temp: start.temp, death: [...start.death],
    slots: d.slots.map((m, i) => m - (start.slots_spent[i] || 0)),
    hd: d.hdMax - (start.hd_spent[d.hdDie] || 0), marks: 'P'.repeat(start.death[0]) + 'F'.repeat(start.death[1]) });
  for (const r of d.res) first.res[r.id] = r.max - (start.res_spent[r.id] || 0);

  const times = new Set(edges.map((e) => e[0]));
  for (let t = 0; t <= until; t += SAMPLE) times.add(t);
  const at = [...times].sort((a, b) => a - b);

  const seen = new Map();
  proto.TK.run('ledger', charId, edges.map(([t, side, down]) => [t, side, !!down]), until, {
    start: first, undoMs: config.undo_ms, wake: config.wake_consumes, dim: config.start_dim,
    onStep(runner, t) { if (times.has(t)) seen.set(t, plain(snapshot(proto, runner.app))); },
  });

  const nonZero = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n));
  const play = canonPlay({ v: [2, 0], cid: pack.cid, pack_rev: pack.rev, seq: 1, hp: start.hp, temp: start.temp,
    slots_spent: start.slots_spent, res_spent: nonZero(start.res_spent), hd_spent: nonZero(start.hd_spent), death: start.death });
  const lines = [`@ config undo_ms=${config.undo_ms} wake=${+config.wake_consumes} dim=${+config.start_dim}`,
    `@ load ${hex(`packs/${packName}.hex`)} ${Buffer.from(encodePlay(play)).toString('hex')}`];
  let e = 0;
  const sorted = [...edges].sort((a, b) => a[0] - b[0]);
  for (const t of at) {
    while (e < sorted.length && sorted[e][0] <= t) {
      lines.push(`@ edge ${sorted[e][0]} ${sorted[e][1]} ${sorted[e][2]}`);
      e++;
    }
    lines.push(`@ until ${t}`, '@ state');
  }
  const got = simulate(lines);

  let samples = 0;
  for (let i = 0; i < at.length; i++) {
    const t = at[i];
    const a = got[i];
    const b = seen.get(t);
    if (!b) continue; // not on the 20 ms grid: the prototype never steps there
    if (stopAt.includes(a.view)) return { samples, stopped: a.view, difference: null };
    for (const key of KEYS) {
      if (!isDeepStrictEqual(a[key], b[key])) {
        return { samples, stopped: null, difference: `t=${t} ${key}: firmware ${JSON.stringify(a[key])}, prototype ${JSON.stringify(b[key])}` };
      }
    }
    samples++;
  }
  return { samples, stopped: null, difference: null };
}

/** Seeded random button mashing: taps, holds, squeezes, chords and long pauses. */
function randomEdges(seed) {
  let x = seed * 2654435761 >>> 0 || 1;
  const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
  const grid = (ms) => Math.round(ms / 20) * 20;
  const edges = [];
  let t = 200;
  const press = (side, from, len) => edges.push([grid(from), side, 1], [grid(from + len), side, 0]);
  for (let i = 0; i < 60; i++) {
    const side = rnd(2) ? 'L' : 'R';
    const other = side === 'L' ? 'R' : 'L';
    const kind = rnd(10);
    let len = 60 + rnd(120);
    if (kind <= 3) press(side, t, len);
    else if (kind === 4) press(side, t, (len = 400 + rnd(3000)));
    else if (kind === 5) { // hold, then squeeze with the other button
      len = 1200 + rnd(2000);
      press(side, t, len);
      for (let s = 500; s < len - 100; s += 160 + rnd(400)) press(other, t + s, 60);
    } else if (kind === 6 || kind === 7) { // chord tap
      press(side, t, len);
      press(other, t + rnd(120), len);
    } else if (kind === 8) { // chord hold
      len = 900 + rnd(900);
      press(side, t, len);
      press(other, t + rnd(80), len);
    } else press(side, t, (len = 40));
    t = grid(t + len + [200, 200, 300, 500, 900, 1300, 2000, 3500, 6000, 11000][rnd(10)] + rnd(100));
  }
  return { edges, until: t + 4000 };
}

/** The strings the app preview draws, from a canvas that only records text. */
function previewTexts(draw, args) {
  const out = [];
  const ctx = { measureText: (t) => ({ width: t.length * 6 }), fillText: (t) => out.push(t), fillRect() {}, clearRect() {},
    strokeRect() {}, putImageData() {}, beginPath() {}, arc() {}, fill() {}, stroke() {} };
  draw(ctx, args);
  return out;
}

// drawFace puts the portrait with ImageData, which Node does not have. Only words are compared here.
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };

/** The draw list the simulator ends on after these lines. */
function firmwareScreen(lines) {
  const r = spawnSync(join(BUILD, 'turnkeep-sim' + EXE), [], { input: [...lines, '@ screen'].join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0 || /^err /m.test(r.stdout)) throw new Error('simulator: ' + (/^err .*$/m.exec(r.stdout)?.[0] || r.stderr.slice(0, 300)));
  return JSON.parse(r.stdout.split(/\r?\n/).filter((l) => l.startsWith('= ')).pop().slice(2)).cmds;
}
const words = (cmds) => cmds.filter((c) => c.op === 'text').map((c) => c.text);

/** Frames that put a portrait on the box through an open link window. */
function sendPortrait(object, rev) {
  const frame = (type, txn, fields) => '> ' + Buffer.from(encodeFrame(type, txn, fields)).toString('hex');
  const data = [];
  for (let at = 0; at < object.length; at += 236) data.push(frame('DATA', 1, { offset: at, data: object.subarray(at, at + 236) }));
  return ['@ window 60', '@ connect 244', frame('HELLO', 0, { protocol: 2, flags: 0 }),
    frame('BEGIN', 1, { object: 4, flags: 0, length: object.length, crc32: crc32(object), expect_rev: rev, base_seq: 0 }),
    ...data, frame('COMMIT', 1), '@ disconnect'];
}

/** Wording on the idle screens: the web preview against the firmware's draw list. */
function screens(report) {
  const bad = [];
  let count = 0;
  const cases = [
    ['mara-vale', { hp: 40 }],
    ['mara-vale', { hp: 27, temp: 5, slots_spent: [2], res_spent: { 1: 1, 2: 1 }, hd_spent: { 10: 1 } }],
    ['mara-vale', { hp: 9 }],
    // No temporary HP beside the initiative: whether both fit depends on font widths this canvas does not have.
    ['mara-vale', { v: [2, 1], hp: 27, ini: 17, conc: 255 }],
    ['mara-vale', { v: [2, 1], hp: 40, ini: -20, conc: 255 }],
    ['mara-vale', { hp: 0, death: [1, 2] }],
    ['mara-vale', { hp: 0, death: [3, 0] }],
    ['mara-vale', { hp: 0, death: [0, 3] }],
    ['bram-thorn', { hp: 24 }],
    ['bram-thorn', { hp: 11, slots_spent: [1, 2], res_spent: { 1: 2 } }],
  ];
  for (const [packName, fields] of cases) {
    const pack = json(`packs/${packName}.json`);
    const play = canonPlay({ v: [2, 0], cid: pack.cid, pack_rev: pack.rev, seq: 1, ...fields });
    const load = `@ load ${hex(`packs/${packName}.hex`)} ${Buffer.from(encodePlay(play)).toString('hex')}`;
    for (const [page, draw, keys] of [['main', drawMain, []], ['pools', drawPools, ['@ press LR 100']]]) {
      const r = spawnSync(join(BUILD, 'turnkeep-sim' + EXE), [], { input: [load, ...keys, '@ wait 100', '@ screen'].join('\n') + '\n', encoding: 'utf8' });
      const firmware = JSON.parse(r.stdout.split(/\r?\n/).find((l) => l.startsWith('= ')).slice(2))
        .cmds.filter((c) => c.op === 'text').map((c) => c.text);
      const app = previewTexts(draw, { pack, play });
      // The box cuts a long name by its own font widths, which a recording canvas cannot reproduce.
      const sorted = (list) => list.map((t) => (t.length > 3 && pack.ident.name.startsWith(t) ? pack.ident.name : t)).sort().join(' | ');
      count++;
      if (sorted(firmware) !== sorted(app)) {
        bad.push(`${packName} ${page} ${JSON.stringify(fields)}\n  firmware: ${sorted(firmware)}\n  preview:  ${sorted(app)}`);
      }
    }
  }
  // Rest, link, receiving, prompt and empty screens, each reached on the firmware by its own input.
  const mara = json('packs/mara-vale.json');
  const mid = json('play/mid.json');
  const load = `@ load ${hex('packs/mara-vale.hex')} ${hex('play/mid.hex')}`;
  const bram = json('packs/bram-thorn.json');
  const bramBytes = Buffer.from(hex('packs/bram-thorn.hex'), 'hex');
  const frame = (type, txn, fields) => '> ' + Buffer.from(encodeFrame(type, txn, fields)).toString('hex');
  const session = [load, '@ window 60', '@ connect 244', frame('HELLO', 0, { protocol: 2, flags: 0 }),
    frame('BEGIN', 1, { object: 1, flags: 0, length: bramBytes.length, crc32: crc32(bramBytes), expect_rev: 7, base_seq: 0 })];
  const data = frame('DATA', 1, { offset: 0, data: bramBytes.subarray(0, 240) });
  const rest = [frame('DATA', 1, { offset: 240, data: bramBytes.subarray(240) }), frame('COMMIT', 1)];
  const others = [
    ['rest (armed)', [load, '@ press LR 1300', '@ wait 500'], drawRest, { pack: mara, play: mid }],
    ['link', [load, '@ press LR 1300', '@ wait 500', '@ press LR 1300'], drawLink, { digits: '1A2B', seconds: 60 }],
    ['receiving', [...session, data], drawReceiving, { offset: 240, length: bramBytes.length }],
    ['prompt', [...session, data, ...(bramBytes.length > 240 ? rest : rest.slice(1))], drawPrompt, { pack: bram, reasons: 1 }],
    ['empty', ['@ start empty'], drawEmpty, { digits: '1A2B', seconds: 60 }],
  ];
  for (const [name, lines, draw, args] of others) {
    const r = spawnSync(join(BUILD, 'turnkeep-sim' + EXE), [], { input: [...lines, '@ screen'].join('\n') + '\n', encoding: 'utf8' });
    const firmware = JSON.parse(r.stdout.split(/\r?\n/).find((l) => l.startsWith('= ')).slice(2))
      .cmds.filter((c) => c.op === 'text').map((c) => c.text);
    const app = previewTexts(draw, args);
    const sorted = (list) => [...list].map(String).sort().join(' | ');
    count++;
    if (sorted(firmware) !== sorted(app)) bad.push(`${name}\n  firmware: ${sorted(firmware)}\n  preview:  ${sorted(app)}`);
  }
  // A multiclass character with two hit die sizes: both vector characters have only one.
  const multi = { ...bram, ident: { ...bram.ident, level: 5 }, hd: [[10, 2], [8, 3]] };
  const spent = canonPlay({ v: [2, 0], cid: multi.cid, pack_rev: multi.rev, seq: 1, hp: 11, hd_spent: { 10: 1, 8: 2 } });
  const hex2 = (u8) => Buffer.from(u8).toString('hex');
  const loadMulti = `@ load ${hex2(encodePack(multi))} ${hex2(encodePlay(spent))}`;
  // Dice may be one line or two; compare them part by part.
  const parts = (list) => list.map((t) => (t.length > 3 && multi.ident.name.startsWith(t) ? multi.ident.name : t))
    .flatMap((t) => (/^(dice )?\d+d\d+/.test(t) ? t.split(' ') : [t])).sort().join(' | ');
  const down = (row) => ['@ press LR 100', ...Array(row).fill('@ press LR 100'), '@ wait 100'];
  const multiCases = [
    ['multiclass main', [loadMulti, '@ wait 100'], drawMain, { pack: multi, play: spent }],
    ['multiclass pools, first hit die', [loadMulti, ...down(4)], drawPools, { pack: multi, play: spent, row: 4 }],
    ['multiclass pools, second hit die', [loadMulti, ...down(5)], drawPools, { pack: multi, play: spent, row: 5 }],
    ['multiclass rest', [loadMulti, '@ press LR 1300', '@ wait 500'], drawRest, { pack: multi, play: spent }],
  ];
  for (const [name, lines, draw, args] of multiCases) {
    const r = spawnSync(join(BUILD, 'turnkeep-sim' + EXE), [], { input: [...lines, '@ screen'].join('\n') + '\n', encoding: 'utf8' });
    const firmware = JSON.parse(r.stdout.split(/\r?\n/).find((l) => l.startsWith('= ')).slice(2))
      .cmds.filter((c) => c.op === 'text').map((c) => c.text);
    const app = previewTexts(draw, args).map(String);
    count++;
    if (parts(firmware) !== parts(app)) bad.push(`${name}\n  firmware: ${parts(firmware)}\n  preview:  ${parts(app)}`);
  }
  // The resting face (spec 3.O): the box dims with a portrait stored.
  const pixels = packPixels(new Uint8Array(128 * 128 * 4).fill(128));
  const image = encodePortrait(mara.cid, pixels);
  const faces = [{ hp: 40 }, { v: [2, 1], hp: 27, temp: 5, ini: 17, conc: 255 }, { hp: 9 }, { hp: 0, death: [1, 1] }];
  for (const fields of faces) {
    const play = canonPlay({ v: [2, 0], cid: mara.cid, pack_rev: mara.rev, seq: 1, ...fields });
    const cmds = firmwareScreen([`@ load ${hex('packs/mara-vale.hex')} ${Buffer.from(encodePlay(play)).toString('hex')}`,
      ...sendPortrait(image, mara.rev), '@ wait 25000']);
    const firmware = words(cmds).sort().join(' | ');
    const app = previewTexts(drawFace, { pack: mara, play, portrait: pixels }).map(String).sort().join(' | ');
    count++;
    // At 0 HP the face gives way to the death saves; above 0 the image must really be drawn.
    if (cmds.some((c) => c.op === 'image') !== !!fields.hp) bad.push(`face ${JSON.stringify(fields)}: image drawn is ${!fields.hp}`);
    if (firmware !== app) bad.push(`face ${JSON.stringify(fields)}\n  firmware: ${firmware}\n  preview:  ${app}`);
  }
  // The empty DM board, without and with a party code.
  const dmOn = [load, '@ window 60', '@ connect 244', frame('HELLO', 0, { protocol: 2, flags: 0 }),
    frame('SETUP', 0, { op: 1, role: 1 })];
  const code = frame('PARTY', 0, { op: 1, key: Buffer.from('03175cad55d9495954d13d143274eacc', 'hex') });
  for (const [hasCode, lines] of [[false, dmOn], [true, [...dmOn, code]]]) {
    const firmware = words(firmwareScreen([...lines, '@ disconnect', '@ wait 15000'])).sort();
    const app = previewTexts(drawDm, { code: hasCode }).map(String).sort();
    // The box alternates two hints and may still show a toast; compare all but the bottom line.
    const trim = (list) => list.filter((t) => !['both: dice', 'hold +: ask rest', 'DM BOX', 'PARTY SET'].includes(t)).join(' | ');
    count++;
    if (trim(firmware) !== trim(app)) bad.push(`DM board, code ${hasCode}\n  firmware: ${trim(firmware)}\n  preview:  ${trim(app)}`);
  }
  // Tools has no web preview: the box's own words against spec 7, row by row.
  const toTools = [load, '@ press LR 100', '@ press R 700'];
  const rows = [['+: open'], ['- off  + on'], ['- less  + more'], ['+: open']];
  for (let row = 0; row < rows.length; row++) {
    const got = words(firmwareScreen([...toTools, ...Array(row).fill('@ press LR 100'), '@ wait 100'])).sort().join(' | ');
    const want = ['TOOLS', '--', 'Dice', 'd20', 'Concentration', mid.conc ? 'on' : 'off', 'Initiative', '--', 'Party', '--',
      ...rows[row], 'both: next'].sort().join(' | ');
    count++;
    if (got !== want) bad.push(`tools row ${row}\n  firmware: ${got}\n  spec:     ${want}`);
  }
  report(!bad.length, `parity: wording of ${count} screens, web preview and spec against firmware`, bad.join('\n'));
  return bad.length ? 1 : 0;
}

export function runParity(report, { random = RANDOM } = {}) {
  const proto = loadPrototype();
  let failed = 0;

  const files = readdirSync(join(VEC, 'ledger')).filter((f) => f.endsWith('.json') && !NEW_IN_ROUND3.test(f.slice(0, -5))).sort();
  const bad = [];
  let samples = 0;
  for (const file of files) {
    const sc = json('ledger/' + file);
    const edges = sc.steps.flatMap((s) => s.edges.map(([side, down]) => [s.t, side, down]));
    const r = compare(proto, { packName: sc.pack, start: sc.start, config: sc.config, edges,
      // L40 ends in the link window and L41 on the party screen; the prototype has neither.
      until: sc.steps[sc.steps.length - 1].t, stopAt: { L40: ['link'], L41: ['party'] }[sc.id] });
    samples += r.samples;
    if (r.difference) bad.push(`${sc.id}: ${r.difference}`);
  }
  report(!bad.length, `parity: ${files.length} Ledger scenario vectors, ${samples} states compared`, bad.join('\n'));
  if (bad.length) failed++;

  const worse = [];
  let states = 0;
  const cut = { link: 0, tools: 0 };
  for (let seed = 1; seed <= random; seed++) {
    const packName = seed % 3 ? 'mara-vale' : 'bram-thorn';
    const pack = json(`packs/${packName}.json`);
    const { edges, until } = randomEdges(seed);
    const hp = [pack.core.hp_max, pack.core.hp_max, 9, 1, 0][seed % 5];
    const start = { hp, temp: seed % 7 ? 0 : 5, slots_spent: [0, 0], res_spent: { 1: 0, 2: 0 },
      hd_spent: { [pack.hd[0][0]]: 0 }, death: [0, 0] };
    if (packName === 'mara-vale') start.slots_spent = [0];
    const config = { undo_ms: 5000, wake_consumes: !!(seed % 4), start_dim: seed % 11 === 0 };
    const r = compare(proto, { packName, start, config, edges, until, stopAt: ['link', 'tools'] });
    states += r.samples;
    if (r.stopped) cut[r.stopped]++;
    if (r.difference) worse.push(`seed ${seed} (${packName}): ${r.difference}`);
  }
  const short = states < FLOOR ? `only ${states} states compared, the floor is ${FLOOR}` : '';
  report(!worse.length && !short, `parity: ${random} random button sessions, ${states} states compared, floor ${FLOOR} `
    + `(${cut.link} sessions stopped at the link window, ${cut.tools} at Tools)`,
    [short, ...worse.slice(0, 10)].filter(Boolean).join('\n') + (worse.length > 10 ? `\n... ${worse.length - 10} more` : ''));
  if (worse.length || short) failed++;
  failed += screens(report);
  return { total: 3, failed };
}
