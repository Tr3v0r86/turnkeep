import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../src/core/rules.js';
import { json } from './scripted.js';

const cases = json('rules-cases.json');
const pack = (p) => (typeof p === 'string' ? json(`packs/${p}.json`) : p);

test(`all ${cases.length} rules cases match, lossy included`, () => {
  assert.ok(cases.length >= 25);
  for (const c of cases) {
    const action = c.action.push ? { push: pack(c.action.push) } : c.action;
    const got = apply(pack(c.pack), c.state, action);
    assert.deepEqual(got.expect, c.expect, c.id);
    assert.equal(got.lossy, c.lossy, c.id);
  }
});
