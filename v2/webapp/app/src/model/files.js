// @ts-check
// File export, import and the hand-off link. Parsing never changes anything; the caller saves afterwards.
import { toBase64Url, fromBase64Url, equal, PackError } from '../core/bytes.js';
import { encodePack, decodePack, encodePlay, decodePlay, TOP, IDENT, RULES, CORE, CAST } from '../core/pack.js';
import { newCharacter, blankDraft, blankApp, toPack, mintPack, fromPack } from './character.js';

const FORMAT = 'turnkeep-backup';

/** @param {any[]} chars */
export function exportJson(chars) {
  const characters = chars.map((c) => {
    const { pack, issues } = toPack(c, c.published?.rev || 1);
    // The draft keeps what was typed; the pack holds what the box would get.
    const body = issues.length ? { cid: c.id, draft: c.draft } : { pack, draft: c.draft };
    return { ...body, app: c.app, published: c.published, maxRev: c.maxRev, lastPlay: c.lastPlay ?? undefined };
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
  return out;
}

/** Missing or bad keys keep the values in base; an id counter never falls back onto a used id. */
function shapedApp(/** @type {any} */ app, /** @type {any} */ base, /** @type {any} */ draft) {
  const out = shaped(base, app);
  if (![null, 0, 1, 2, 3, 4, 5].includes(out.castAbility)) out.castAbility = base.castAbility;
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

const shapedPublished = (/** @type {any} */ p) =>
  (p && Number.isInteger(p.rev) && p.rev >= 1 && typeof p.hex === 'string' && /^([0-9a-f]{2})+$/.test(p.hex) ? { rev: p.rev, hex: p.hex } : null);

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

function fromEntry(/** @type {any} */ entry, /** @type {number} */ now) {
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
  c.published = shapedPublished(entry.published);
  if (Number.isInteger(entry.maxRev) && entry.maxRev >= 1 && entry.maxRev <= 0xffffffff) c.maxRev = entry.maxRev;
  return c;
}

/**
 * @param {string} name file name @param {Uint8Array} u8 @param {number} [now]
 * @returns {{characters:any[], notes:string[]}}
 */
export function parseImport(name, u8, now = 0) {
  if (u8.length > 2_000_000) throw new Error('That file is too large to be a Turnkeep file.');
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
    return { characters: json.characters.map((e) => fromEntry(e, now)), notes: [] };
  }
  if (json && Array.isArray(json.v) && json.cid) return { characters: [fromCanonical(json, now)], notes: unknownNotes(json) };
  throw new Error('That file is neither a Turnkeep backup nor a character. Version 1 character files are not supported yet.');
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
