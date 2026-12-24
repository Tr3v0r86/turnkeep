import test from 'node:test';
import assert from 'node:assert/strict';
import { newCharacter, duplicateCharacter, toPack, mintPack, fromPack, addResource, addQuick, Unfinished } from '../src/model/character.js';
import { derive } from '../src/model/derive.js';
import { exportJson, exportTkpack, parseImport, handoffHash, parseHandoff } from '../src/model/files.js';
import { MARA } from '../src/model/examples.js';
import { encodePack, decodePack } from '../src/core/pack.js';
import { toHex } from '../src/core/bytes.js';
import { bytes, json } from './scripted.js';

const mara = bytes('packs/mara-vale.cbor');
const utf8 = (s) => new TextEncoder().encode(s);
const simple = () => {
  const c = newCharacter({ id: '0011223344556677', now: 1 });
  c.draft.ident.name = 'Test One';
  c.draft.core.hp_max = 10;
  return c;
};

test('mint: first is 1, same bytes reuse the revision, changes and a newer box raise it', () => {
  const c = simple();
  const a = mintPack(c);
  assert.equal(a.rev, 1);
  c.published = a.published;
  assert.deepEqual(mintPack(c).bytes, a.bytes);
  assert.equal(mintPack(c, 1).rev, 1);
  assert.equal(mintPack(c, 5).rev, 6);
  c.draft.core.ac = 12;
  assert.equal(mintPack(c).rev, 2);
  assert.equal(mintPack(c, 9).rev, 10);
  assert.equal(c.published.rev, 1, 'mint does not change the character');
});

test('blanks are omitted, never zero', () => {
  const { pack, issues } = toPack(simple(), 1);
  assert.deepEqual(issues, []);
  assert.deepEqual(Object.keys(pack), ['v', 'cid', 'rev', 'ident', 'rules', 'core']);
  assert.deepEqual(pack.core, { hp_max: 10 });
  assert.equal(Object.keys(pack.rules).length, 7);
});

test('derivation and override', () => {
  const c = simple();
  c.draft.ident.level = 5;
  c.draft.abil = [10, 15, 12, 18, 9, 8];
  c.draft.save_prof = 0b001000;
  c.app.castAbility = 3;
  const d = derive(c.draft, c.app);
  assert.deepEqual([d.core.prof, d.core.init, d.core.pp, d.core.hd_mod, d.cast.dc, d.cast.atk], [3, 2, 9, 1, 15, 7]);
  assert.deepEqual(d.saves, [0, 2, 1, 7, -1, -1]);
  c.app.auto.dc = false;
  c.draft.cast.dc = 17;
  assert.equal(derive(c.draft, c.app).cast.dc, 17);
  c.draft.ident.level = null;
  assert.equal(derive(c.draft, c.app).core.prof, null);
});

test('resource and quick ids are stable, never reused and stop at 250', () => {
  const c = simple();
  assert.equal(addResource(c)[0], 1);
  assert.equal(addResource(c)[0], 2);
  c.draft.res.pop();
  assert.equal(addResource(c)[0], 3);
  assert.equal(addQuick(c)[0], 1);
  c.app.nextResId = 251;
  assert.equal(addResource(c), null);
});

test('invalid fields are named', () => {
  const c = newCharacter({ id: '0011223344556677', now: 0 });
  c.draft.abil[0] = 40;
  addResource(c);
  c.draft.hd = [[10, 2], [10, 3]];
  const paths = toPack(c, 1).issues.map((i) => i.path);
  for (const p of ['ident.name', 'core.hp_max', 'abil.0', 'abil.1', 'res.0.label', 'res.0.max', 'hd.1.die']) assert.ok(paths.includes(p), p);
  assert.throws(() => mintPack(c), Unfinished);
});

test('imported Mara exports the golden bytes', () => {
  const c = fromPack(decodePack(mara), mara, 0);
  assert.equal(c.app.castAbility, 3);
  const minted = mintPack(c);
  assert.equal(toHex(minted.bytes), toHex(mara));
  assert.equal(minted.rev, 7);
  c.published = null;
  assert.equal(toHex(encodePack(toPack(c, 7).pack)), toHex(mara), 'from the fields alone');
  assert.equal(toHex(exportTkpack(fromPack(MARA, mara, 0)).bytes), toHex(mara));
});

test('Mara typed by hand, field by field, gives the golden bytes', () => {
  const c = newCharacter({ id: MARA.cid, now: 0 });
  const d = c.draft;
  Object.assign(d.ident, MARA.ident);
  Object.assign(d.rules, MARA.rules);
  Object.assign(d.core, { hp_max: 40, ac: 18, speed: 30 });
  d.abil = MARA.abil.slice();
  d.save_prof = 5;
  c.app.castAbility = 3;
  d.cast.slots[0] = 3;
  c.app.auto.pp = false;
  d.core.pp = 13; // proficient in Perception: typed, not derived
  for (const r of MARA.res) Object.assign(addResource(c), r);
  d.hd = [[10, 4]];
  for (const q of MARA.quick) Object.assign(addQuick(c), [q[0], q[1], q[2], q[3], 0]);
  const { pack, issues } = toPack(c, 7);
  assert.deepEqual(issues, []);
  assert.equal(toHex(encodePack(pack)), toHex(mara));
});

test('duplicate is a new, unpublished character', () => {
  const c = fromPack(MARA, mara, 0);
  const d = duplicateCharacter(c, { id: 'ffffffffffffffff', now: 5 });
  assert.equal(d.published, null);
  assert.equal(mintPack(d).rev, 1);
  d.draft.ident.name = 'Other';
  assert.equal(c.draft.ident.name, 'Mara Vale');
});

test('backup round trip, finished and unfinished', () => {
  const a = fromPack(MARA, mara, 0);
  a.draft.core.hp_max = 44; // edited since published
  const b = newCharacter({ id: '8899aabbccddeeff', now: 0 });
  addResource(b);
  b.draft.cast.pact = { level: 2, max: null };
  const { characters, notes } = parseImport('x.turnkeep.json', utf8(exportJson([a, b])));
  assert.deepEqual(notes, []);
  assert.deepEqual(characters.map((c) => c.id), [a.id, b.id]);
  for (const [i, original] of [a, b].entries()) {
    assert.deepEqual(characters[i].draft, original.draft);
    assert.deepEqual(characters[i].app, original.app);
    assert.deepEqual(characters[i].published, original.published);
  }
});

test('other imports: tkpack, canonical JSON with unknown fields, hand-off link', () => {
  assert.equal(parseImport('a.tkpack', mara).characters[0].draft.ident.name, 'Mara Vale');
  const src = { ...json('packs/mara-vale.json'), pet: 'cat' };
  const got = parseImport('mara.json', utf8(JSON.stringify(src)));
  assert.match(got.notes[0], /pet/);
  assert.equal(toHex(mintPack(got.characters[0]).bytes), toHex(mara));
  const hash = handoffHash(mara);
  assert.deepEqual(parseHandoff(hash), mara);
  assert.equal(parseHandoff('#pack=***'), null);
  assert.equal(parseHandoff('#/about'), null);
});

test('bad imports throw and give nothing', () => {
  const good = json('packs/mara-vale.json');
  const bad = [
    ['x.json', utf8('not json')],
    ['x.json', utf8('{"name":"v1 file"}')],
    ['x.tkpack', mara.slice(0, 100)],
    ['x.json', utf8(JSON.stringify({ ...good, core: { hp_max: 0 } }))],
    ['x.json', utf8(JSON.stringify({ ...good, v: [3, 0] }))],
    ['x.json', utf8(JSON.stringify({ ...good, ident: null }))],
    ['x.json', utf8(JSON.stringify({ format: 'turnkeep-backup', version: 2, characters: [] }))],
    ['x.json', utf8(JSON.stringify({ format: 'turnkeep-backup', version: 1, characters: [{ pack: good }, { cid: 'zz', draft: {} }] }))],
  ];
  for (const [name, b] of bad) assert.throws(() => parseImport(name, b), Error, new TextDecoder().decode(b).slice(0, 60));
});
