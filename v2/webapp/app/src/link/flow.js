// @ts-check
// Whole journeys over a Client: push, read back, roll back. Storage and questions are injected.
import { decodePack, decodePlay } from '../core/pack.js';
import { toHex } from '../core/bytes.js';
import { E } from '../core/frames.js';
import { crc32 } from '../core/crc32.js';
import { decodeLog, summarise } from '../core/log.js';
import { encodePortrait, portraitPixels } from '../core/portrait.js';
import { keyFor, tagFor, normalise } from '../core/party.js';
import { addSession } from '../model/session.js';
import { mintPack } from '../model/character.js';
import { realClock } from './client.js';
import { DeviceError, LinkLost, ReplyTimeout, Cancelled, ProtocolMismatch, InputError, isOldBox, OLD_BOX } from './errors.js';

/** @typedef {{slots:number, cid:string, rev:number, seq:number}} Stat */

/**
 * sheetRev is the revision of the sheet held here. A box above it holds a newer sheet, whatever was remembered.
 * @param {{stat:Stat, cid:string, remembered:any, sheetRev?:number}} args
 */
export function decide({ stat, cid, remembered, sheetRev }) {
  if (!(stat.slots & 1)) return { expectRev: 0, question: null };
  const ask = (/** @type {string} */ kind, lastSeen = /** @type {number|null} */ (null)) =>
    ({ expectRev: stat.rev, question: { kind, boxRev: stat.rev, lastSeen } });
  if (stat.cid !== cid) return ask('other_character');
  if (sheetRev !== undefined && stat.rev > sheetRev) return ask('newer_sheet', sheetRev);
  // A record may hold only a log position: the sheet on the box was then never seen.
  if (remembered?.rev === undefined) return ask('unseen_sheet');
  if (remembered.rev !== stat.rev) return ask('rev_moved', remembered.rev);
  return { expectRev: stat.rev, question: null };
}

const sleep = (/** @type {any} */ clock, /** @type {number} */ ms) => new Promise((r) => clock.setTimeout(() => r(undefined), ms));
const checkSignal = (/** @type {any} */ signal) => {
  if (signal?.aborted) throw new Cancelled('discard');
};

/** HELLO and STAT; if the window is closed, repeat HELLO every second until it opens. */
async function helloOpen({ client, onEvent, clock, signal }) {
  let ack = await client.hello();
  let stat = await client.stat();
  if (!ack.link) {
    onEvent({ type: 'window_closed' });
    while (!ack.link) {
      await sleep(clock, 1000);
      checkSignal(signal);
      ack = await client.hello();
    }
    stat = await client.stat();
  }
  onEvent({ type: 'connected', stat, epoch: client.epoch, firmware: Array.from(ack.firmware) });
  return stat;
}

async function hangUp(/** @type {any} */ client, bye = true) {
  try { if (bye) await client.bye(); } catch { /* the link may already be gone */ }
  try { await client.close(); } catch { /* same */ }
}

/** SETUP ask. Null means a box from before this feature; the session goes on. */
async function askSetup(/** @type {any} */ client) {
  try {
    return await client.setup(0);
  } catch (e) {
    if (isOldBox(e)) return null;
    throw e;
  }
}

/**
 * Read the session log and add what is new to the character it belongs to, if it is stored here.
 * The position is remembered only after the summary is saved.
 * @returns {Promise<any>} the character record that was saved, or null
 */
async function syncLog({ client, boxes, setup, stat, load, save, clock }) {
  if (!(setup && setup.features & 2 && stat.slots & 1)) return null;
  const log = decodeLog((await client.getObject(5)).bytes);
  if (!log) return null;
  const mine = await load(log.cid);
  if (!mine) return null;
  const epoch = client.epoch;
  const summary = summarise(log, (await boxes.get(epoch, log.cid))?.logNext ?? null);
  let saved = null;
  if (summary) {
    saved = addSession(mine, summary, clock.now());
    await save(saved);
  }
  // A box that has never logged anything needs no record.
  if (log.next) await boxes.put({ epoch, cid: log.cid, logNext: log.next });
  return saved;
}

/**
 * STAT on the link still open, or on a new one, to find out what a lost reply did. Null if the box is out of reach.
 * @returns {Promise<Stat|null>}
 */
async function learn({ client, clock, signal }) {
  if (!client.closed) {
    try { return await client.stat(); } catch { /* try a fresh link */ }
  }
  for (const ms of [500, 1000, 2000]) {
    if (signal?.aborted) break;
    await sleep(clock, ms);
    try {
      await hangUp(client, false);
      await client.open();
      await client.hello();
      return await client.stat();
    } catch (e) {
      if (e instanceof Cancelled) break;
    }
  }
  return null;
}

/**
 * What a read says about the character held here. The box counts as "seen" only if its bytes are the ones
 * this browser last published: reading a newer sheet must not switch off the question before a push.
 */
async function noteRead({ boxes, getCharacter, saveCharacter, epoch, pack, packBytes, seq }) {
  const mine = await getCharacter?.(pack.cid);
  if (!mine) return;
  if (mine.published?.hex === toHex(packBytes)) await boxes.put({ epoch, cid: pack.cid, rev: pack.rev, seq });
  if (pack.rev > Math.max(mine.published?.rev || 0, mine.maxRev || 0)) await saveCharacter?.({ ...mine, maxRev: pack.rev });
}

/**
 * @param {{client:any, character:any, saveCharacter:(c:any)=>any, boxes:{get(e:number,c:string):any, put(r:any):any},
 *   getCharacter?:(id:string)=>any, reset?:boolean, confirm:(q:any)=>any, onEvent?:(e:any)=>void, clock?:any, signal?:{aborted:boolean}}} args
 */
export async function pushCharacter({ client, character, saveCharacter, getCharacter, boxes, reset = false, confirm, onEvent = () => {}, clock = realClock, signal }) {
  const cid = character.id;
  let pack;
  /** @type {any} */
  let minted;
  let current = character;
  const ctx = { client, onEvent, clock, signal };
  // True while the last step was sent and nothing has yet shown what the box did with it.
  let unknown = false;
  const lookUp = async () => decide({
    stat, cid, remembered: await boxes.get(client.epoch, cid),
    // The revision before this journey: one minted here but not yet on the box does not count.
    sheetRev: character.published?.rev || 0,
  });
  /** @type {any} the last STAT before the push */
  let stat;

  // moved: someone else changed the sheet on the box, so go strictly above its revision (protocol 3.2).
  const mint = async (/** @type {Stat} */ stat, moved = false) => {
    const boxRev = stat.slots & 1 && stat.cid === cid ? stat.rev : 0;
    const above = moved && current.published && boxRev >= current.published.rev;
    minted = mintPack(above ? { ...current, published: null } : current, boxRev);
    pack = decodePack(minted.bytes);
    current = { ...current, published: minted.published };
    await saveCharacter(current);
  };
  const ask = async (/** @type {any} */ question) => {
    if (await confirm(question)) return;
    await hangUp(client);
    throw new Cancelled('discard');
  };

  try {
    onEvent({ type: 'opening' });
    checkSignal(signal);
    await client.open();
    checkSignal(signal);
    stat = await helloOpen(ctx);

    let reconnects = 0;
    let retried = false;
    let conflicts = 0;
    let dropped = null;
    /** @type {string[]} things that did not work but do not spoil the send */
    const notes = [];
    let session = null;
    let sessionName = '';
    /** @type {any} undefined: not learnt, null: an old box */
    let setup;
    // A link lost under the first read leaves it due: it is tried once more after reconnecting, before any send.
    let logDue = true;
    let logRetried = false;
    const readLog = async () => {
      try {
        setup = await askSetup(client);
        const logged = await syncLog({
          client, boxes, setup, stat, clock, save: saveCharacter,
          load: (/** @type {string} */ id) => (id === cid ? current : getCharacter?.(id)),
        });
        logDue = false;
        if (logged) {
          session = logged.sessions.at(-1);
          sessionName = logged.draft.ident.name;
          if (logged.id === cid) current = logged;
        }
      } catch (e) {
        if (e instanceof Cancelled) throw e;
        const lostLink = e instanceof LinkLost || e instanceof ReplyTimeout;
        if (lostLink) dropped = e;
        if (!lostLink || logRetried) {
          logDue = false;
          notes.push('The session log could not be read.');
        }
      }
    };
    await readLog();

    let plan = await lookUp();
    if (plan.question) await ask(plan.question);
    await mint(stat, plan.question?.kind === 'rev_moved' || plan.question?.kind === 'newer_sheet');

    /** @type {any} */
    let result;
    // After a lost last reply. Only a revision that moved to ours proves the push landed: seq also rises
    // when the box commits a pending number. Same revision as before: push again (identical bytes are a no-op).
    const settle = (/** @type {Stat} */ now) => {
      if (!(now.slots & 1) || now.cid !== cid || now.rev !== minted.rev) unknown = false;
      else if (!(stat.slots & 1) || stat.cid !== cid || stat.rev !== minted.rev) {
        unknown = false;
        result = { rev: now.rev, seq: now.seq, unchanged: false };
      }
    };
    while (!result) {
      checkSignal(signal);
      if (dropped) {
        if (++reconnects > 3) throw dropped;
        onEvent({ type: 'reconnecting', attempt: reconnects });
        await sleep(clock, [500, 1000, 2000][reconnects - 1]);
        checkSignal(signal);
        try {
          await hangUp(client, false);
          await client.open();
          const ack = await client.hello();
          const now = await client.stat();
          if (unknown) settle(now);
          dropped = null;
          if (logDue) {
            if (!ack.link) await helloOpen(ctx);
            logRetried = true;
            await readLog();
          }
        } catch (e) {
          if (!(e instanceof LinkLost || e instanceof ReplyTimeout)) throw e;
          dropped = e;
        }
        continue;
      }
      try {
        onEvent({ type: 'sending', offset: 0, total: minted.bytes.length });
        result = await client.push({
          object: 1,
          flags: reset ? 1 : 0,
          bytes: minted.bytes,
          expectRev: plan.expectRev,
          onProgress: (offset, total) => onEvent({ type: 'sending', offset, total }),
          onPrompt: (reasons, seconds) => onEvent({ type: 'prompt', reasons, seconds }),
        });
      } catch (e) {
        if (e instanceof LinkLost || e instanceof ReplyTimeout) {
          unknown = unknown || e.commitSent;
          dropped = e;
          // A silent COMMIT on a live link: ask before dropping it (protocol 3.9).
          if (e.commitSent && !client.closed && !signal?.aborted) {
            try {
              settle(await client.stat());
              if (result) dropped = null;
            } catch { /* the link is gone after all: reconnect */ }
          }
        } else if (e instanceof DeviceError && e.code === E.E_REV_CONFLICT && conflicts < 2) {
          conflicts++;
          stat = await client.stat();
          plan = await lookUp();
          await ask(plan.question || { kind: 'rev_moved', boxRev: stat.rev, lastSeen: null });
          await mint(stat, true);
        } else if (e instanceof DeviceError && !retried
          && [E.E_CRC, E.E_LENGTH, E.E_BAD_STATE, E.E_TIMEOUT].includes(/** @type {any} */ (e.code))) {
          retried = true;
          await client.hello();
          stat = await client.stat();
        } else if (e instanceof DeviceError && e.code === E.E_NOT_AUTHORISED) {
          stat = await helloOpen(ctx);
          await sleep(clock, 1000);
        } else throw e;
      }
    }

    await boxes.put({ epoch: client.epoch, cid, rev: result.rev, seq: result.seq });
    let play = null;
    try {
      onEvent({ type: 'reading' });
      const read = await client.getObject(2);
      play = decodePlay(read.bytes, pack);
      await boxes.put({ epoch: client.epoch, cid, rev: result.rev, seq: play.seq });
      current = { ...current, lastPlay: { play, epoch: client.epoch, readAt: clock.now() } };
      await saveCharacter(current);
    } catch { /* best effort: the push already succeeded */ }

    // The portrait goes last: the box must hold this character first, and a failure here spoils nothing.
    let wanted = false; // is there any portrait work to report on?
    try {
      const pixels = portraitPixels(current.portrait);
      wanted = !!pixels || !!current.portraitRemoved;
      const after = setup === null ? null : await askSetup(client);
      if (!after) {
        if (pixels) notes.push(`The portrait was not sent. ${OLD_BOX}`);
      } else if (!(after.features & 1)) {
        if (pixels) notes.push('The portrait was not sent. This box cannot show portraits.');
      } else if (wanted) {
        const bytes = encodePortrait(cid, pixels);
        const needed = pixels ? crc32(bytes) !== after.artCrc : after.artCrc !== 0;
        if (needed) {
          await client.push({
            object: 4, bytes, expectRev: result.rev,
            onProgress: (/** @type {number} */ offset, /** @type {number} */ total) => onEvent({ type: 'portrait', offset, total }),
          });
        }
        if (!pixels) {
          current = { ...current };
          delete current.portraitRemoved;
          await saveCharacter(current);
        }
      }
    } catch {
      if (wanted) notes.push('The sheet is on the box, but the portrait step did not finish. Send again to retry it.');
    }
    await hangUp(client);
    const done = { rev: result.rev, seq: result.seq, unchanged: result.unchanged, play, notes, session, sessionName };
    onEvent({ type: 'done', ...done, pack });
    return done;
  } catch (e) {
    if (unknown) e.outcomeUnknown = true;
    await hangUp(client, false);
    throw e;
  }
}

/** Read the active character and its play state. */
export async function readBox({ client, boxes, getCharacter, saveCharacter, onEvent = () => {}, clock = realClock, signal }) {
  try {
    onEvent({ type: 'opening' });
    await client.open();
    const stat = await helloOpen({ client, onEvent, clock, signal });
    if (!(stat.slots & 1)) throw new DeviceError(E.E_NO_OBJECT, 1);
    onEvent({ type: 'reading' });
    const notes = [];
    let session = null;
    let sessionName = '';
    try {
      const logged = await syncLog({
        client, boxes, stat, clock, setup: await askSetup(client), load: async (/** @type {string} */ id) => getCharacter?.(id),
        save: async (/** @type {any} */ c) => saveCharacter?.(c),
      });
      if (logged) {
        session = logged.sessions.at(-1);
        sessionName = logged.draft.ident.name;
      }
    } catch (e) {
      if (e instanceof Cancelled) throw e;
      notes.push('The session log could not be read.');
    }
    const packBytes = (await client.getObject(1)).bytes;
    const pack = decodePack(packBytes);
    const play = decodePlay((await client.getObject(2)).bytes, pack);
    const epoch = client.epoch;
    await noteRead({ boxes, getCharacter, saveCharacter, epoch, pack, packBytes, seq: play.seq });
    await hangUp(client);
    return { packBytes, pack, play, epoch, session, sessionName, notes };
  } catch (e) {
    await hangUp(client, false);
    throw e;
  }
}

/** Ask the box to bring back the previous character, then say which one is now active. */
export async function rollbackBox({ client, boxes, getCharacter, saveCharacter, onEvent = () => {}, clock = realClock, signal }) {
  try {
    onEvent({ type: 'opening' });
    await client.open();
    const before = await helloOpen({ client, onEvent, clock, signal });
    // The switch empties the box's log, so take what is unread first. It is never a reason not to go back.
    try {
      await syncLog({
        client, boxes, stat: before, clock, setup: await askSetup(client), load: async (/** @type {string} */ id) => getCharacter?.(id),
        save: async (/** @type {any} */ c) => saveCharacter?.(c),
      });
    } catch (e) {
      if (e instanceof Cancelled) throw e;
      if (client.closed) {
        await client.open();
        await helloOpen({ client, onEvent, clock, signal });
      }
    }
    checkSignal(signal);
    let result;
    try {
      result = await client.rollback({ onPrompt: (reasons, seconds) => onEvent({ type: 'prompt', reasons, seconds }) });
    } catch (e) {
      if (!e.commitSent) throw e;
      // Protocol 3.9: a silent ROLLBACK is never repeated (it would undo itself). STAT says what happened.
      onEvent({ type: 'checking' });
      const now = await learn({ client, clock, signal });
      if (now && (now.cid !== before.cid || now.rev !== before.rev)) result = { rev: now.rev, seq: now.seq };
      else {
        // A rollback that ran always gives a new seq, so an unmoved seq means it did not run.
        if (now && now.seq === before.seq) e.commitSent = false;
        else e.outcomeUnknown = true;
        throw e;
      }
    }
    let pack = null;
    let play = null;
    try {
      const packBytes = (await client.getObject(1)).bytes;
      pack = decodePack(packBytes);
      play = decodePlay((await client.getObject(2)).bytes, pack);
      await noteRead({ boxes, getCharacter, saveCharacter, epoch: client.epoch, pack, packBytes, seq: play.seq });
    } catch { /* best effort */ }
    await hangUp(client);
    return { ...result, pack, play };
  } catch (e) {
    await hangUp(client, false);
    throw e;
  }
}

/** One short job on an open link window: connect, do it, say goodbye. */
async function windowJob({ client, onEvent = () => {}, clock = realClock, signal }, /** @type {()=>Promise<any>} */ job) {
  try {
    onEvent({ type: 'opening' });
    await client.open();
    await helloOpen({ client, onEvent, clock, signal });
    checkSignal(signal);
    const result = await job();
    await hangUp(client);
    return result;
  } catch (e) {
    await hangUp(client, false);
    throw e;
  }
}

/** Set the party code on the box, or with no code leave the party. */
export async function setParty({ code, ...link }) {
  const clear = code === null;
  if (!clear && !normalise(code)) throw new InputError('A party code is 6 to 12 letters or digits.');
  const key = clear ? undefined : await keyFor(code);
  return windowJob(link, async () => {
    await link.client.party(0); // how an old box is found out
    const got = await link.client.party(clear ? 2 : 1, key);
    const tag = got.tag.toString(16).toUpperCase().padStart(4, '0');
    if (key && tag !== tagFor(key)) throw new ProtocolMismatch('the party tag', got.tag);
    return { tag: key ? tag : null };
  });
}

/** 0 player, 1 DM. */
export const setRole = ({ role, ...link }) => windowJob(link, async () => {
  // Features bit 2: this box can be a DM box.
  if (!((await link.client.setup(0)).features & 4)) throw new DeviceError(E.E_UNSUPPORTED, role);
  return { role: (await link.client.setup(1, role)).role };
});
