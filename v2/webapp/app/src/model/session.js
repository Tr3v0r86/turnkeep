// @ts-check
// "Last session" summaries kept on a character record. The newest is last.
export const SESSIONS_KEPT = 20;
const NUMBERS = ['at', 'damage', 'healed', 'lowest', 'down', 'short_rests', 'long_rests', 'hp_end'];

/** A new record; the argument is not changed. @param {any} c @param {any} summary @param {number} at */
export const addSession = (c, summary, at) => ({ ...c, sessions: [...(c.sessions || []), { ...summary, at }].slice(-SESSIONS_KEPT) });

/** Both histories in time order, each entry once. */
export function mergeSessions(/** @type {any[]} */ a = [], /** @type {any[]} */ b = []) {
  const all = new Map([...a, ...b].map((s) => [JSON.stringify([...NUMBERS.map((k) => s[k]), !!s.lost]), s]));
  return [...all.values()].sort((x, y) => x.at - y.at).slice(-SESSIONS_KEPT);
}

/** Entries from an untrusted file that have every number. */
export const shapedSessions = (/** @type {any} */ list) => (Array.isArray(list) ? list : [])
  .filter((s) => s && NUMBERS.every((k) => Number.isFinite(s[k])))
  .map((s) => ({ ...Object.fromEntries(NUMBERS.map((k) => [k, s[k]])), lost: s.lost === true }))
  .slice(-SESSIONS_KEPT);

const times = (/** @type {number} */ n, /** @type {string} */ word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** @param {any} s @returns {string[]} */
export function sessionLines(s) {
  return [
    `Damage taken ${s.damage}, healing ${s.healed}.`,
    `Lowest HP ${s.lowest}, down ${times(s.down, 'time')}.`,
    `${times(s.short_rests, 'short rest')}, ${times(s.long_rests, 'long rest')}.`,
    `HP at the end ${s.hp_end}.`,
    ...(s.lost ? ['Some earlier events were lost.'] : []),
  ];
}
