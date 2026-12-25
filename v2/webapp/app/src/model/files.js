// @ts-check
// File export, import and the hand-off link. Parsing never changes anything; the caller saves afterwards.
import { toBase64Url, fromBase64Url, toHex, fromHex, equal, PackError } from '../core/bytes.js';
import { encodePack, decodePack, encodePlay, decodePlay, TOP, IDENT, RULES, CORE, CAST } from '../core/pack.js';
import { portraitPixels } from '../core/portrait.js';
import { shapedSessions } from './session.js';
import { CASTERS } from './levelup.js';
import { newCharacter, blankDraft, blankApp, toPack, mintPack, fromPack, duplicateCharacter, replaceCharacter } from './character.js';

const FORMAT = 'turnkeep-backup';

/** @param {any[]} chars */
export function exportJson(chars) {
  const characters = chars.map((c) => {
    const { pack, issues } = toPack(c, c.published?.rev || 1);
    // The draft keeps what was typed; the pack holds what the box would get.
    const body = issues.length ? { cid: c.id, draft: c.draft } : { pack, draft: c.draft };
    return { ...body, app: c.app, published: c.published, maxRev: c.maxRev, lastPlay: c.lastPlay ?? undefined,
      portrait: c.portrait, portraitRemoved: c.portraitRemoved || undefined, sessions: c.sessions };
  });
  return JSON.stringify({ format: FORMAT, version: 1, characters }, null, 2) + '\n';
}

/** Raw PACK bytes. The caller saves `published`. */
export function exportTkpack(c) {
  const { bytes, published } = mintPack(c);
  return { bytes, published };
}

/** Fill a blank of the right shape from untrusted JSON, keeping only values of a matching kind. */
function shaped(/** @type {any} */ blank, /** @type {any} */ value) {
  const scalar = (/** @type {any} */ v) => (typeof v === 'number' || typeof v === 'string' ? v : null);
  if (Array.isArray(blank)) {
    if (blank.length) return blank.map((b, i) => shaped(b, value?.[i]));
    return Array.isArray(value) ? value.filter(Array.isArray).slice(0, 12).map((row) => row.map(scalar)) : [];
  }
  if (blank && typeof blank === 'object') {
    return Object.fromEntries(Object.entries(blank).map(([k, b]) => [k, shaped(b, value?.[k])]));
  }
  if (typeof blank === 'boolean') return typeof value === 'boolean' ? value : blank;
  return value === undefined ? blank : scalar(value);
}

function shapedDraft(/** @type {any} */ draft) {
  const blank = blankDraft();
  const out = shaped(blank, draft);
  const pact = draft?.cast?.pact;
  out.cast.pact = pact ? shaped({ level: null, max: null }, pact) : null;
  // Text fields hold text or nothing: the screens sort, cut and clean them as strings.
  const textOnly = (/** @type {any} */ obj, /** @type {(string|number)[]} */ keys) => {
    for (const k of keys) if (obj[k] !== undefined && typeof obj[k] !== 'string') obj[k] = null;
  };
  textOnly(out.ident, ['name', 'ancestry', 'cls']);
  for (const row of out.res) textOnly(row, [1]);
  for (const row of out.quick) textOnly(row, [2, 3]);
  return out;
}

/** Missing or bad keys keep the values in base; an id counter never falls back onto a used id. */
function shapedApp(/** @type {any} */ app, /** @type {any} */ base, /** @type {any} */ draft) {
  const out = shaped(base, app);
  if (![null, 0, 1, 2, 3, 4, 5].includes(out.castAbility)) out.castAbility = base.castAbility;
  if (!CASTERS.includes(out.caster)) out.caster = null;
  for (const [key, rows] of /** @type {const} */ ([['nextResId', draft.res], ['nextQuickId', draft.quick]])) {
    const floor = 1 + Math.max(0, ...rows.map((e) => (Number.isInteger(e[0]) ? e[0] : 0)));
    out[key] = Math.max(Number.isInteger(out[key]) && out[key] >= 1 ? out[key] : base[key], floor);
  }
  return out;
}

function shapedLastPlay(/** @type {any} */ last, /** @type {any} */ pack) {
  if (!last || !Number.isInteger(last.epoch) || !Number.isFinite(last.readAt)) return null;
  try {
    return { play: decodePlay(encodePlay(last.play), pack), epoch: last.epoch, readAt: last.readAt };
  } catch {
    return null;
  }
}

/** The claimed revision decides who wins a merge, so the bytes beside it must be that character at that revision. */
function shapedPublished(/** @type {any} */ p, /** @type {string} */ cid) {
  if (p === null || p === undefined) return null;
  if (typeof p.hex === 'string' && /^([0-9a-f]{2})+$/.test(p.hex)) {
    try {
      const pack = decodePack(fromHex(p.hex));
      if (pack.cid === cid && pack.rev === p.rev) return { rev: p.rev, hex: p.hex };
    } catch (e) {
      if (!(e instanceof PackError)) throw e;
    }
  }
  throw new Error('The backup file has a broken entry.');
}

function refused(/** @type {any} */ e) {
  if (!(e instanceof PackError)) throw e;
  if (e.code === 'E_PACK_VERSION') return new Error('This file is from a different character format version.');
  return new Error(`This file is not a valid character (${e.code} ${e.detail}).`);
}

/** Unknown fields are dropped; say which. */
function unknownNotes(/** @type {any} */ json) {
  const extra = [];
  const check = (/** @type {any} */ obj, /** @type {string[]} */ names, /** @type {string} */ where) => {
    if (obj && typeof obj === 'object') for (const k of Object.keys(obj)) if (!names.includes(k)) extra.push(where + k);
  };
  check(json, TOP, '');
  check(json.ident, IDENT, 'ident.');
  check(json.rules, RULES, 'rules.');
  check(json.core, CORE, 'core.');
  check(json.cast, CAST, 'cast.');
  return extra.length ? [`Fields this app does not know were left out: ${extra.join(', ')}`] : [];
}

function fromCanonical(/** @type {any} */ json, /** @type {number} */ now) {
  try {
    const bytes = encodePack(json);
    return fromPack(decodePack(bytes), bytes, now);
  } catch (e) {
    throw refused(e);
  }
}

function fromEntry(/** @type {any} */ entry, /** @type {number} */ now, /** @type {string[]} */ notes) {
  if (!entry || typeof entry !== 'object') throw new Error('The backup file has a broken entry.');
  let c;
  if (entry.pack) c = fromCanonical(entry.pack, now);
  else {
    if (typeof entry.cid !== 'string' || !/^[0-9a-f]{16}$/.test(entry.cid) || !entry.draft) {
      throw new Error('The backup file has a broken entry.');
    }
    c = newCharacter({ id: entry.cid, now });
    c.draft = shapedDraft(entry.draft);
  }
  c.app = shapedApp(entry.app, c.app, c.draft);
  if (entry.pack) {
    // Typed text is taken back only if it still produces exactly the pack in the file.
    if (entry.draft) {
      const typed = { ...c, draft: shapedDraft(entry.draft) };
      typed.app = shapedApp(entry.app, c.app, typed.draft);
      const built = toPack(typed, entry.pack.rev);
      if (!built.issues.length && equal(encodePack(built.pack), encodePack(entry.pack))) c = typed;
    }
    c.lastPlay = shapedLastPlay(entry.lastPlay, decodePack(encodePack(entry.pack)));
  }
  c.published = shapedPublished(entry.published, c.id);
  if (entry.portrait !== undefined) {
    if (portraitPixels(entry.portrait)) c.portrait = entry.portrait;
    else notes.push(`The portrait of ${c.draft.ident.name || 'a character'} was not usable and was left out.`);
  } else if (entry.portraitRemoved === true) c.portraitRemoved = true;
  const sessions = shapedSessions(entry.sessions);
  if (sessions.length) c.sessions = sessions;
  if (Number.isInteger(entry.maxRev) && entry.maxRev >= 1 && entry.maxRev <= 0xffffffff) c.maxRev = entry.maxRev;
  return c;
}

/**
 * @param {string} name file name @param {Uint8Array} u8 @param {number} [now]
 * @returns {{characters:any[], notes:string[]}}
 */
export function parseImport(name, u8, now = 0) {
  if (u8.length > 8_000_000) throw new Error('That file is too large to be a Turnkeep file.');
  if (/\.tkpack$/i.test(name) || (u8.length && u8[0] >> 5 === 5)) {
    try {
      return { characters: [fromPack(decodePack(u8), u8, now)], notes: [] };
    } catch (e) {
      throw refused(e);
    }
  }
  let json;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u8));
  } catch {
    throw new Error('That file is neither a Turnkeep backup nor a character.');
  }
  if (json?.format === FORMAT) {
    if (json.version !== 1 || !Array.isArray(json.characters)) throw new Error('This backup is from a newer version of the app.');
    /** @type {string[]} */
    const notes = [];
    return { characters: json.characters.map((e) => fromEntry(e, now, notes)), notes };
  }
  if (json && Array.isArray(json.v) && json.cid) return { characters: [fromCanonical(json, now)], notes: unknownNotes(json) };
  throw new Error('That file is neither a Turnkeep backup nor a character. Version 1 character files are not supported yet.');
}

const contents = (/** @type {any} */ c) => JSON.stringify([c.draft, c.app.auto, c.app.castAbility]);

/** Typed changes that were never sent or exported, so no revision number covers them. */
function hasUnsent(/** @type {any} */ c) {
  if (!c.published) return true;
  const { pack, issues } = toPack(c, c.published.rev);
  return issues.length > 0 || toHex(encodePack(pack)) !== c.published.hex;
}

/**
 * An imported character with the id of one already here. The higher revision wins. A local character
 * that the file replaces is always kept as a copy when it differs: a revision counts sends, not how
 * recent an edit is. A losing file is copied only if it holds changes that were never sent.
 * On equal revisions with different contents there is no winner and the player must choose.
 * @param {any} existing @param {any} incoming @param {{id:string, now:number}} copyAs id for the copy, if one is needed
 * @param {any[]} [stored] everything stored, so the same copy is not made twice
 * @returns {{action:'updated'|'kept'|'same'|'ask', save:any[], message:string}}
 */
export function mergeCharacter(existing, incoming, copyAs, stored = []) {
  const name = existing.draft.ident.name || 'Unnamed character';
  const here = existing.published?.rev || 0;
  const file = incoming.published?.rev || 0;
  const same = contents(existing) === contents(incoming);
  const rev = (/** @type {number} */ n) => (n ? `revision ${n}` : 'never sent');
  if (here === file) {
    if (!same) return { action: 'ask', save: [], message: `${name} is here and in the file with the same revision (${rev(here)}) but different contents.` };
    // Nothing to change except the highest revision and the latest box reading either side has seen.
    const merged = replaceCharacter(incoming, existing);
    const news = (merged.maxRev || 0) > Math.max(here, existing.maxRev || 0) || merged.lastPlay !== existing.lastPlay
      || merged.portrait !== existing.portrait || merged.portraitRemoved !== existing.portraitRemoved
      // A full history keeps its length when newer entries push older ones out.
      || JSON.stringify(merged.sessions) !== JSON.stringify(existing.sessions);
    return { action: 'same', save: news ? [merged] : [], message: `${name} was already up to date.` };
  }
  const fileWins = file > here;
  const [winner, loser] = fileWins ? [incoming, existing] : [existing, incoming];
  const save = [replaceCharacter(loser, winner)];
  let message = fileWins
    ? `${name}: the file is newer (revision ${file}, here ${rev(here)}), so it replaced the one here.`
    : `${name}: the one here is newer (revision ${here}, file ${rev(file)}), so it was kept.`;
  if (!same && (fileWins || hasUnsent(loser))) {
    const copy = duplicateCharacter(loser, copyAs);
    copy.draft.ident.name = `${(loser.draft.ident.name || name).slice(0, 15)} copy`;
    const already = stored.some((c) => c.id !== existing.id && contents(c) === contents(copy));
    if (!already) save.push(copy);
    message += ` The ${fileWins ? 'one that was here' : "file's version"} is ${already ? 'already ' : ''}saved as ${copy.draft.ident.name}.`;
  }
  return { action: fileWins ? 'updated' : 'kept', save, message };
}

/**
 * Everything an import would write, worked out before anything is written so that it can be saved at once.
 * @param {any[]} stored @param {any[]} incoming
 * @param {{ask:(message:string, choices:string[])=>Promise<any>, newId:()=>string, now:number}} opts
 * @returns {Promise<{save:any[], added:number, told:string[]}>}
 */
export async function planImport(stored, incoming, { ask, newId, now }) {
  const all = new Map(stored.map((c) => [c.id, c]));
  const changed = new Set();
  const put = (/** @type {any} */ c) => { all.set(c.id, c); changed.add(c.id); };
  let added = 0;
  const told = [];
  for (const c of incoming) {
    const existing = all.get(c.id);
    if (!existing) {
      put(c);
      added++;
      continue;
    }
    const merge = mergeCharacter(existing, c, { id: newId(), now }, [...all.values()]);
    if (merge.action !== 'ask') {
      merge.save.forEach(put);
      told.push(merge.message);
      continue;
    }
    const name = existing.draft.ident.name || 'Unnamed character';
    const choice = await ask(merge.message, ['Use the file', 'Keep the one here', 'Keep both']);
    if (choice === 'Use the file') {
      put(replaceCharacter(existing, c));
      told.push(`${name}: replaced by the file.`);
    } else if (choice === 'Keep both') {
      put(duplicateCharacter(c, { id: newId(), now }));
      told.push(`${name}: both kept.`);
    } else told.push(`${name}: kept the one here.`);
  }
  return { save: [...changed].map((id) => all.get(id)), added, told };
}

/** The "last backup" line. A backup counts when "Back up all" was tapped. */
export function backupHint(/** @type {number} */ last, /** @type {any[]} */ chars, /** @type {number} */ now) {
  if (!last) return 'No backup made yet. Characters exist only in this browser.';
  const days = Math.max(0, Math.floor((now - last) / 86_400_000));
  const when = days === 0 ? 'less than a day ago' : days === 1 ? '1 day ago' : `${days} days ago`;
  const changed = chars.filter((c) => c.updatedAt > last).length;
  return `Last backup of all characters: ${when}.${changed ? ` ${changed} changed or added since.` : ''}`;
}

export const handoffHash = (/** @type {Uint8Array} */ bytes) => '#pack=' + toBase64Url(bytes);

/** @param {string} hash @returns {Uint8Array|null} */
export function parseHandoff(hash) {
  const m = /^#pack=([A-Za-z0-9_-]{1,6000})$/.exec(hash);
  if (!m) return null;
  try {
    return fromBase64Url(m[1]);
  } catch {
    return null;
  }
}
