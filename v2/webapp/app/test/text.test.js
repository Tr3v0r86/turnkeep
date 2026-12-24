import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseText, charCount } from '../src/core/text.js';
import { newCharacter, toPack } from '../src/model/character.js';

test('the VECTORS section 4 example', () => {
  assert.equal(normaliseText('Zo\u00eb\u2019s \u201cFlame\u201d\u2014Blade'), 'Zoe\'s "Flame"-Blade');
});

test('bullets, white space, trimming, unknowns, combining marks', () => {
  assert.equal(normaliseText('  a\u2022b\tc\nd  '), 'a\u00b7b c d');
  assert.equal(normaliseText('\u00d8rsted \u0141ukasz'), 'Orsted Lukasz');
  assert.equal(normaliseText('x\u{1f600}y\u4e00'), 'x?y?');
  assert.equal(normaliseText('e\u0301'), 'e');
  assert.equal(normaliseText(null), '');
  assert.equal(charCount('\u00b7\u00b7'), 2);
});

test('over-limit text is an issue and is never cut', () => {
  const c = newCharacter({ id: '0011223344556677', now: 0 });
  c.draft.ident.name = 'A very long name indeed, far too long';
  c.draft.core.hp_max = 10;
  const { pack, issues } = toPack(c, 1);
  assert.equal(pack.ident.name, c.draft.ident.name);
  assert.deepEqual(issues.map((i) => i.path), ['ident.name']);
});
