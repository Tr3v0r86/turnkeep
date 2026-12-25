import test from 'node:test';
import assert from 'node:assert/strict';
import { planLevelUp, applyLevelUp, slotsFor, pactFor, guessCaster, canLevelUp, CASTERS } from '../src/model/levelup.js';
import { fromPack, toPack } from '../src/model/character.js';
import { bytes, json } from './scripted.js';

const load = (name) => fromPack(json(`packs/${name}.json`), bytes(`packs/${name}.cbor`), 0);
const up = (c, choice) => {
  const plan = planLevelUp(c, choice);
  applyLevelUp(c, plan, new Set(plan.rows.filter((r) => r.tick).map((r) => r.id)));
  return plan;
};

test('Mara 4 to 5 as a third caster', () => {
  const c = load('mara-vale');
  assert.equal(guessCaster(c.draft), null, 'half and third both fit');
  up(c, { caster: 'third' });
  const { pack, issues } = toPack(c, 8);
  assert.deepEqual(issues, []);
  assert.deepEqual([pack.ident.level, pack.core.prof, pack.hd[0][1], pack.core.hp_max, pack.cast.slots], [5, 3, 5, 49, [3]]);
  assert.equal(c.app.caster, 'third');
});

test('Bram 3 to 4 as a full caster', () => {
  const c = load('bram-thorn');
  up(c, { caster: 'full' });
  const { pack } = toPack(c, 2);
  assert.deepEqual([pack.hd, pack.core.hp_max, pack.cast.slots], [[[8, 4]], 31, [4, 3]]);
});

test('levels 1 to 20 for every type give a valid pack', () => {
  for (const type of CASTERS) {
    const c = load('mara-vale');
    c.draft.ident.level = 1;
    c.draft.hd = [[10, 1]];
    c.draft.cast.slots = c.draft.cast.slots.map(() => null);
    if (type === 'pact') c.draft.cast.pact = { ...pactFor(1) };
    while (canLevelUp(c)) {
      up(c, { caster: type });
      assert.deepEqual(toPack(c, 1).issues, [], `${type} ${c.draft.ident.level}`);
    }
    assert.equal(c.draft.ident.level, 20);
  }
  assert.deepEqual(slotsFor('full', 20), [4, 3, 3, 3, 3, 2, 2, 1, 1]);
  assert.deepEqual([slotsFor('half', 1), slotsFor('third', 2), slotsFor('half', 5)], [[], [], [4, 2]]);
  assert.deepEqual([pactFor(1), pactFor(4), pactFor(11), pactFor(17)], [{ level: 1, max: 1 }, { level: 2, max: 2 }, { level: 5, max: 3 }, { level: 5, max: 4 }]);
});

test('no guess without a level, and no hit die means no HP suggestion', () => {
  const c = load('bram-thorn');
  c.draft.hd = [];
  assert.deepEqual(planLevelUp(c, { caster: 'none' }).rows.map((r) => r.id), ['level', 'prof']);
  c.draft.ident.level = null;
  assert.equal(guessCaster(c.draft), null);
  assert.equal(canLevelUp(c), false);
});

test('typed values are shown unticked and left alone; two die sizes leave slots unticked', () => {
  const c = load('bram-thorn');
  c.app.auto.prof = false;
  c.draft.core.prof = 7;
  c.draft.hd = [[10, 1], [8, 2]];
  const plan = up(c, { caster: 'full', die: 8 });
  assert.equal(c.draft.core.prof, 7);
  assert.deepEqual(plan.rows.map((r) => [r.id, r.tick]), [['level', true], ['prof', false], ['hd', true], ['hp', true], ['slots', false]]);
  assert.deepEqual(c.draft.hd, [[10, 1], [8, 3]]);
});
