import test from 'node:test';
import assert from 'node:assert/strict';
import { cardData, cardNode } from '../src/ui/print.js';
import { json } from './scripted.js';

test('the card builds for every reference pack', () => {
  for (const name of ['mara-vale', 'bram-thorn', 'worst-ascii']) {
    const d = cardData(json(`packs/${name}.json`));
    assert.equal(d.abilities.length, 6);
    assert.ok(d.name && d.facts.every(([, v]) => typeof v === 'string'));
  }
  const mara = cardData(json('packs/mara-vale.json'));
  assert.deepEqual(mara.abilities[0], { name: 'STR', score: '18', mod: '+4', save: '+6', prof: true });
  assert.deepEqual(mara.pools.map((p) => p.count), [3, 3, 1, 4]);
});

test('required fields only: missing values are --', () => {
  const d = cardData({ ident: { name: 'Mara Vale' }, core: { hp_max: 10 } });
  assert.deepEqual([d.ancestry, d.cls, d.level], ['--', '--', '--']);
  assert.deepEqual(d.abilities[1], { name: 'DEX', score: '--', mod: '--', save: '--', prof: false });
  assert.equal(d.facts.find(([k]) => k === 'AC')[1], '--');
  assert.deepEqual([d.pools, d.quick], [[], []]);
});

test('more than 12 uses are a number and a line', () => {
  const d = cardData({ ident: { name: 'Bram Thorn' }, core: { hp_max: 10 }, res: [[1, 'Ki', 20, 0, 255]] });
  assert.equal(d.pools[0].boxes, false);
});

test('typed text reaches the card as text, never as markup', () => {
  // Just enough DOM for h(): a string child is a text node.
  const createElement = (tag) => ({ tag, children: [], setAttribute() {}, append(...c) { this.children.push(...c); } });
  const texts = (n) => (typeof n === 'string' ? [n] : n.children.flatMap(texts));
  const tags = (n) => (typeof n === 'string' ? [] : [n.tag, ...n.children.flatMap(tags)]);
  const hostile = '<img src=x onerror=alert(1)>';
  globalThis.document = { createElement };
  try {
    const card = cardNode(cardData({ ident: { name: hostile }, core: { hp_max: 10 }, quick: [[1, 0, hostile, '& "q"']] }), null);
    assert.ok(texts(card).filter((t) => t === hostile).length === 2 && texts(card).includes('& "q"'));
    assert.ok(!tags(card).includes('img'));
  } finally {
    delete globalThis.document;
  }
});
