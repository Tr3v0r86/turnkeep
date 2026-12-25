// @ts-check
// The idle Ledger screens at 170 x 320, ported from the reviewed prototype's draw functions.
// Field sources: pack document section 7. Unknown values show "--".
import { rest, rulesOf, slotsOf, pactOf } from '../core/rules.js';
import { fullPlay, freshPlay } from '../core/pack.js';
import { ART_SIDE, unpackPixels } from '../core/portrait.js';

const SANS = '"Plex Sans", sans-serif';
const MONO = '"Plex Mono", monospace';
const WHITE = '#E8E6E0';
const MUTED = '#8A8A85';
const AMBER = '#FFB020';
const RED = '#FF5A4F';
const GREEN = '#4CD97B';
const CYAN = '#4FC3F7';
const PIPS_MAIN = 5;
const PIPS_POOL = 8;

/** @param {any} ctx */
function painter(ctx) {
  /** @returns {number} width */
  function text(str, x, y, size, o = /** @type {any} */ ({})) {
    let s = String(str);
    ctx.font = `${o.bold ? 'bold ' : ''}${size}px ${o.mono ? MONO : SANS}`;
    // cut: drop letters until it fits, as the box does; otherwise squeeze a slightly long string.
    if (o.max) while (s.length > 1 && ctx.measureText(s).width * (o.cut ? 1 : 0.8) > o.max) s = s.slice(0, -1);
    let w = ctx.measureText(s).width;
    const squeeze = o.max && w > o.max;
    if (squeeze) w = o.max;
    const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    ctx.fillStyle = o.colour || WHITE;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (squeeze) ctx.fillText(s, left, y, o.max);
    else ctx.fillText(s, left, y);
    return w;
  }
  function rect(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }
  function pip(x, y, full, colour) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = full ? colour : '#6a6a70';
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    if (full) ctx.fill();
    ctx.stroke();
  }
  function disc(x, y, r, full, colour) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = full ? colour : '#6a6a70';
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, r - 1, 0, Math.PI * 2);
    if (full) ctx.fill();
    ctx.stroke();
  }
  function square(x, y, size, full, colour) {
    if (full) return rect(x - size / 2, y - size / 2, size, size, colour);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#6a6a70';
    ctx.strokeRect(x - size / 2 + 1, y - size / 2 + 1, size - 2, size - 2);
  }
  function clear() {
    ctx.clearRect(0, 0, 170, 320);
    rect(0, 0, 170, 320, '#000');
  }
  return { text, rect, pip, disc, square, clear };
}

function hints(P, a, b) {
  P.rect(0, 274, 170, 46, '#000');
  P.rect(4, 275, 162, 1, '#2c2c30');
  P.text(a, 85, 295, 20, { align: 'center', max: 162 });
  P.text(b, 85, 316, 20, { align: 'center', colour: MUTED, max: 162 });
}

function band(pack, play) {
  const max = pack.core.hp_max;
  if (play.hp === 0) return { colour: RED, word: 'DOWN' };
  if (play.hp * 4 <= max) return { colour: RED, word: 'LOW' };
  if (play.hp * 2 <= max) return { colour: AMBER, word: 'HURT' };
  return { colour: WHITE, word: '' };
}

const signed = (/** @type {number} */ n) => (n < 0 ? `${n}` : `+${n}`);

/** Pool rows in the order of the pools page: slots, pact, resources, hit dice. */
export function poolRows(pack, play) {
  const s = fullPlay(play);
  const rows = [];
  slotsOf(pack).forEach((max, i) => {
    if (max) rows.push({ kind: 'slot', label: `Slot ${i + 1}`, max, left: max - s.slots_spent[i] });
  });
  const pact = pactOf(pack);
  if (pact) rows.push({ kind: 'pact', label: 'Pact', max: pact, left: pact - s.pact_spent });
  for (const e of pack.res || []) rows.push({ kind: 'res', label: e[1], max: e[2], left: e[2] - (s.res_spent[e[0]] || 0) });
  const hd = pack.hd || [];
  for (const [die, max] of hd) {
    rows.push({ kind: 'hd', label: hd.length > 1 ? `Hit d${die}` : 'Hit dice', max, left: max - (s.hd_spent[die] || 0) });
  }
  return rows;
}

const playOr = (pack, play) => fullPlay(play || freshPlay(pack, 1));

/** @param {any} ctx @param {{pack:any, play?:any}} o */
export function drawMain(ctx, { pack, play }) {
  const P = painter(ctx);
  P.clear();
  const s = playOr(pack, play);
  const b = band(pack, s);
  const max = pack.core.hp_max;
  P.text(pack.ident.name, 6, 21, 20, { bold: true, max: b.word ? 96 : 156, cut: true });
  if (b.word) P.text(b.word, 165, 21, 20, { bold: true, align: 'right', colour: b.colour });
  if (s.hp === 0) return deathSaves(P, s);
  const hero = String(s.hp);
  P.text(hero, 85, 110, hero.length > 2 ? 90 : 104, { align: 'center', bold: true, mono: true, colour: b.colour, max: 162 });
  const of = P.text(`of ${max}`, 8, 142, 22, { colour: MUTED });
  const temp = s.temp ? P.text(`+${s.temp} temp`, 162, 142, 22, { align: 'right', colour: CYAN }) : 0;
  // Initiative is left out if it does not fit beside the temporary HP.
  if (s.ini !== null) {
    const x = 8 + of + 8;
    ctx.font = `20px ${SANS}`;
    if (x + ctx.measureText(`in ${s.ini}`).width <= 162 - temp - (temp ? 4 : 0)) P.text(`in ${s.ini}`, x, 142, 20, { colour: AMBER });
  }
  if (s.conc) concTag(P);
  const W = 154;
  P.rect(8, 152, W, 10, '#26262a');
  const fill = Math.round((W * s.hp) / max);
  P.rect(8, 152, fill, 10, b.colour === WHITE ? GREEN : b.colour);
  if (s.temp) {
    P.rect(8 + fill, 152, Math.min(W - fill, Math.round((W * s.temp) / max)), 10, CYAN);
    if (fill >= W) P.rect(8, 159, Math.min(W, Math.round((W * s.temp) / max)), 3, CYAN);
  }
  P.rect(8 + Math.round(W / 4), 152, 1, 10, '#000');
  P.rect(8 + W / 2, 152, 1, 10, '#000');

  P.text('AC', 8, 192, 20, { colour: MUTED });
  P.text(pack.core.ac ?? '--', 38, 193, 28, { bold: true });
  const dc = pack.cast?.dc;
  const second = dc !== undefined ? ['DC', dc] : ['INIT', pack.core.init === undefined ? '--' : signed(pack.core.init)];
  P.text(second[0], 92, 192, 20, { colour: MUTED });
  P.text(second[1], dc !== undefined ? 122 : 134, 193, 28, { bold: true, max: 34 });
  P.rect(8, 200, 154, 1, '#2c2c30');

  poolRows(pack, s).filter((r) => r.kind !== 'hd').slice(0, 2).forEach((r, k) => {
    const y = 226 + k * 28;
    if (r.max > PIPS_MAIN) {
      P.text(r.label, 8, y, 20, { colour: '#B8B6B0', max: 92 });
      P.text(`${r.left}/${r.max}`, 162, y, 20, { bold: true, align: 'right' });
      return;
    }
    P.text(r.label, 8, y, 20, { colour: '#B8B6B0', max: 140 - r.max * 16 + 2 });
    for (let i = 0; i < r.max; i++) P.pip(156 - (r.max - 1 - i) * 16, y - 7, i < r.left, WHITE);
  });
  hints(P, 'both: pools', 'hold both: rest');
}

function concTag(P) {
  P.rect(148, 26, 18, 18, CYAN);
  P.text('C', 157, 41, 16, { bold: true, align: 'center', colour: '#000' });
}

/** The main screen at 0 HP (round 3 spec 3.B). Pass is top, fail is below. */
function deathSaves(P, s) {
  const dead = s.death[1] >= 3;
  const stable = !dead && s.death[0] >= 3;
  if (dead || stable) P.text(dead ? 'DEAD' : 'STABLE', 85, 60, 28, { bold: true, align: 'center' });
  else P.text('roll a d20', 85, 60, 20, { align: 'center', colour: MUTED });
  [43, 85, 127].forEach((x, i) => {
    P.disc(x, 128, 17, i < s.death[0], GREEN);
    P.square(x, 214, 34, i < s.death[1], RED);
  });
  P.text('PASS', 8, 100, 20, { colour: MUTED });
  P.text('FAIL', 8, 186, 20, { colour: MUTED });
  hints(P, 'both: pools', dead ? '+ heals 1' : stable ? '- fail  + heals 1' : '- fail  + pass');
}

/** A canvas holding the portrait, 128 x 128 before styling. */
export function portraitCanvas(/** @type {Uint8Array} */ pixels, cls = 'portrait') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ART_SIDE;
  canvas.className = cls;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Portrait');
  canvas.getContext('2d').putImageData(new ImageData(unpackPixels(pixels), ART_SIDE, ART_SIDE), 0, 0);
  return canvas;
}

/** The resting face the box shows when it dims. @param {any} ctx @param {{pack:any, play?:any, portrait:Uint8Array|null}} o */
export function drawFace(ctx, { pack, play, portrait }) {
  const P = painter(ctx);
  const s = playOr(pack, play);
  // Without a portrait the box only dims the main screen; at 0 HP the death saves stay.
  if (!portrait || s.hp === 0) return drawMain(ctx, { pack, play });
  P.clear();
  const b = band(pack, s);
  const max = pack.core.hp_max;
  ctx.putImageData(new ImageData(unpackPixels(portrait), ART_SIDE, ART_SIDE), 21, 24);
  P.text(pack.ident.name, 85, 182, 20, { bold: true, align: 'center', max: 162, cut: true });
  P.text(`${s.hp}/${max}`, 85, 218, 28, { bold: true, align: 'center', colour: b.colour });
  P.rect(8, 230, 154, 10, '#26262a');
  P.rect(8, 230, Math.round((154 * s.hp) / max), 10, b.colour === WHITE ? GREEN : b.colour);
  if (s.ini !== null) P.text(`in ${s.ini}`, 8, 264, 20, { colour: AMBER });
  if (s.temp) P.text(`+${s.temp} temp`, 162, 264, 20, { align: 'right', colour: CYAN });
  if (s.conc) concTag(P);
}

/** The DM board with nobody on it: the simulated box has no radio. @param {any} ctx @param {{code:boolean}} o */
export function drawDm(ctx, { code }) {
  const P = painter(ctx);
  P.clear();
  P.text('DM', 6, 21, 20, { bold: true });
  P.text('0 near', 165, 21, 20, { align: 'right', colour: MUTED });
  P.text(code ? 'nobody near' : 'no party code', 85, 140, 20, { bold: true, align: 'center' });
  if (!code) P.text('set it in the app', 85, 165, 20, { align: 'center', colour: MUTED });
  P.text('both: dice', 85, 312, 20, { align: 'center', colour: MUTED });
}

/** @param {any} ctx @param {{pack:any, play?:any, row?:number}} o */
export function drawPools(ctx, { pack, play, row = 0 }) {
  const P = painter(ctx);
  P.clear();
  const s = playOr(pack, play);
  const b = band(pack, s);
  P.text(`HP ${s.hp}/${pack.core.hp_max}`, 6, 23, 22, { bold: true, colour: b.colour, max: 110 });
  if (b.word) P.text(b.word, 165, 23, 20, { bold: true, align: 'right', colour: b.colour });
  const rows = [...poolRows(pack, s), { kind: 'undo', label: 'UNDO', max: 0, left: 0 }];
  const sel = Math.min(row, rows.length - 1);
  const first = Math.max(0, Math.min(sel - 4, rows.length - 5));
  rows.slice(first, first + 5).forEach((r, k) => {
    const y = 32 + k * 48;
    if (first + k === sel) {
      P.rect(0, y, 170, 47, '#242428');
      P.rect(0, y, 4, 47, WHITE);
    }
    P.text(r.label, 8, y + 21, 20, { bold: true, max: 108 });
    if (r.kind === 'undo') {
      P.text('nothing', 8, y + 43, 20, { colour: MUTED });
      return;
    }
    P.text(`${r.left}/${r.max}`, 162, y + 21, 20, { bold: true, align: 'right' });
    if (r.max <= PIPS_POOL) for (let i = 0; i < r.max; i++) P.pip(16 + i * 18, y + 35, i < r.left, WHITE);
  });
  if (first + 5 < rows.length) P.rect(160, 270, 6, 3, MUTED);
  hints(P, rows[sel].kind === 'undo' ? '- undo it' : '- spend  + back', 'both: next');
}

/** What a rest would change, as short lines. */
export function restChanges(pack, play, kind) {
  const a = fullPlay(play);
  const b = fullPlay(rest(pack, a, kind));
  const out = [];
  const add = (label, x, y) => { if (x !== y) out.push(`${label} ${x}\u2192${y}`); };
  add('HP', a.hp, b.hp);
  add('Temp', a.temp, b.temp);
  const after = poolRows(pack, b);
  // One line per die size, named "dN" when there are several, as the box does.
  const hd = pack.hd || [];
  let die = 0;
  poolRows(pack, a).forEach((r, i) => {
    const label = r.kind !== 'hd' ? r.label : hd.length > 1 ? `d${hd[die++][0]}` : 'Dice';
    add(label, r.left, after[i].left);
  });
  return out;
}

/** The parts of "dice 4d10+12"; the sheet wraps them to a second line as the box does. */
export function diceLine(pack, play) {
  const s = fullPlay(play);
  const mod = pack.core.hd_mod;
  const parts = (pack.hd || []).map(([die, max]) => {
    const left = max - (s.hd_spent[die] || 0);
    if (!left) return '';
    return `${left}d${die}${mod === undefined ? '' : signed(left * mod)}`;
  }).filter(Boolean);
  return parts.length ? parts.join(' ') : 'no dice';
}

/** @param {any} ctx @param {{pack:any, play?:any}} o */
export function drawRest(ctx, { pack, play }) {
  const P = painter(ctx);
  P.clear();
  const s = playOr(pack, play);
  const block = (kind, y, limit) => {
    let lines = restChanges(pack, s, kind);
    if (!lines.length) lines = ['no change'];
    const show = lines.length > limit ? [...lines.slice(0, limit - 1), `+${lines.length - limit + 1} more`] : lines;
    // The box font has no arrow.
    show.forEach((l, i) => P.text(l.replace('\u2192', '>'), 14, y + i * 21, 20, { max: 150 }));
    return y + show.length * 21;
  };
  P.text('SHORT  -', 8, 23, 22, { bold: true, colour: AMBER });
  const y = block('short', 45, 3);
  P.text('LONG  +', 8, y + 8, 22, { bold: true, colour: GREEN });
  block('long', y + 30, 4);
  const lines = ['dice', ''];
  let at = 0;
  for (const part of diceLine(pack, s).split(/ (?=\d)/)) {
    ctx.font = `20px ${SANS}`;
    if (!at && ctx.measureText(lines[0]).width + ctx.measureText(part).width + 6 > 156) at = 1;
    lines[at] += lines[at] ? ` ${part}` : part;
  }
  P.text(lines[0], 8, at ? 247 : 268, 20, { colour: MUTED, max: 158 });
  if (at) P.text(lines[1], 8, 268, 20, { colour: MUTED, max: 158 });
  hints(P, '- short  + long', 'hold both: link');
}

// The four screens below carry the words of firmware/core/src/view.c.

/** @param {any} ctx @param {{digits:string, seconds:number}} o */
export function drawLink(ctx, { digits, seconds }) {
  const P = painter(ctx);
  P.clear();
  P.text('LINK', 85, 21, 20, { bold: true, align: 'center' });
  P.text(digits, 85, 110, 28, { bold: true, align: 'center', max: 162 });
  P.text(`${seconds} s left`, 85, 150, 20, { align: 'center', colour: MUTED });
  P.text('both: close', 85, 295, 20, { bold: true, align: 'center' });
}

/** @param {any} ctx @param {{offset:number, length:number}} o */
export function drawReceiving(ctx, { offset, length }) {
  const P = painter(ctx);
  P.clear();
  const pct = length ? Math.floor((offset * 100) / length) : 0;
  P.text('RECEIVING', 85, 21, 20, { bold: true, align: 'center' });
  P.text(pct, 85, 110, 90, { bold: true, mono: true, align: 'center', max: 162 });
  P.text('%', 85, 142, 28, { bold: true, align: 'center', colour: MUTED });
  P.rect(8, 152, 154, 10, '#26262a');
  P.rect(8, 152, Math.floor((154 * pct) / 100), 10, GREEN);
  P.text('hold both: stop', 85, 295, 20, { bold: true, align: 'center' });
}

const REASONS = [[1, 'other character'], [2, 'play is replaced'], [4, 'play will not fit'], [8, 'not newer'], [16, 'go back']];
export const reasonWords = (/** @type {number} */ bits) => REASONS.filter(([b]) => Number(b) & bits).map(([, w]) => String(w));

/** @param {any} ctx @param {{pack:any, reasons:number, play?:any}} o  play: the state the box would have after */
export function drawPrompt(ctx, { pack, reasons, play }) {
  const P = painter(ctx);
  P.clear();
  P.text('NEW SHEET?', 85, 21, 20, { bold: true, align: 'center', colour: AMBER });
  P.text(pack.ident.name, 85, 60, 20, { bold: true, align: 'center', max: 162 });
  P.text(`HP ${play ? play.hp : pack.core.hp_max}  AC ${pack.core.ac ?? '--'}`, 85, 90, 20, { align: 'center', max: 162 });
  reasonWords(reasons).forEach((w, i) => P.text(w, 85, 130 + i * 24, 20, { align: 'center', colour: MUTED, max: 162 }));
  P.text('hold +: accept', 85, 295, 20, { bold: true, align: 'center' });
  P.text('tap -: keep', 85, 316, 20, { align: 'center', colour: MUTED });
}

/** @param {any} ctx @param {{digits?:string, seconds?:number}} [o]  digits and seconds while the window is open */
export function drawEmpty(ctx, { digits, seconds } = {}) {
  const P = painter(ctx);
  P.clear();
  P.text('TURNKEEP', 85, 60, 28, { bold: true, align: 'center' });
  P.text('no character', 85, 100, 20, { align: 'center', colour: MUTED });
  if (digits) {
    P.text(digits, 85, 165, 28, { bold: true, align: 'center' });
    P.text(`${seconds} s left`, 85, 195, 20, { align: 'center', colour: MUTED });
  } else P.text('press to link', 85, 195, 20, { align: 'center' });
}

export const rulesLabel = (/** @type {any} */ pack) => {
  const set = rulesOf(pack).set;
  return set === 2014 || set === 2024 ? String(set) : 'custom';
};

/** Canvas text needs the web fonts loaded first. */
export const fontsReady = () => (typeof document === 'undefined' || !document.fonts ? Promise.resolve()
  : Promise.all([`20px ${SANS}`, `bold 20px ${SANS}`, `bold 104px ${MONO}`].map((f) => document.fonts.load(f))).catch(() => {}));
