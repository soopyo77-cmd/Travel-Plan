import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../sights.js');
const C = require('../data.js');

test('every city has 5 sights with name, area and a non-negative fee', () => {
  assert.deepEqual(Object.keys(S).sort(), Object.keys(C).sort());
  for (const [id, list] of Object.entries(S)) {
    assert.equal(list.length, 5, id);
    for (const t of list) { assert.ok(t.name && t.area && t.kind, id); assert.ok(t.yen >= 0, id); }
  }
});
