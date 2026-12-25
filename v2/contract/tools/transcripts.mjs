// The frame transcripts (VECTORS.md 6): run the reference host against the reference device and record.
import { createHash } from 'node:crypto';
import { Device } from './device.mjs';
import { Host } from './host.mjs';
import { encodePack, encodePlay, canonPlay } from './pack.mjs';
import { MARA, MARA_REV8, BRAM, PLAYS } from './fixtures.mjs';
import { keyFor } from './party.mjs';
import { encodeLog, KIND } from './log.mjs';
import { encodePortrait } from './portrait.mjs';

const mara = encodePack(MARA);
const rev8 = encodePack(MARA_REV8);
const bram = encodePack(BRAM);
const partyKey = keyFor('MARA42');
const emptyLog = encodeLog({ next: 0, cid: MARA.cid, entries: [] });
const oneSheet = encodeLog({ next: 1, cid: MARA.cid, entries: [{ kind: KIND.sheet, arg: 0, amount: 0, hp: 35, temp: 5 }] });
const same = (got, want, what) => { if (!got || !got.equals(want)) throw new Error(what + ' differs'); };

export function makeDevice(start, carrier) {
  const slot = { packBytes: mara, play: canonPlay(PLAYS.mid) };
  return start === 'mid' ? new Device({ slots: [slot, null], act: 0, carrier }) : new Device({ carrier });
}

export function applyEnv(dev, item, frameMax) {
  const [verb, arg] = item.split(' ');
  if (item === 'connect') return dev.connect(frameMax);
  if (item === 'disconnect') return dev.disconnect();
  if (item === 'window open') return dev.openWindow();
  if (item === 'prompt accept') return dev.promptAccept();
  if (verb === 'wait') return dev.wait(Number(arg));
  if (item === 'player agrees' || verb === 'start' || item === 'carrier usb') return [];
  throw new Error('unknown @ item: ' + item);
}

function run(start, frameMax, script, { carrier = 'ble' } = {}) {
  const dev = makeDevice(start, carrier);
  const host = new Host();
  const lines = ['@ start ' + start];
  if (carrier === 'usb') lines.push('@ carrier usb');
  const queue = [];
  const emit = (frames) => { for (const f of frames) { lines.push('< ' + f.toString('hex')); queue.push(f); } };
  dev.connect(frameMax);
  const gen = script(host);
  let input;
  for (let r = gen.next(); !r.done; r = gen.next(input)) {
    const a = r.value;
    input = undefined;
    if (a.send) {
      lines.push('> ' + a.send.toString('hex'));
      emit(dev.receive(a.send));
    } else if (a.recv) {
      if (!queue.length) throw new Error('device sent nothing\n' + lines.join('\n'));
      input = queue.shift();
    } else if (a.poll) input = queue.shift() || null;
    else {
      lines.push('@ ' + a.env);
      emit(applyEnv(dev, a.env, a.frameMax));
    }
  }
  if (queue.length) throw new Error('unread device frames\n' + lines.join('\n'));
  return { lines, dev };
}

const must = (r) => { if (!r.ok) throw new Error('push failed: ' + JSON.stringify(r)); return r; };
const keep = { bytes: rev8, expectRev: 7 };

// id, frame_max, story, end, script, extra
export const TRANSCRIPTS = [
  ['01-clean-20', 'empty', 20, 'Clean transfer of mara-vale', ['mara-vale', 'fresh-first'],
    function* (h) { yield* h.hello(); must(yield* h.push({ bytes: mara, expectRev: 0 })); yield* h.bye(); }],
  ['02-clean-244', 'empty', 244, 'The same at full frame size', ['mara-vale', 'fresh-first'],
    function* (h) { yield* h.hello(); must(yield* h.push({ bytes: mara, expectRev: 0 })); yield* h.bye(); }],
  ['03-rejected-chunk', 'mid', 20, 'Chunk at offset 48 is skipped, 64 is rejected, sender rewinds to 48', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) { yield* h.hello(); must(yield* h.push({ ...keep, hooks: { skip: 48 } })); yield* h.bye(); }],
  ['04-crc-mismatch', 'mid', 244, 'Object byte 100 has its lowest bit flipped; E_CRC; txn 2 succeeds', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      yield* h.push({ ...keep, hooks: { flip: 100 } });
      yield* h.stat_();
      must(yield* h.push(keep));
      yield* h.bye();
    }],
  ['05-revision-conflict', 'mid', 244, 'expect_rev 6 is refused; STAT; the player agrees; txn 2 with 7 succeeds', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      yield* h.push({ ...keep, expectRev: 6 });
      yield* h.stat_();
      yield { env: 'player agrees' };
      must(yield* h.push(keep));
      yield* h.bye();
    }],
  ['06-auth-prompt-timeout', 'mid', 244, 'RESET push, PROMPT reason 02, nobody answers, E_PROMPT_TIMEOUT', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      yield* h.push({ ...keep, flags: 1, onPrompt: 'wait 20000' });
      yield* h.stat_();
      yield* h.bye();
    }],
  ['07-auth-window-closed', 'mid', 244, 'USB with the window closed: E_NOT_AUTHORISED, window opened, push succeeds', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      yield* h.push(keep);
      yield { env: 'window open' };
      yield* h.hello();
      must(yield* h.push(keep));
      yield* h.bye();
    }, { carrier: 'usb' }],
  ['08-abort-resume', 'mid', 20, 'ABORT suspend after offset 160, the same BEGIN resumes at 160', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      const r = yield* h.push({ ...keep, hooks: { stopAt: 160 } });
      yield* h.abort(r.txn, 1);
      must(yield* h.push(keep));
      yield* h.bye();
    }],
  ['09-abort-discard', 'mid', 20, 'ABORT discard after offset 160, the same BEGIN starts at 0, then the link drops', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      const r = yield* h.push({ ...keep, hooks: { stopAt: 160 } });
      yield* h.abort(r.txn, 0);
      // Stop right after BEGIN_ACK.
      yield* h.push({ ...keep, hooks: { stopAt: 0 } });
      yield { env: 'disconnect' };
    }],
  ['10-drop-resume', 'mid', 20, 'Link drops after offset 160; reconnect at frame_max 244 and resume', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      yield* h.push({ ...keep, hooks: { stopAt: 160 } });
      yield { env: 'disconnect' };
      yield { env: 'wait 2000' };
      yield { env: 'connect', frameMax: 244 };
      yield* h.hello();
      must(yield* h.push(keep));
      yield* h.bye();
    }],
  ['11-identical', 'mid', 244, 'The active pack pushed again: unchanged bit, nothing written', ['mara-vale', 'mid'],
    function* (h) { yield* h.hello(); must(yield* h.push({ bytes: mara, expectRev: 7 })); yield* h.bye(); }],
  ['12-read-play', 'mid', 20, 'GET PLAY', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      const r = yield* h.get(2);
      if (!r.data.equals(encodePlay(PLAYS.mid))) throw new Error('read-back differs');
      yield* h.bye();
    }],
  ['13-switch-rollback', 'mid', 244, 'Another character accepted on the box, then ROLLBACK', ['mara-vale', 'after-rollback'],
    function* (h) {
      yield* h.hello();
      must(yield* h.push({ bytes: bram, expectRev: 7 }));
      yield* h.rollback();
      yield* h.stat_();
      yield* h.bye();
    }],
  ['14-party', 'mid', 244, 'PARTY: window closed, ask, set MARA42, ask, set again, clear, ask, bad op, zero key, busy', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      yield* h.party(0);
      yield { env: 'window open' };
      yield* h.hello();
      yield* h.party(0);
      yield* h.party(1, partyKey);
      yield* h.party(0);
      yield* h.party(1, partyKey);
      yield* h.party(2);
      yield* h.party(0);
      yield* h.party(3);
      yield* h.party(1);
      // PARTY while a transfer is open, then the transfer is discarded.
      const r = yield* h.push({ ...keep, hooks: { stopAt: 240 } });
      yield* h.party(0);
      yield* h.abort(r.txn, 0);
      yield* h.bye();
    }, { carrier: 'usb' }],
  ['15-setup', 'mid', 244, 'SETUP: ask, set DM, ask, set player, bad op 2, bad role 2', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      for (const [op, role] of [[0, 0], [1, 1], [0, 0], [1, 0], [2, 0], [1, 2]]) yield* h.setup(op, role);
      yield* h.bye();
    }],
  ['16-log', 'mid', 244, 'GET LOG, push rev 8, GET LOG, BEGIN of object 5 (its bytes are the first log) and GET of object 4 refused', ['mara-vale-rev8', 'keep-rev8'],
    function* (h) {
      yield* h.hello();
      same((yield* h.get(5)).data, emptyLog, 'empty log');
      must(yield* h.push(keep));
      same((yield* h.get(5)).data, oneSheet, 'log after the push');
      yield* h.push({ object: 5, bytes: emptyLog, expectRev: 8 });
      yield* h.get(4);
      yield* h.bye();
    }],
  ['17-portrait-remove', 'mid', 244, 'No portrait stored: SETUP ask, remove twice (unchanged), remove with another cid', ['mara-vale', 'mid'],
    function* (h) {
      yield* h.hello();
      yield* h.setup(0);
      const remove = { object: 4, bytes: encodePortrait(MARA.cid), expectRev: 7 };
      must(yield* h.push(remove));
      must(yield* h.push(remove));
      yield* h.push({ ...remove, bytes: encodePortrait(BRAM.cid) });
      yield* h.bye();
    }],
].map(([id, start, frameMax, story, end, script, extra]) => ({ id, start, frameMax, story, end, script, extra }));

export function record(t) {
  const { lines, dev } = run(t.start, t.frameMax, t.script, t.extra);
  lines.push('@ end ' + t.end.join(' '));
  return { text: [`# ${t.id}: ${t.story}`, `# link frame_max at start: ${t.extra ? 244 : t.frameMax}`, ...lines].join('\n') + '\n', lines, dev };
}

export function stats(lines) {
  const wire = lines.filter((l) => l.startsWith('>') || l.startsWith('<'));
  return {
    out: wire.filter((l) => l[0] === '>').length,
    in: wire.filter((l) => l[0] === '<').length,
    check: createHash('sha256').update(wire.map((l) => l + '\n').join('')).digest('hex').slice(0, 16),
  };
}
