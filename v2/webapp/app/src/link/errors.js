// @ts-check
// Link errors and their plain-words messages.
import { ERROR_NAME, E } from '../core/frames.js';

export class DeviceError extends Error {
  /** @param {number} code @param {number} detail @param {number} txn */
  constructor(code, detail = 0, txn = 0) {
    const name = ERROR_NAME[code] || 'E_UNKNOWN';
    super(`${name} (${code}) detail ${detail}`);
    this.name = name;
    this.code = code;
    this.detail = detail;
    this.txn = txn;
  }
}
export class LinkLost extends Error {
  constructor(message = 'link lost') {
    super(message);
    this.name = 'LinkLost';
    this.commitSent = false;
  }
}
export class ReplyTimeout extends Error {
  /** @param {string} stage hello, stat, begin, data, commit, abort, get, read or rollback */
  constructor(stage) {
    super(`no reply (${stage})`);
    this.name = 'ReplyTimeout';
    this.stage = stage;
    this.commitSent = stage === 'commit';
  }
}
export class Cancelled extends Error {
  /** @param {'discard'|'suspend'} [mode] */
  constructor(mode = 'discard') {
    super('cancelled');
    this.name = 'Cancelled';
    this.mode = mode;
  }
}
export class ProtocolMismatch extends Error {
  /** @param {string} what @param {number} got */
  constructor(what, got) {
    super(`protocol mismatch: ${what} ${got}`);
    this.name = 'ProtocolMismatch';
    this.what = what;
    this.got = got;
  }
}

export const KEPT = 'The character that was on the box is still there.';
const PART = { 1: 'name, ancestry or class', 2: 'revision', 3: 'identity', 4: 'rest rules', 5: 'HP, AC and combat numbers',
  6: 'ability scores', 7: 'saving throws', 8: 'save proficiencies', 9: 'spellcasting', 10: 'resources', 11: 'hit dice', 12: 'quick lines' };

/** code name -> [title, body, retry makes sense] */
const TEXT = {
  E_NOT_AUTHORISED: ['The box is not accepting', 'Open the link window on the box (hold both buttons, let go, hold both again), then try again.', true],
  E_BUSY: ['The box is busy', 'It is in the middle of another transfer or prompt. Wait a few seconds and try again.', true],
  E_PROTOCOL: ['Versions do not match', 'This app and the box speak different protocol versions. Reload the app or update the box.', false],
  E_BAD_FRAME: ['The box did not understand', 'A message was refused. Try again.', true],
  E_BAD_STATE: ['Out of step with the box', 'Try again.', true],
  E_REV_CONFLICT: ['The box has a different revision', 'The sheet on the box changed since this app looked. Try again to review it.', true],
  E_TOO_LARGE: ['Too large for the box', 'This character is over the size limit.', false],
  E_LENGTH: ['The transfer arrived incomplete', 'Try again.', true],
  E_CRC: ['The transfer was damaged', 'Try again.', true],
  E_DECODE: ['The box could not read it', 'This is a fault in the app or the box. Please report it.', false],
  E_PACK_VERSION: ['The box needs another format', 'Update the app or the box so both use the same character format.', false],
  E_PACK_INVALID: ['The box refused a value', 'Check the character and try again.', false],
  E_CID_MISMATCH: ['Wrong character', 'That play state belongs to another character.', false],
  E_SEQ_CONFLICT: ['Play has moved on', 'Something happened on the box since it was read. Read it again.', true],
  E_STORAGE: ['The box could not save', 'Its storage failed. Try again.', true],
  E_TIMEOUT: ['The box stopped waiting', 'The transfer paused for too long. Try again; it carries on where it stopped.', true],
  E_NO_OBJECT: ['Nothing on the box', 'There is nothing stored there for this yet.', false],
  E_UNSUPPORTED: ['The box cannot do that', 'Update the box firmware.', false],
  E_USER_DECLINED: ['Declined on the box', 'Nothing was changed.', true],
  E_LOW_BATTERY: ['Battery too low', 'Charge the box, then try again.', true],
  E_PROMPT_TIMEOUT: ['Nobody answered on the box', 'Hold plus (right) on the box within 20 seconds to accept.', true],
};

/** Something the person typed cannot be used. */
export class InputError extends Error {
  constructor(/** @type {string} */ message) {
    super(message);
    this.name = 'InputError';
  }
}

/** A box from before this feature answers E_BAD_FRAME with the frame type as detail. */
export const isOldBox = (/** @type {any} */ err) => err instanceof DeviceError && err.code === E.E_BAD_FRAME && (err.detail === 0x0b || err.detail === 0x0c);
export const OLD_BOX = 'This box needs a firmware update for that.';
export const OLD_BOX_PARTY = 'This box needs a firmware update for parties.';

/** @param {any} err @returns {{title:string, body:string, retry:boolean}} */
export function playerMessage(err) {
  if (err?.outcomeUnknown) {
    return {
      title: 'Check the box',
      body: 'The last step was sent but no reply came back, so this app cannot tell whether the box changed. Look at the box, or use the Box page to read it.',
      retry: false,
    };
  }
  if (err instanceof InputError) return { title: 'Check what you typed', body: err.message, retry: false };
  if (isOldBox(err)) return { title: 'Update the box', body: err.detail === 0x0b ? OLD_BOX_PARTY : OLD_BOX, retry: false };
  if (err instanceof DeviceError) {
    const known = TEXT[/** @type {keyof typeof TEXT} */ (err.name)];
    if (!known) return { title: 'Device error', body: `The box reported error ${err.code}. ${KEPT}`, retry: true };
    let [title, body, retry] = /** @type {[string,string,boolean]} */ (known);
    if (err.code === E.E_PACK_INVALID) body = `The box refused the ${PART[err.detail & 0x7f] || 'character'}. ${body}`;
    if (err.code === E.E_USER_DECLINED && err.detail === 1) body = 'The transfer was cancelled on the box.';
    if (err.code !== E.E_NO_OBJECT) body += ' ' + KEPT;
    return { title, body, retry };
  }
  if (err instanceof LinkLost) {
    return {
      title: 'Lost the connection',
      body: err.commitSent ? 'The link dropped after the last step, so look at the box to see which character it shows.'
        : `Move closer, check the link window on the box and try again. ${KEPT}`,
      retry: true,
    };
  }
  if (err instanceof ReplyTimeout) {
    return {
      title: 'The box did not answer',
      body: err.stage === 'commit' || err.stage === 'rollback'
        ? 'The reply to the last step was lost. Check the box: it shows whichever character is now active.'
        : `Check the box is awake with the link window open. ${KEPT}`,
      retry: true,
    };
  }
  if (err instanceof Cancelled) return { title: 'Cancelled', body: KEPT, retry: true };
  if (err instanceof ProtocolMismatch) {
    return { title: 'Versions do not match', body: `The box and this app disagree on ${err.what}. Reload the app or update the box. ${KEPT}`, retry: false };
  }
  return { title: 'Something went wrong', body: `${err?.message || err} ${KEPT}`, retry: true };
}
