// Ledger scenarios (VECTORS.md 7). The reviewed prototype is loaded and run unchanged.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const PROTOTYPE = new URL('../../ui/prototype/index.html', import.meta.url);

// Evaluate the prototype script up to the DOM shell. Everything above it is pure.
export function loadPrototype() {
  const html = readFileSync(PROTOTYPE, 'utf8').replace(/\r\n/g, '\n');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const end = script.indexOf('var KEYMAP =');
  if (end < 0) throw new Error('prototype shell marker not found');
  const ctx = vm.createContext({});
  vm.runInContext(script.slice(0, end), ctx, { filename: 'prototype.js' });
  return ctx;
}

// "L 0-1300", "R 100-160", "LR 0-100"
function edges(text) {
  return text.split(', ').flatMap((part) => {
    const [side, span] = part.split(' ');
    const [down, up] = span.split('-').map(Number);
    return [...side].flatMap((s) => [[down, s, 1], [up, s, 0]]);
  });
}
const taps = (side, ats) => ats.map((t) => `${side} ${t}-${t + 100}`).join(', ');
const every = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step);

const P = (target, n) => ({ pending: { target, n } });
const POOLS = (row) => ({ view: 'pools', row });
const REST = { view: 'rest' };
const L01 = 'L 0-1300, R 1000-1060, R 1140-1200';
const L19 = taps('R', every(0, 300, 5));

// Named fields only. Character fields not named must equal the start; pending not named must be null;
// view, row, undo_depth and dim are checked when named.
const S = (id, title, source, pack, startKind, edgeText, checkpoints, config = {}) =>
  ({ id, title, source, pack, startKind, edgeText, checkpoints, config });

export const SCENARIOS = [
  S('L01', 'Hold to five, squeeze two: 7 damage', 'prototype self-check 6, task 1', 'mara-vale', 'fresh', L01,
    { 2480: { ...P('DAMAGE', 7), hp: 40 }, 2500: { hp: 33, undo_depth: 1 } }),
  S('L02', 'Hold and three squeezes: 23 damage', 'prototype self-check 6, task 2', 'mara-vale', 'fresh',
    'L 0-2600, R 2200-2240, R 2300-2340, R 2400-2440',
    { 2100: P('DAMAGE', 20), 2600: P('DAMAGE', 23), 6000: { hp: 17, undo_depth: 1 } }),
  S('L03', 'Hold plus to heal 5', 'task 3', 'mara-vale', 'hurt', 'R 0-1000',
    { 400: P('HEAL', 1), 900: P('HEAL', 5), 4000: { hp: 25, undo_depth: 1 } }),
  S('L04', 'Spend a level 1 slot', 'task 4', 'mara-vale', 'fresh', 'LR 0-100, L 500-600',
    { 100: POOLS(0), 600: { ...POOLS(0), slots_spent: [1], undo_depth: 1 } }),
  S('L05', 'Short rest', 'task 5', 'mara-vale', 'spent', 'LR 0-1300, L 1900-2000',
    { 1200: REST, 2000: { view: 'hp', res_spent: { 1: 1, 2: 0 }, undo_depth: 1 } }),
  S('L06', 'Long rest', 'task 6', 'mara-vale', 'spent', 'LR 0-1300, R 1900-2000',
    { 2000: { view: 'hp', hp: 40, temp: 0, slots_spent: [0], res_spent: { 1: 0, 2: 0 }, hd_spent: { 10: 0 }, undo_depth: 1 } }),
  S('L07', 'Damage hold stops at HP plus temporary HP', 'prototype self-check 7', 'mara-vale', { hp: 12, temp: 5 }, 'L 0-5000',
    { 5000: P('DAMAGE', 17), 8000: { hp: 0, temp: 0, undo_depth: 1 } }),
  S('L08', 'Both within the fresh window undoes', 'prototype self-check 8', 'mara-vale', 'fresh', 'L 0-100, LR 3300-3400',
    { 1280: P('DAMAGE', 1), 1300: { hp: 39, undo_depth: 1 }, 3400: { hp: 40, undo_depth: 0, view: 'hp' } }),
  S('L09', 'Both after the fresh window opens pools', 'prototype self-check 8', 'mara-vale', 'fresh', 'L 0-100, LR 7300-7400',
    { 7400: { ...POOLS(0), hp: 39, undo_depth: 1 } }),
  S('L10', 'Ten commits, exactly eight undo', 'prototype self-check 9', 'mara-vale', 'fresh',
    `${taps('L', every(0, 4000, 10))}, ${taps('LR', every(38000, 500, 9))}`,
    { 37900: { hp: 30, undo_depth: 8 }, 38100: { hp: 31, undo_depth: 7 }, 41600: { hp: 38, undo_depth: 0 }, 42100: { view: 'pools', hp: 38 } }),
  S('L11', 'Chord hold commits the pending number and opens the sheet', 'prototype self-check 10', 'mara-vale', 'fresh',
    `${L01}, LR 1600-2900`,
    { 2780: P('DAMAGE', 7), 2800: { ...REST, hp: 33, undo_depth: 1 }, 3400: { ...REST, hp: 33, undo_depth: 1 } }),
  S('L12', 'A tap inside the drop lockout marks nothing', 'prototype self-check 11', 'mara-vale', { hp: 1 }, 'L 0-100, L 1700-1800',
    { 1320: { hp: 0, undo_depth: 1 }, 6000: { hp: 0, death: [0, 0], undo_depth: 1 } }),
  S('L13', 'Wake press is consumed', 'prototype self-check 16', 'mara-vale', 'fresh', 'L 0-100',
    { 100: { dim: false }, 6000: { hp: 40, undo_depth: 0 } }, { start_dim: true, wake_consumes: true }),
  S('L14', 'Wake press counts', 'prototype self-check 16', 'mara-vale', 'fresh', 'L 0-100',
    { 100: { ...P('DAMAGE', 1), dim: false }, 6000: { hp: 39, undo_depth: 1 } }, { start_dim: true, wake_consumes: false }),
  S('L15', 'Late second button cancels', 'prototype self-check 4', 'mara-vale', 'fresh', 'L 0-450, R 200-260',
    { 200: {}, 460: {}, 6000: { undo_depth: 0 } }),
  S('L16', 'Second button 80 ms late is a chord tap', 'prototype self-check 4', 'mara-vale', 'fresh', 'L 0-200, R 80-200',
    { 200: { ...POOLS(0), undo_depth: 0 } }),
  S('L17', 'Chord released unevenly gives one event', 'prototype self-check 5', 'mara-vale', 'fresh', 'L 0-200, R 0-340',
    { 200: { view: 'hp' }, 340: POOLS(0), 6000: POOLS(0) }),
  S('L18', 'At 0 HP three plus taps pass three saves', 'plan, 0 HP', 'mara-vale', { hp: 0 }, taps('R', [0, 300, 600]),
    { 100: P('PASS', 1), 700: P('PASS', 3), 2000: { death: [3, 0], undo_depth: 1 } }),
  S('L19', 'Plus at full HP gives temporary HP', 'plan, targets', 'mara-vale', 'fresh', L19,
    { 1300: P('TEMP', 5), 3780: P('TEMP', 5), 3800: { temp: 5, undo_depth: 1 } }),
  S('L20', 'Both retargets a pending heal to temporary HP', 'plan, chord rule 2', 'mara-vale', 'hurt', `${L19}, LR 1600-1700`,
    { 1300: P('HEAL', 5), 1700: P('TEMP', 5), 4200: { hp: 20, temp: 5, undo_depth: 1 } }),
  S('L21', 'Minus counts up, plus counts back', 'plan, counting', 'mara-vale', 'fresh', `${taps('L', [0, 300, 600])}, R 900-1000`,
    { 700: P('DAMAGE', 3), 1000: P('DAMAGE', 2), 3000: { hp: 38, undo_depth: 1 } }),
  S('L22', 'Rest sheet times out', 'plan, rest', 'mara-vale', 'spent', 'LR 0-1300',
    { 7180: REST, 7200: { view: 'hp', undo_depth: 0 } }),
  S('L23', 'Undo from the pools page', 'plan, pools', 'mara-vale', 'fresh',
    `L 0-100, ${taps('LR', every(7000, 500, 5))}, L 9500-9600`,
    { 9100: { ...POOLS(4), hp: 39 }, 9600: { ...POOLS(4), hp: 40, undo_depth: 0 } }),
  S('L24', 'Spend a level 2 slot', 'task 4, Bram', 'bram-thorn', 'fresh', 'LR 0-100, LR 500-600, L 1000-1100',
    { 600: POOLS(1), 1100: { slots_spent: [0, 1], undo_depth: 1 } }),
  S('L25', 'Short rest', 'task 5, Bram', 'bram-thorn', 'spent', 'LR 0-1300, L 1900-2000',
    { 2000: { view: 'hp', hp: 1, res_spent: { 1: 1, 2: 2 }, undo_depth: 1 } }),
  S('L26', 'Two commits within 3 s share one undo entry', 'plan, coalesce', 'mara-vale', 'fresh', 'L 0-100, L 2000-2100, LR 4000-4100',
    { 1320: { hp: 39, undo_depth: 1 }, 3320: { hp: 38, undo_depth: 1 }, 4100: { hp: 40, undo_depth: 0 } }),
  S('L27', 'Both retargets a pending pass to heal', 'plan, 0 HP', 'mara-vale', { hp: 0, death: [1, 2], marks: 'FPF' },
    'R 0-100, LR 300-400, R 700-800',
    { 100: P('PASS', 1), 400: P('HEAL', 1), 800: P('HEAL', 2), 3000: { hp: 2, death: [0, 0], undo_depth: 1 } }),
  S('L28', 'Holding minus at 0 HP marks one failure', 'plan, 0 HP', 'mara-vale', { hp: 0 }, 'L 0-2000',
    { 400: P('FAIL', 1), 2000: P('FAIL', 1), 4000: { death: [0, 1], undo_depth: 1 } }),
  S('L29', 'A press before the sheet is armed does nothing', 'plan, rest', 'mara-vale', 'spent', 'LR 0-1300, L 1500-1600',
    { 1600: REST, 5000: REST }),
  S('L30', 'Both tap closes the sheet', 'plan, chord rule 1', 'mara-vale', 'spent', 'LR 0-1300, LR 2000-2100',
    { 2100: { view: 'hp', undo_depth: 0 } }),
  S('L31', 'A failure while stable restarts the saves', 'plan, 0 HP', 'mara-vale', { hp: 0, death: [3, 0], marks: 'PPP' }, 'L 0-100',
    { 2000: { death: [0, 1], undo_depth: 1 } }),
  S('L40', 'Second both-hold on the armed rest sheet opens the link window', 'contract 4.1, by hand', 'mara-vale', 'spent',
    'LR 0-1300, LR 2000-3300', { 3180: REST, 3200: { view: 'link', undo_depth: 0 } }),
];

function coreStart(proto, charId, kind) {
  if (typeof kind === 'string') return proto.TK.startState(charId, kind === 'fresh' ? 'full' : kind);
  return Object.assign(proto.core.fresh(charId), kind);
}

// Prototype counts what remains; the files count what is spent.
function character(proto, c) {
  const d = proto.CHARS[c.id];
  return {
    hp: c.hp, temp: c.temp, slots_spent: d.slots.map((m, i) => m - c.slots[i]),
    res_spent: Object.fromEntries(d.res.map((r) => [r.id, r.max - c.res[r.id]])),
    hd_spent: { [d.hdDie]: d.hdMax - c.hd }, death: [...c.death],
  };
}
function snapshot(proto, app) {
  const s = app.s;
  return {
    view: s.view, row: s.view === 'pools' ? s.row : 0,
    pending: s.pend ? { target: s.pend.target, n: s.pend.n } : null,
    ...character(proto, s.c), undo_depth: s.c.hist.length, dim: app.dim,
  };
}

const plain = (v) => JSON.parse(JSON.stringify(v));

// L41 and L50 on (ROUND3-SPEC.md 5) use screens the prototype does not have. Written by hand, like L40.
// Each row is [time, what differs from the row before]; the first row differs from the start.
// ini, conc and off_warn appear only in the files that name them.
const V = (view, row = 0, extra = {}) => ({ view, row, ...extra });
const PEND = (target, n) => ({ pending: { target, n } });
const TOOLS = { conc: 0, ini: null };
const L52 = 'LR 0-100, R 1000-1500';
const L54 = `${L52}, LR 2000-2100, R 2500-2600, LR 3000-3100, LR 3500-3600, LR 4000-4100`;
const DIMMED = { start_dim: true, wake_lock_ms: 500 };
const OFF_WARN = { off_warn: false };
const ON = { off_warn: true };
const NO = { off_warn: false };
const RESTED = { hp: 40, temp: 0, slots_spent: [0], res_spent: { 1: 0, 2: 0 }, hd_spent: { 10: 0 } };

const H = (id, title, startKind, edgeText, rows, { config = {}, extra = {}, view } = {}) =>
  ({ id, title, startKind, edgeText, rows, config, extra, view });

export const HAND = [
  H('L41', 'A both-hold continued to 2400 ms opens the party screen', 'spent', 'LR 0-2500',
    [[0, {}], [1200, V('rest')], [2380, {}], [2400, V('party')], [2500, {}]]),
  H('L50', 'A both-hold continued to 3000 ms turns the box off', 'spent', 'LR 0-3100',
    [[0, {}], [1200, V('rest')], [2400, V('party')], [2980, {}], [3000, V('off')], [3100, {}]], { extra: OFF_WARN }),
  H('L51', 'The hold that opens the link window never turns the box off', 'spent', 'LR 0-1300, LR 2000-5100',
    [[0, {}], [1300, V('rest')], [2000, {}], [3200, V('link')], [5100, {}]]),
  H('L52', 'Hold plus on the pools page opens Tools', 'fresh', L52,
    [[0, {}], [100, V('pools')], [1000, {}], [1400, V('tools')], [1500, {}]], { extra: TOOLS }),
  H('L53', 'Set initiative on Tools', 'fresh', `${L52}, LR 2000-2100, LR 2500-2600, R 3000-3100, R 3300-3400`,
    [[0, {}], [100, V('pools')], [1000, {}], [1500, V('tools')], [2000, {}], [2100, V('tools', 1)], [2500, {}],
      [2600, V('tools', 2)], [3000, {}], [3100, { ini: 10, undo_depth: 1 }], [3300, {}], [3400, { ini: 11 }]], { extra: TOOLS }),
  H('L54', 'Concentration on, then damage keeps it', 'fresh', `${L54}, L 5000-5100`,
    [[0, {}], [100, V('pools')], [1000, {}], [1500, V('tools')], [2000, {}], [2100, V('tools', 1)], [2500, {}],
      [2600, { conc: 255, undo_depth: 1 }], [3000, {}], [3100, V('tools', 2)], [3500, {}], [3600, V('tools', 3)],
      [4000, {}], [4100, V('hp')], [5000, {}], [5100, PEND('DAMAGE', 1)], [6320, { pending: null, hp: 39, undo_depth: 2 }]],
    { extra: TOOLS }),
  H('L55', 'Rest question: a tap on plus does nothing, a hold takes the rest', 'spent', 'R 100-200, R 700-1800',
    [[0, {}], [100, {}], [200, {}], [700, {}], [1680, {}], [1700, V('hp', 0, { ...RESTED, undo_depth: 1 })], [1800, {}]],
    { view: 'ask' }),
  H('L56', 'Both held from dim: off countdown, then off', 'spent', 'LR 0-3100',
    [[0, { dim: false }], [1180, {}], [1200, ON], [2980, {}], [3000, V('off', 0, NO)], [3100, {}]],
    { config: DIMMED, extra: OFF_WARN }),
  H('L57', 'Letting go during the countdown stays on', 'spent', 'LR 0-2000',
    [[0, { dim: false }], [1980, ON], [2000, NO], [6000, {}]], { config: DIMMED, extra: OFF_WARN }),
  H('L58', 'A both-hold 500 ms after waking opens the rest sheet', 'spent', 'L 0-100, LR 600-1900',
    [[0, { dim: false }], [100, {}], [600, {}], [1780, {}], [1800, V('rest')], [1900, {}]], { config: DIMMED, extra: OFF_WARN }),
  H('L59', 'A both-hold begun inside the wake lock only counts down to off', 'spent', 'L 0-100, LR 480-3600',
    [[0, { dim: false }], [100, {}], [480, {}], [1660, {}], [1680, ON], [3480, V('off', 0, NO)], [3600, {}]],
    { config: DIMMED, extra: OFF_WARN }),
  H('L60', 'Rest question: a tap on minus says no', 'spent', 'L 700-800',
    [[0, {}], [700, {}], [780, {}], [800, V('party')]], { view: 'ask' }),
  H('L61', 'Leaving Tools clears the fresh undo: both taps open pools', 'fresh', `${L54}, LR 4500-4600`,
    [[0, {}], [100, V('pools')], [1000, {}], [1500, V('tools')], [2000, {}], [2100, V('tools', 1)], [2500, {}],
      [2600, { conc: 255, undo_depth: 1 }], [3000, {}], [3100, V('tools', 2)], [3500, {}], [3600, V('tools', 3)],
      [4000, {}], [4100, V('hp')], [4500, {}], [4600, V('pools')]], { extra: TOOLS }),
  H('L62', 'Presses inside the lockout after a third pass are ignored', { hp: 0 }, taps('R', [0, 300, 600, 2500, 3500]),
    [[0, {}], [100, PEND('PASS', 1)], [300, {}], [400, PEND('PASS', 2)], [600, {}], [700, PEND('PASS', 3)],
      [2000, { pending: null, death: [3, 0], undo_depth: 1 }], [2500, {}], [2600, {}], [3500, {}], [3600, PEND('HEAL', 1)]],
    { config: { mark_lock_ms: 1500 } }),
];

function byHand(proto, sc) {
  const config = { undo_ms: 5000, wake_consumes: true, start_dim: false, ...sc.config };
  const list = edges(sc.edgeText).sort((a, b) => a[0] - b[0]);
  const start = plain(character(proto, coreStart(proto, 'mara', sc.startKind)));
  if (sc.view) start.view = sc.view;
  let now = { view: sc.view || 'hp', row: 0, pending: null, ...start, undo_depth: 0, dim: config.start_dim, ...sc.extra };
  const steps = sc.rows.map(([t, change]) => {
    now = { ...now, ...change };
    return { t, edges: list.filter((e) => e[0] === t).map((e) => [e[1], e[2]]), after: now };
  });
  const missing = list.filter(([t]) => !sc.rows.some((r) => r[0] === t)).map((e) => e[0]);
  return {
    failures: missing.length ? [`${sc.id}: no row for the edges at ${missing}`] : [],
    file: { id: sc.id, title: sc.title, source: 'round 3 spec, by hand', pack: 'mara-vale', config, start, steps },
  };
}

export function ledgerScenarios() {
  const proto = loadPrototype();
  const failures = [];
  const files = SCENARIOS.map((sc) => {
    const charId = sc.pack === 'mara-vale' ? 'mara' : 'bram';
    const config = { undo_ms: 5000, wake_consumes: true, start_dim: false, ...sc.config };
    const list = edges(sc.edgeText).sort((a, b) => a[0] - b[0]);
    const start = plain(character(proto, coreStart(proto, charId, sc.startKind)));
    const times = [...new Set([...list.map((e) => e[0]), ...Object.keys(sc.checkpoints).map(Number)])].sort((a, b) => a - b);
    const seen = new Map();
    // L40: the prototype ignores a chord hold on the rest sheet; from 3200 the view is set by hand.
    const hand = sc.id === 'L40' ? 3200 : Infinity;
    proto.TK.run('ledger', charId, list.map(([t, side, down]) => [t, side, !!down]), times[times.length - 1], {
      start: coreStart(proto, charId, sc.startKind), undoMs: config.undo_ms, wake: config.wake_consumes, dim: config.start_dim,
      onStep(runner, t) {
        if (!times.includes(t)) return;
        const snap = plain(snapshot(proto, runner.app));
        if (t >= hand) snap.view = 'link';
        seen.set(t, snap);
      },
    });
    for (const [t, want] of Object.entries(sc.checkpoints)) {
      const got = seen.get(Number(t));
      const full = { pending: null, ...start, ...want };
      for (const [k, v] of Object.entries(full)) {
        if (JSON.stringify(got[k]) !== JSON.stringify(v)) failures.push(`${sc.id} at ${t}: ${k} is ${JSON.stringify(got[k])}, expected ${JSON.stringify(v)}`);
      }
    }
    return {
      id: sc.id, title: sc.title, source: sc.source, pack: sc.pack, config, start,
      steps: times.map((t) => ({ t, edges: list.filter((e) => e[0] === t).map((e) => [e[1], e[2]]), after: seen.get(t) })),
    };
  });
  for (const sc of HAND) {
    const r = byHand(proto, sc);
    failures.push(...r.failures);
    files.push(r.file);
  }
  return { files, failures };
}

export const prototypeSelfCheck = () => plain(loadPrototype().TK.selfCheck()).filter((c) => c.id <= 11 || c.id >= 15);
