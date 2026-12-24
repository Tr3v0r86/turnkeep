// @ts-check
// Whole journeys over a Client: push, read back, roll back. Storage and questions are injected.
import { decodePack, decodePlay } from '../core/pack.js';
import { toHex } from '../core/bytes.js';
import { E } from '../core/frames.js';
import { mintPack } from '../model/character.js';
import { realClock } from './client.js';
import { DeviceError, LinkLost, ReplyTimeout, Cancelled } from './errors.js';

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
  if (!remembered) return ask('unseen_sheet');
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
 *   reset?:boolean, confirm:(q:any)=>any, onEvent?:(e:any)=>void, clock?:any, signal?:{aborted:boolean}}} args
 */
export async function pushCharacter({ client, character, saveCharacter, boxes, reset = false, confirm, onEvent = () => {}, clock = realClock, signal }) {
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
    let plan = await lookUp();
    if (plan.question) await ask(plan.question);
    await mint(stat, plan.question?.kind === 'rev_moved' || plan.question?.kind === 'newer_sheet');

    let reconnects = 0;
    let retried = false;
    let conflicts = 0;
    let dropped = null;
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
          await client.hello();
          const now = await client.stat();
          if (unknown) settle(now);
          dropped = null;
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
    await hangUp(client);
    const done = { rev: result.rev, seq: result.seq, unchanged: result.unchanged, play };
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
    const packBytes = (await client.getObject(1)).bytes;
    const pack = decodePack(packBytes);
    const play = decodePlay((await client.getObject(2)).bytes, pack);
    const epoch = client.epoch;
    await noteRead({ boxes, getCharacter, saveCharacter, epoch, pack, packBytes, seq: play.seq });
    await hangUp(client);
    return { packBytes, pack, play, epoch };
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
