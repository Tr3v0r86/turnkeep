// @ts-check
// Print card (ROUND3-SPEC.md 3.N): one black on white sheet from the same pack the box gets.
import { h, button, replace } from './dom.js';
import { toPack } from '../model/character.js';
import { ABILITIES, modifier } from '../model/derive.js';
import { portraitPixels } from '../core/portrait.js';
import { portraitCanvas } from './preview.js';

const BOXES_MAX = 12;
const NONE = '--';
const show = (/** @type {any} */ v) => (v === undefined || v === null ? NONE : String(v));
const signed = (/** @type {any} */ n) => (Number.isInteger(n) ? (n < 0 ? String(n) : `+${n}`) : NONE);

/** Everything on the card, as text. No DOM. @param {any} pack */
export function cardData(pack) {
  const core = pack.core;
  const pool = (/** @type {string} */ label, /** @type {number} */ count) => ({ label, count, boxes: count <= BOXES_MAX });
  const pools = [];
  (pack.cast?.slots || []).forEach((n, i) => { if (n) pools.push(pool(`Level ${i + 1} slots`, n)); });
  if (pack.cast?.pact) pools.push(pool(`Pact slots (level ${pack.cast.pact[0]})`, pack.cast.pact[1]));
  for (const e of pack.res || []) pools.push(pool(e[1], e[2]));
  for (const [die, max] of pack.hd || []) pools.push(pool(`Hit d${die}`, max));
  return {
    name: show(pack.ident.name),
    ancestry: show(pack.ident.ancestry),
    cls: show(pack.ident.cls),
    level: show(pack.ident.level),
    abilities: ABILITIES.map((name, i) => ({
      name,
      score: show(pack.abil?.[i]),
      mod: signed(modifier(pack.abil?.[i])),
      save: signed(pack.saves?.[i]),
      prof: (((pack.save_prof || 0) >> i) & 1) === 1,
    })),
    facts: [['AC', show(core.ac)], ['Max HP', show(core.hp_max)], ['Speed', show(core.speed)], ['Initiative', signed(core.init)],
      ['Proficiency', signed(core.prof)], ['Passive perception', show(core.pp)], ['Spell save DC', show(pack.cast?.dc)],
      ['Spell attack', signed(pack.cast?.atk)]],
    pools,
    quick: (pack.quick || []).map((e) => ({ label: e[2], detail: e[3] })),
  };
}

const marks = (/** @type {number} */ n, cls = 'tick') => Array.from({ length: n }, () => h('span', { class: cls }));

export function cardNode(/** @type {any} */ data, /** @type {Uint8Array|null} */ pixels) {
  return h('article', { class: 'sheet' },
    h('header', { class: 'sheet-head' },
      pixels ? portraitCanvas(pixels, 'portrait-print') : null,
      h('div', {}, h('h1', {}, data.name), h('p', {}, `${data.ancestry}, ${data.cls}, level ${data.level}`))),
    h('div', { class: 'sheet-cols' },
      h('section', {},
        h('table', {},
          h('thead', {}, h('tr', {}, ['', 'Score', 'Mod', 'Save'].map((t) => h('th', {}, t)))),
          h('tbody', {}, data.abilities.map((a) => h('tr', {}, h('th', {}, a.name), h('td', {}, a.score), h('td', {}, a.mod),
            h('td', {}, a.save, a.prof ? ' (prof)' : ''))))),
        h('table', {}, h('tbody', {}, data.facts.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v)))))),
      h('section', {},
        h('p', {}, 'HP now ', h('span', { class: 'hp-box' })),
        data.pools.map((p) => h('p', { class: 'pool' }, h('span', { class: 'pool-label' }, p.label),
          p.boxes ? marks(p.count) : [`${p.count} `, h('span', { class: 'blank' })])),
        h('p', { class: 'pool' }, h('span', { class: 'pool-label' }, 'Death saves, pass'), marks(3, 'tick round')),
        h('p', { class: 'pool' }, h('span', { class: 'pool-label' }, 'Death saves, fail'), marks(3, 'tick round')))),
    data.quick.length ? h('section', { class: 'sheet-quick' }, data.quick.map((q) => h('p', {}, h('strong', {}, q.label), ' ', q.detail))) : null);
}

export async function printView(app, root, id) {
  const c = await app.store.characters.get(id);
  if (!c) return replace(root, h('h1', {}, 'Not found'), h('a', { class: 'back', href: '#/' }, 'Back to characters'));
  const { pack, issues } = toPack(c, c.published?.rev || 1);
  const back = h('p', { class: 'noprint' }, h('a', { class: 'back', href: `#/edit/${id}` }, 'Back to the editor'));
  if (issues.length) {
    return replace(root, back, h('h1', {}, 'Not ready to print'), h('ul', {}, issues.map((i) => h('li', {}, i.message))));
  }
  replace(root, back, h('div', { class: 'row noprint' }, button('Print', () => window.print(), { class: 'primary' })),
    cardNode(cardData(pack), portraitPixels(c.portrait)));
}
