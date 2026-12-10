import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../data.js');
const F = require('../restaurants.js');
const L = require('../logic.js');
const A = require('../autoplan.js');

test('every city has 4~6 restaurants with area, menu and a sane price', () => {
  for (const id of Object.keys(C)) {
    const list = F[id];
    assert.ok(list && list.length >= 4 && list.length <= 6, id);
    for (const r of list) {
      assert.ok(r.name && r.area && r.kind, id + ' ' + r.name);
      assert.ok(r.yen >= 100 && r.yen <= 20000, id + ' ' + r.name);
    }
    assert.equal(new Set(list.map(r => r.name)).size, list.length, id + ' duplicate');
    assert.equal(C[id].foods, list); // 도시 데이터에 붙음
  }
});

test('restaurant items count as food in the budget and as picks for AI fill', () => {
  const r = F.osaka[0];
  assert.equal(L.itemCat(`${r.name} · ${r.area}`, C.osaka), 'food');
  const { want } = A.pickedOf({ cities: ['osaka'], days: [[{ time: '', title: `${r.name} · ${r.area}`, note: '' }]] }, C, {});
  assert.deepEqual(want, [{ c: 'osaka', k: 'eat', n: r.name }]);
});
