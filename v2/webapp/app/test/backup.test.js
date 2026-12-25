import test from 'node:test';
import assert from 'node:assert/strict';
import { fromPack, duplicateCharacter } from '../src/model/character.js';
import { exportJson, exportTkpack, parseImport, mergeCharacter, planImport, backupHint } from '../src/model/files.js';
import { MARA } from '../src/model/examples.js';
import { encodePack, decodePack } from '../src/core/pack.js';
import { noRadioNote } from '../src/link/support.js';
import { createMemoryStore } from '../src/model/store.js';

const utf8 = (s) => new TextEncoder().encode(s);
const mara = (rev) => {
  const bytes = encodePack({ ...MARA, rev });
  return fromPack(decodePack(bytes), bytes, 1);
};
const bram = () => {
  const c = duplicateCharacter(mara(1), { id: 'aaaaaaaaaaaaaaaa', now: 2 });
  c.draft.ident.name = 'Bram Thorn';
  return c;
};
const COPY = { id: 'bbbbbbbbbbbbbbbb', now: 9 };
const through = (c) => parseImport('b.turnkeep.json', utf8(exportJson([c])), 9).characters[0];

test('backup round trip: all characters and one, to a second device', () => {
  const all = [mara(3), bram()];
  const back = parseImport('b.turnkeep.json', utf8(exportJson(all)), 9).characters;
  assert.deepEqual(back.map((c) => [c.id, c.draft, c.published]), all.map((c) => [c.id, c.draft, c.published]));
  assert.equal(through(all[1]).draft.ident.name, 'Bram Thorn');
  assert.equal(exportJson(back), exportJson(all));
});

test('a bad file is refused whole, even when the first entry is good', () => {
  const good = JSON.parse(exportJson([mara(1), mara(2)]));
  good.characters[1].pack.core.hp_max = 0;
  assert.throws(() => parseImport('b.json', utf8(JSON.stringify(good))), /not a valid character/);
  assert.throws(() => parseImport('b.json', utf8(exportJson([mara(1)]).slice(0, 80))), /neither/);
  assert.throws(() => parseImport('b.json', utf8('{"format":"turnkeep-backup","version":1,"characters":[null]}')), /broken entry/);
});

test('merge: the higher revision wins in both directions', () => {
  const newer = mara(4);
  newer.draft.core.ac = 19;
  newer.published = exportTkpack({ ...newer, published: mara(4).published }).published;
  const up = mergeCharacter(mara(3), through(newer), COPY);
  assert.equal(up.action, 'updated');
  assert.equal(up.save.length, 2);
  assert.equal(up.save[0].draft.core.ac, 19);
  assert.equal(up.save[1].draft.ident.name, 'Mara Vale copy');
  assert.match(up.message, /replaced/);

  const down = mergeCharacter(newer, through(mara(3)), COPY);
  assert.equal(down.action, 'kept');
  assert.equal(down.save.length, 1);
  assert.equal(down.save[0].draft.core.ac, 19);
  assert.match(down.message, /was kept/);
});

test('merge: changes never sent on the losing side are kept as a copy', () => {
  const edited = mara(3);
  edited.draft.core.ac = 11;
  for (const r of [mergeCharacter(edited, mara(4), COPY), mergeCharacter(mara(4), through(edited), COPY)]) {
    assert.equal(r.save.length, 2);
    assert.equal(r.save[0].published.rev, 4);
    assert.equal(r.save[1].id, COPY.id);
    assert.equal(r.save[1].draft.core.ac, 11);
    assert.equal(r.save[1].draft.ident.name, 'Mara Vale copy');
    assert.equal(r.save[1].published, null);
  }
});

test('merge: equal revision is unchanged when identical and a question when not', () => {
  const same = mergeCharacter(mara(2), through(mara(2)), COPY);
  assert.equal(same.action, 'same');
  assert.deepEqual(same.save, []);
  const other = mara(2);
  other.draft.core.ac = 11;
  const ask = mergeCharacter(mara(2), through(other), COPY);
  assert.equal(ask.action, 'ask');
  assert.deepEqual(ask.save, []);
});

const plan = (stored, incoming, answer) => {
  let n = 0;
  return planImport(stored, incoming, { ask: async () => answer, newId: () => `cccccccccccccc${String(n++).padStart(2, '0')}`, now: 9 });
};
const tampered = (change) => {
  const file = JSON.parse(exportJson([mara(3)]));
  change(file.characters[0]);
  return utf8(JSON.stringify(file));
};

test('hostile text fields become blank, not numbers', () => {
  const unfinished = mara(1);
  unfinished.draft.core.hp_max = null;
  const file = JSON.parse(exportJson([unfinished]));
  const { draft } = file.characters[0];
  draft.ident.name = 5;
  draft.ident.cls = true;
  draft.res[0][1] = 7;
  draft.quick[0][2] = 8;
  draft.quick[0][3] = {};
  const [c] = parseImport('b.json', utf8(JSON.stringify(file))).characters;
  assert.deepEqual([c.draft.ident.name, c.draft.ident.cls, c.draft.res[0][1], c.draft.quick[0][2], c.draft.quick[0][3]],
    [null, null, null, null, null]);
  assert.equal(mergeCharacter(mara(1), c, COPY).action, 'ask');
});

test('a claimed revision must match the bytes beside it', () => {
  for (const change of [
    (e) => { e.published.rev = 1e15; },
    (e) => { e.published.rev = 999; },
    (e) => { e.published.hex = '00'; },
    (e) => { e.published = exportTkpack(bram()).published; },
    (e) => { e.published = 'x'; },
  ]) assert.throws(() => parseImport('b.json', tampered(change)), /broken entry/);
});

test('import: a replaced local character is kept, and the same file twice adds no second copy', async () => {
  const local = mara(4);
  local.draft.core.ac = 11;
  local.published = exportTkpack({ ...local, published: mara(3).published }).published;
  const incoming = through(mara(5));
  const first = await plan([local], [incoming]);
  assert.deepEqual(first.save.map((c) => [c.draft.core.ac, c.draft.ident.name]), [[incoming.draft.core.ac, 'Mara Vale'], [11, 'Mara Vale copy']]);

  const older = mara(2);
  older.draft.core.ac = 12;
  older.published = exportTkpack({ ...older, published: mara(1).published }).published;
  const once = await plan([mara(4)], [older]);
  assert.equal(once.save.length, 1, 'an older file with nothing unsent adds nothing');
  older.draft.core.ac = 13;
  const kept = await plan([mara(4)], [older]);
  assert.equal(kept.save.length, 2);
  const again = await plan(kept.save, [older]);
  assert.deepEqual(again.save.map((c) => c.id), [mara(4).id]);
  assert.match(again.told[0], /already saved as Mara Vale copy/);
});

test('import: the three answers to a tie, and nothing written while planning', async () => {
  const other = mara(2);
  other.draft.core.ac = 11;
  const local = mara(2);
  const acs = async (answer) => (await plan([local], [other], answer)).save.map((c) => c.draft.core.ac);
  assert.deepEqual(await acs('Use the file'), [11]);
  assert.deepEqual(await acs('Keep the one here'), []);
  assert.deepEqual(await acs(undefined), []);
  assert.deepEqual(await acs('Keep both'), [11]);
  assert.notEqual((await plan([local], [other], 'Keep both')).save[0].id, local.id);
});

test('import: the save is all or nothing', async () => {
  const store = createMemoryStore();
  await store.characters.put(mara(3));
  const bad = { ...bram(), broken: () => {} };
  await assert.rejects(store.characters.putAll([mara(4), bad]));
  assert.deepEqual((await store.characters.all()).map((c) => c.published.rev), [3]);
});

test('merge: the latest box reading is kept whichever side wins', () => {
  const local = mara(3);
  local.lastPlay = { play: {}, epoch: 1, readAt: 50 };
  assert.equal(mergeCharacter(local, mara(4), COPY).save[0].lastPlay.readAt, 50);
  const newer = mara(3);
  newer.lastPlay = { play: {}, epoch: 1, readAt: 60 };
  assert.equal(mergeCharacter(local, newer, COPY).save[0].lastPlay.readAt, 60);
});

test('last backup hint', () => {
  const day = 86_400_000;
  assert.match(backupHint(0, [mara(1)], day), /No backup/);
  assert.equal(backupHint(10, [mara(1)], 20), 'Last backup of all characters: less than a day ago.');
  assert.equal(backupHint(10, [{ updatedAt: 11 }], 10 + 3 * day), 'Last backup of all characters: 3 days ago. 1 changed or added since.');
});

test('browsers without a radio are told what to use', () => {
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 };
  const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };
  for (const nav of [iphone, ipad]) assert.match(noRadioNote(nav, false, false), /iPhone and iPad cannot send.*Back up all/);
  const firefox = { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/130.0', maxTouchPoints: 0 };
  assert.match(noRadioNote(firefox, false, false), /Chrome or Edge/);
  assert.match(noRadioNote(firefox, false, true), /USB cable/);
  assert.equal(noRadioNote(firefox, true, true), null);
});

const entry = (at) => ({ at, damage: at, healed: 0, lowest: 1, down: 0, short_rests: 0, long_rests: 0, hp_end: 1, lost: false });

test('equal revisions: newer summaries in a file are saved when both histories are full', () => {
  const here = { ...mara(2), sessions: Array.from({ length: 20 }, (_, i) => entry(i + 1)) };
  const file = { ...mara(2), sessions: Array.from({ length: 20 }, (_, i) => entry(i + 6)) };
  const out = mergeCharacter(here, through(file), COPY);
  assert.equal(out.action, 'same');
  assert.equal(out.save[0]?.sessions.at(-1).at, 25);
  assert.deepEqual(mergeCharacter(here, through(here), COPY).save, []);
});

test('equal revisions: a "remove the portrait" mark in a file is saved', () => {
  const out = mergeCharacter(mara(2), through({ ...mara(2), portraitRemoved: true }), COPY);
  assert.equal(out.save[0]?.portraitRemoved, true);
});
