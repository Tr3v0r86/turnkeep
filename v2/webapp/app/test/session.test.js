import test from 'node:test';
import assert from 'node:assert/strict';
import { addSession, mergeSessions, shapedSessions, sessionLines, SESSIONS_KEPT } from '../src/model/session.js';

const summary = (more = {}) => ({ damage: 40, healed: 4, lowest: 0, down: 1, short_rests: 0, long_rests: 1, hp_end: 40, lost: false, ...more });

test('adding does not change the record given', () => {
  const c = { id: 'a' };
  const next = addSession(c, summary(), 5);
  assert.deepEqual(c, { id: 'a' });
  assert.deepEqual(next.sessions, [{ ...summary(), at: 5 }]);
});

test('merged histories are in time order, each entry once', () => {
  const a = [{ ...summary(), at: 3 }, { ...summary(), at: 1 }];
  const b = [{ ...summary(), at: 2 }, { ...summary(), at: 3 }];
  assert.deepEqual(mergeSessions(a, b).map((s) => s.at), [1, 2, 3]);
});

test('entries from a file are shaped, incomplete ones dropped', () => {
  const good = { ...summary(), at: 1, lost: 'yes', extra: 1 };
  assert.deepEqual(shapedSessions([good, null, { at: 2 }, { ...good, damage: '4' }]), [{ ...summary(), at: 1 }]);
  assert.deepEqual(shapedSessions('no'), []);
  assert.equal(shapedSessions(Array.from({ length: 30 }, (_, at) => ({ ...summary(), at })))[0].at, 30 - SESSIONS_KEPT);
});

test('the words shown', () => {
  assert.deepEqual(sessionLines(summary({ lost: true })), [
    'Damage taken 40, healing 4.',
    'Lowest HP 0, down 1 time.',
    '0 short rests, 1 long rest.',
    'HP at the end 40.',
    'Some earlier events were lost.',
  ]);
});
