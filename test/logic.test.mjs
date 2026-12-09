import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../logic.js');
const CITIES = require('../data.js');

const plan = (o = {}) => L.normalizePlan({ ...L.defaultPlan(), ...o });

test('budget is per person: Tokyo 3 nights = half a twin room x 3, food x 4 days', () => {
  const p = plan({ people: 5, stops: [{ city: 'tokyo', nights: 3 }] });
  const b = L.estimateBudget(p, CITIES);
  assert.equal(b.find(r => r.key === 'stay').yen, Math.round(3 * CITIES.tokyo.daily.hotel / 2));
  assert.equal(b.find(r => r.key === 'food').yen, 4 * CITIES.tokyo.daily.food); // 3 nights + 1 day
});

test('schedule items keep a quantity of at least 1', () => {
  const p = plan({ days: [[{ title: 'a', qty: 3 }, { title: 'b' }, { title: 'c', qty: -2 }]] });
  assert.deepEqual(p.days[0].map(i => i.qty), [3, 1, 1]);
});

test('people clamp and nights clamp', () => {
  const p = plan({ people: -3, stops: [{ city: 'kyoto', nights: -2 }, { city: 'nope', nights: 2 }] });
  assert.equal(p.people, 1);
  assert.equal(p.stops.length, 1);
  assert.equal(p.stops[0].nights, 0);
  for (const r of L.estimateBudget(p, CITIES)) assert.ok(r.yen >= 0);
});

test('override empty string falls back to auto, number overrides', () => {
  const base = plan({ stops: [{ city: 'tokyo', nights: 2 }] });
  const auto = L.estimateBudget(base, CITIES).find(r => r.key === 'food').yen;
  const p1 = plan({ stops: base.stops, overrides: { food: '' } });
  assert.equal(L.estimateBudget(p1, CITIES).find(r => r.key === 'food').yen, auto);
  const p2 = plan({ stops: base.stops, overrides: { food: 5000 } });
  const r2 = L.estimateBudget(p2, CITIES).find(r => r.key === 'food');
  assert.equal(r2.yen, 5000); assert.equal(r2.manual, true);
});

test('flight is entered in KRW and converted to yen', () => {
  const p = plan({ people: 2, rate: 10, flightKrw: 300000 });
  assert.equal(L.estimateBudget(p, CITIES).find(r => r.key === 'flight').yen, 30000);
});

test('buildDays and syncDays keep items when a city is removed', () => {
  let p = plan({ stops: [{ city: 'tokyo', nights: 2 }, { city: 'kyoto', nights: 2 }] });
  p = L.syncDays(p);
  assert.equal(p.days.length, 5);
  assert.equal(L.buildDays(p)[4].city, 'kyoto');
  p.days[4].push({ id: 'a', title: 'x', time: '' });
  p.stops = [{ city: 'tokyo', nights: 1 }];
  p = L.syncDays(p);
  assert.equal(p.days.length, 2);
  assert.equal(p.days[1].at(-1).id, 'a');
});

test('moveItem moves between days', () => {
  let p = L.syncDays(plan({ stops: [{ city: 'tokyo', nights: 1 }] }));
  p.days[0] = [{ id: 'a' }, { id: 'b' }];
  p = L.moveItem(p, 0, 0, 1, 0);
  assert.deepEqual(p.days[0].map(i => i.id), ['b']);
  assert.deepEqual(p.days[1].map(i => i.id), ['a']);
});

test('encode/decode roundtrip and bad code rejects', async () => {
  const p = L.syncDays(plan({ people: 4, stops: [{ city: 'sapporo', nights: 3 }], checklist: [{ id: 'c', text: '여권', done: true }] }));
  const code = await L.encodePlan(p);
  assert.ok(code.startsWith('JP1.'));
  assert.deepEqual(await L.decodePlan(code), p);
  assert.deepEqual(await L.decodePlan('  ' + code + '\n'), p);
  await assert.rejects(L.decodePlan('JP1.zzz'), /코드를 읽을 수 없어요/);
  await assert.rejects(L.decodePlan('hello'), /코드를 읽을 수 없어요/);
});

test('normalizePlan survives garbage', () => {
  for (const g of [null, 42, 'x', { stops: 'no', days: {}, checklist: 5 }]) {
    const p = L.normalizePlan(g);
    assert.equal(p.v, 1); assert.ok(Array.isArray(p.stops));
  }
});

test('data: 12 cities with numeric costs', () => {
  const ids = Object.keys(CITIES);
  assert.equal(ids.length, 12);
  for (const id of ids) {
    const c = CITIES[id];
    for (const k of ['hotel', 'food', 'transport', 'sights', 'shopping']) assert.equal(typeof c.daily[k], 'number', id + k);
    assert.ok(c.eats.length >= 4 && c.stays.length === 3, id);
  }
});

test('placeItem drops into an hour slot and keeps the day sorted by time', () => {
  const it = (id, time) => ({ id, title: id, time });
  let p = plan({ days: [[it('a', '09:00'), it('b', '13:30')], [it('c', '')]] });
  p = L.placeItem(p, 0, 1, 0, 8, null);            // b → 08:00
  assert.deepEqual(p.days[0].map(x => x.id + x.time), ['b08:00', 'a09:00']);
  p = L.placeItem(p, 0, 1, 0, 9, null);            // a stays in 9시 → minutes kept
  assert.equal(p.days[0][1].time, '09:00');
  p = L.placeItem(p, 1, 0, 0, 12, null);           // c from day 2 → 12:00
  assert.deepEqual(p.days[0].map(x => x.id), ['b', 'a', 'c']);
  p = L.placeItem(p, 0, 0, 0, null, null);         // b → 시간 미정 goes first
  assert.deepEqual(p.days[0].map(x => x.id + x.time), ['b', 'a09:00', 'c12:00']);
});
