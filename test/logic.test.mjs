import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../logic.js');
const CITIES = require('../data.js');

const plan = (o = {}) => L.normalizePlan({ ...L.defaultPlan(), ...o });

const T4 = ['tokyo', 'tokyo', 'tokyo', 'tokyo'];
test('budget is per person: 4 days in Tokyo = half a twin room x 3 nights, food only from the schedule', () => {
  const p = plan({ people: 5, cities: T4 });
  assert.equal(p.days.length, 4);
  const b = L.estimateBudget(p, CITIES);
  assert.equal(b.find(r => r.key === 'stay').yen, Math.round(3 * CITIES.tokyo.daily.hotel / 2));
  assert.equal(b.find(r => r.key === 'food').yen, 0);
});

test('old plans with stops convert to per-day cities', () => {
  const p = L.normalizePlan({ stops: [{ city: 'osaka', nights: 2 }, { city: 'kyoto', nights: 1 }, { city: 'nope', nights: 2 }] }, CITIES);
  assert.deepEqual(p.cities, ['osaka', 'osaka', 'kyoto', 'kyoto']);
  assert.equal(p.days.length, 4);
  assert.deepEqual(L.stopsOf(p), [{ city: 'osaka', days: 2 }, { city: 'kyoto', days: 2 }]);
});

test('cities follow the number of days', () => {
  const p = plan({ days: [[], [], []], cities: ['kyoto', 'nope'] });
  assert.deepEqual(p.cities, ['kyoto', null, null]);
  const q = plan({ days: [[], [{ id: 'a', title: 'x' }]], cities: ['kyoto'] });
  assert.deepEqual(q.cities, ['kyoto', 'kyoto']);
  assert.equal(plan({}).cities.length, 1);
});

test('schedule items keep a quantity of at least 1', () => {
  const p = plan({ days: [[{ title: 'a', qty: 3 }, { title: 'b' }, { title: 'c', qty: -2 }]] });
  assert.deepEqual(p.days[0].map(i => i.qty), [3, 1, 1]);
});

test('people clamp', () => {
  const p = plan({ people: -3 });
  assert.equal(p.people, 1);
  for (const r of L.estimateBudget(p, CITIES)) assert.ok(r.yen >= 0);
});

test('override empty string falls back to auto, number overrides', () => {
  const base = plan({ cities: ['tokyo', 'tokyo', 'tokyo'] });
  const auto = L.estimateBudget(base, CITIES).find(r => r.key === 'food').yen;
  const p1 = plan({ cities: base.cities, overrides: { food: '' } });
  assert.equal(L.estimateBudget(p1, CITIES).find(r => r.key === 'food').yen, auto);
  const p2 = plan({ cities: base.cities, overrides: { food: 5000 } });
  const r2 = L.estimateBudget(p2, CITIES).find(r => r.key === 'food');
  assert.equal(r2.yen, 5000); assert.equal(r2.manual, true);
});

test('flight is entered in KRW and converted to yen', () => {
  const p = plan({ people: 2, rate: 10, flightKrw: 300000 });
  assert.equal(L.estimateBudget(p, CITIES).find(r => r.key === 'flight').yen, 30000);
});

test('moveItem moves between days', () => {
  let p = plan({ cities: ['tokyo', 'tokyo'] });
  p.days[0] = [{ id: 'a' }, { id: 'b' }];
  p = L.moveItem(p, 0, 0, 1, 0);
  assert.deepEqual(p.days[0].map(i => i.id), ['b']);
  assert.deepEqual(p.days[1].map(i => i.id), ['a']);
});

test('encode/decode roundtrip and bad code rejects', async () => {
  const p = plan({ people: 4, cities: ['sapporo', 'sapporo'], checklist: [{ id: 'c', text: '여권', done: true }] });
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
    assert.equal(p.v, 1); assert.ok(Array.isArray(p.cities)); assert.equal(p.cities.length, p.days.length);
  }
});

test('data: 13 cities with numeric costs', () => {
  const ids = Object.keys(CITIES);
  assert.equal(ids.length, 13);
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

test('shopping is a daily estimate again and can be overridden', () => {
  const p = plan({ cities: ['tokyo', 'tokyo'] });
  assert.equal(L.estimateBudget(p, CITIES).find(r => r.key === 'shopping').yen, 2 * CITIES.tokyo.daily.shopping);
  const q = plan({ cities: ['tokyo'], overrides: { shopping: 7000 } });
  assert.equal(L.estimateBudget(q, CITIES).find(r => r.key === 'shopping').yen, 7000);
});

test('cash plan: IC card = transport, the rest split by cash ratio (cash rounded up to 1,000 yen)', () => {
  const rows = [['flight', 50000], ['stay', 30000], ['food', 20000], ['transport', 5000], ['sights', 8000], ['shopping', 12000]].map(([key, yen]) => ({ key, yen }));
  const c = L.cashPlan(plan({ cashPct: 30 }), rows);
  assert.deepEqual(c, { local: 45000, ic: 5000, cash: 12000, card: 28000 });
  const s = L.cashPlan(plan({ cashPct: 100, stayOnSite: true }), rows);
  assert.equal(s.local, 75000); assert.equal(s.cash, 70000); assert.equal(s.card, 0);
  assert.equal(plan({}).cashPct, 30);
  assert.equal(plan({ cashPct: 250 }).cashPct, 100);
});

test('stayDates: check-in/out for the first stay in a city, from the start date', () => {
  const p = plan({ cities: ['osaka', 'osaka', 'kyoto', 'kyoto', 'kyoto'], startDate: '2027-01-30' });
  assert.deepEqual(L.stayDates(p, 'osaka'), { checkIn: '2027-01-30', checkOut: '2027-02-01', nights: 2, inPlan: true });
  assert.deepEqual(L.stayDates(p, 'kyoto'), { checkIn: '2027-02-01', checkOut: '2027-02-03', nights: 2, inPlan: true });
  assert.deepEqual(L.stayDates(p, 'tokyo'), { checkIn: '2027-01-30', checkOut: '2027-01-31', nights: 1, inPlan: false });
  assert.equal(L.stayDates(plan({ cities: ['osaka'] }), 'osaka'), null); // 출발 날짜 없음
});

test('startDate keeps only real YYYY-MM-DD dates', () => {
  assert.equal(plan({ startDate: '2027-02-30' }).startDate, '');
  assert.equal(plan({ startDate: 'x' }).startDate, '');
  assert.equal(plan({ startDate: '2028-02-29' }).startDate, '2028-02-29');
});

test('stayPick: picked hotel rate replaces the city average in the stay budget', () => {
  const cities = ['osaka', 'osaka', 'kyoto'];
  const base = L.estimateBudget(plan({ cities }), CITIES).find(r => r.key === 'stay').yen;
  const p = plan({ cities, stayPick: { osaka: { name: 'X', yen: 30000, site: 'Agoda' }, nowhere: { yen: 1 }, kyoto: { yen: -5 } } });
  assert.deepEqual(Object.keys(p.stayPick), ['osaka']);
  assert.equal(L.estimateBudget(p, CITIES).find(r => r.key === 'stay').yen, 30000); // 오사카 2박 x (30000 / 2), 마지막 날 교토는 숙박 없음
  assert.notEqual(base, L.estimateBudget(p, CITIES).find(r => r.key === 'stay').yen);
});

test('food, transport and sights come only from schedule prices; shopping stays the city average', () => {
  const it = (title, yen, qty = 1) => ({ id: title, title, time: '', note: '', yen, qty });
  const p = plan({ cities: ['osaka', 'osaka', 'osaka'], days: [
    [it('점심 타코야키 · 도톤보리', 800, 2), it('오사카성', 1200), it('난바 → 우메다 이동', 240), it('돈키호테 쇼핑', 9000), it('체크인 · 호텔', 5000)],
    [it('쿠시카츠 · 신세카이', 2500)],
    []] });
  const d = CITIES.osaka.daily, b = Object.fromEntries(L.estimateBudget(p, CITIES).map(r => [r.key, r]));
  assert.equal(b.food.yen, 1600 + 2500);
  assert.deepEqual(b.food.src, { items: 2 });
  assert.equal(b.sights.yen, 1200);
  assert.equal(b.transport.yen, 240);
  assert.equal(b.shopping.yen, 3 * d.shopping);
  assert.equal(b.stay.yen, Math.round(2 * d.hotel / 2));
  assert.equal(L.itemCat('니시키시장 꼬치·간식 · 니시키'), 'food');
  assert.equal(L.itemCat('기온 산책'), 'sights');
});

test('syncStays does not add a second check-in when one was added by hand', () => {
  const C = { osaka: { name: '오사카' } };
  const p = L.normalizePlan({ cities: ['osaka', 'osaka'], days: [[{ id: 'a', time: '14:00', title: '체크인 · 내 호텔', note: '', yen: 0, qty: 1 }], []] }, C);
  const s = L.syncStays(p, C);
  assert.equal(s.days[0].filter(x => x.title.startsWith('체크인')).length, 1);
  assert.equal(s.days[1].filter(x => x.title.startsWith('체크아웃')).length, 1);
});

test('localCash sums transport, food, sights and shopping and rounds the exchange up with 10% extra', () => {
  const rows = [{ key: 'flight', yen: 30000 }, { key: 'stay', yen: 20000 }, { key: 'food', yen: 10000 }, { key: 'transport', yen: 3000 }, { key: 'sights', yen: 2000 }, { key: 'shopping', yen: 5100 }];
  assert.deepEqual(L.localCash(rows), { yen: 20100, exchange: 23000 });
  assert.deepEqual(L.localCash([]), { yen: 0, exchange: 0 });
});
