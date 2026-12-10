import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const A = require('../autoplan.js');
const C = require('../data.js');
const S = require('../sights.js');
const handler = require('../api/plan.js');

test('ruleDays fills arrival, move, full and last days without repeats', () => {
  const days = A.ruleDays({ cities: ['osaka', 'osaka', 'kyoto', 'kyoto', 'kyoto'], stayPick: { kyoto: { name: '교토 호텔' } } }, C, S);
  assert.equal(days.length, 5);
  assert.match(days[0][0].title, /오사카 도착/);
  assert.match(days[2][0].title, /오사카 → 교토 이동/);
  assert.ok(!days[2].some(x => /체크인/.test(x.title))); // 체크인은 syncStays가 넣음
  assert.ok(!days[0].some(x => /체크인/.test(x.title))); // 체크인·체크아웃은 syncStays가 묵는 도시마다 넣음
  assert.match(days[4].at(-1).title, /공항/);
  assert.equal(days[1].length, 5);
  const titles = days.flat().map(x => x.title).filter(t => !/자유 시간|근처 맛집/.test(t));
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(days.flat().every(x => /^\d{2}:00$/.test(x.time)));
});

test('ruleDays leaves days without a city empty', () => {
  assert.deepEqual(A.ruleDays({ cities: [null, 'tokyo'] }, C, S)[0], []);
});

test('cleanDays trims AI output to the app format', () => {
  const d = A.cleanDays({ days: [{ items: [{ time: '9:00', title: ' 오사카성 ', yen: 600 }, { time: 'x', title: '', yen: 1 }, { time: '25:00', title: '밤', yen: -5 }] }] }, 2);
  assert.deepEqual(d, [[{ time: '09:00', title: '오사카성', yen: 600 }, { time: '', title: '밤', yen: 0 }], []]);
});

const call = async (body, env = {}, headers = { host: 'a.app', origin: 'https://a.app' }) => {
  const out = {}; const res = { setHeader() {}, status: c => { out.code = c; return res; }, json: b => { out.body = b; } };
  const old = process.env.ANTHROPIC_API_KEY;
  if ('key' in env) process.env.ANTHROPIC_API_KEY = env.key; else delete process.env.ANTHROPIC_API_KEY;
  try { await handler({ method: 'POST', body, headers }, res); } finally { if (old === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = old; }
  return out;
};

test('api/plan rejects bad input, other sites, and says when there is no key', async () => {
  assert.equal((await call({ cities: ['nope'] })).code, 400);
  assert.equal((await call({ cities: Array(15).fill('osaka') })).code, 400);
  assert.equal((await call({ cities: ['osaka'] }, { key: 'k' }, { host: 'a.app', origin: 'https://evil.com' })).code, 403);
  const r = await call({ cities: ['osaka'] });
  assert.equal(r.code, 503); assert.equal(r.body.error, 'nokey');
});

test('api/plan asks Claude with a JSON schema and returns cleaned days', async () => {
  const orig = globalThis.fetch; let sent;
  globalThis.fetch = async (url, opt) => { sent = { url, opt }; return { ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ days: [{ items: [{ time: '10:00', title: '오사카성 · 오사카성공원', yen: 600 }] }, { items: [] }] }) }] }) }; };
  try {
    const r = await call({ cities: ['osaka', 'kyoto'], startDate: '2027-01-20', wish: '맛집 위주' }, { key: 'sk-test' });
    assert.equal(r.code, 200);
    assert.deepEqual(r.body.days, [[{ time: '10:00', title: '오사카성 · 오사카성공원', yen: 600 }], []]);
    const b = JSON.parse(sent.opt.body);
    assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
    assert.equal(sent.opt.headers['x-api-key'], 'sk-test');
    assert.equal(b.model, 'claude-haiku-5-5');
    assert.equal(b.output_config.format.type, 'json_schema');
    assert.match(b.messages[0].content, /Day 1 \(01-20 수\): 오사카/);
    assert.match(b.messages[0].content, /맛집 위주/);
  } finally { globalThis.fetch = orig; }
});

const L = require('../logic.js');
test('stayDate overrides check-in/out dates and syncStays puts hotel times into the right days', () => {
  let p = L.normalizePlan({ startDate: '2027-01-20', cities: ['osaka', 'osaka', 'kyoto', 'kyoto', 'kyoto'],
    stayPick: { kyoto: { name: 'K호텔', yen: 10000, ci: '16:00' } }, stayDate: { osaka: { in: '2027-01-20', out: '2027-01-22' }, nope: { in: '2027-01-20', out: '2027-01-21' }, kyoto: { in: '2027-01-23', out: '2027-01-22' } } }, C);
  assert.deepEqual(Object.keys(p.stayDate), ['osaka']); // 없는 도시·거꾸로 된 날짜는 버림
  assert.equal(L.stayDates(p, 'osaka').custom, true);
  p.days[2].push({ id: 'old', time: '15:00', title: '체크인 · 예전', note: 'stay:in:kyoto', yen: 0, qty: 1 });
  p = L.syncStays(p, C);
  // 호텔을 안 고른 오사카도 "오사카 숙소"로 들어감 (공항 이동은 아래 따로 확인)
  assert.deepEqual(p.days.map(d => d.filter(x => !x.note.startsWith('stay:air:')).map(x => x.time + ' ' + x.title)), [['15:00 체크인 · 오사카 숙소'], [], ['11:00 체크아웃 · 오사카 숙소', '16:00 체크인 · K호텔'], [], ['11:00 체크아웃 · K호텔']]);
  p.stayDate.kyoto = { in: '2027-01-23', out: '2027-01-24' };
  p = L.syncStays(p, C);
  assert.deepEqual(p.days.map(d => d.length), [2, 0, 1, 1, 2]);
});

test('stayTime sets check-in/out times without picking a hotel', () => {
  const p = L.syncStays(L.normalizePlan({ cities: ['tokyo', 'tokyo', 'kyoto'], stayTime: { tokyo: { ci: '14:00', co: 'x' }, nope: { ci: '10:00' } } }, C), C);
  assert.deepEqual(Object.keys(p.stayTime), ['tokyo']);
  assert.deepEqual(p.days.map(d => d.filter(x => !x.note.startsWith('stay:air:')).map(x => x.time + ' ' + x.title)), [['14:00 체크인 · 도쿄 숙소'], [], ['11:00 체크아웃 · 도쿄 숙소']]);
});

test('syncStays adds airport ↔ city routes on the first and last day, without a time', () => {
  let p = L.syncStays(L.normalizePlan({ cities: ['osaka', 'osaka', 'kyoto'] }, C), C);
  const air = p.days.map(d => d.filter(x => x.note.startsWith('stay:air:')).map(x => [x.time, x.title, x.yen]));
  assert.deepEqual(air, [[['', `공항에서 이동 · 간사이공항 → 난바 (난카이 라피트 약 38분)`, 1450]], [], [['', '공항으로 이동 · 교토역 → 간사이공항 (JR 하루카 약 80분)', 3640]]]);
  // 교통비로 계산됨
  assert.equal(L.itemCat(air[0][0][1], C.osaka), 'transport');
  // 다시 맞춰도 하나씩만
  p = L.syncStays(p, C);
  assert.deepEqual(p.days.map(d => d.filter(x => x.note.startsWith('stay:air:')).length), [1, 0, 1]);
  // 그날 직접 쓴 공항 항목이 있으면 넣지 않음
  p.days[0].push({ id: 'me', time: '10:00', title: '간사이공항 도착 · 리무진버스', note: '', yen: 0, qty: 1 });
  p = L.syncStays(p, C);
  assert.deepEqual(p.days[0].filter(x => /공항/.test(x.title)).map(x => x.id), ['me']);
  // Day를 늘리거나 줄여도 그때의 첫날·마지막 날로 옮겨 감
  const where = q => q.days.map((d, i) => d.filter(x => x.note.startsWith('stay:air:')).map(x => i + x.title.slice(0, 7))).flat();
  let q = L.syncStays(L.normalizePlan({ cities: ['osaka', 'osaka', 'kyoto'] }, C), C);
  q = L.syncStays(L.normalizePlan({ ...q, cities: [...q.cities, 'kyoto'], days: [...q.days, []] }, C), C);
  assert.deepEqual(where(q), ['0공항에서 이동', '3공항으로 이동']);
  q = L.syncStays(L.normalizePlan({ ...q, cities: q.cities.slice(0, 2), days: q.days.slice(0, 2) }, C), C);
  assert.deepEqual(where(q), ['0공항에서 이동', '1공항으로 이동']);
  // 하루짜리 일정은 도착만
  const one = L.syncStays(L.normalizePlan({ cities: ['fukuoka'] }, C), C);
  assert.deepEqual(one.days[0].map(x => x.title), ['공항에서 이동 · 후쿠오카공항 → 하카타역 (지하철 공항선 약 5분)']);
});

test('syncStays without a start date uses the nights in the plan', () => {
  const p = L.syncStays(L.normalizePlan({ cities: ['tokyo', 'tokyo', 'tokyo'], stayPick: { tokyo: { name: 'T', yen: 9000 } } }, C));
  assert.deepEqual(p.days.map(d => d.map(x => x.time + ' ' + x.title)), [['15:00 체크인 · T'], [], ['11:00 체크아웃 · T']]);
});

test('pickDays uses only the picked places, spreads them and keeps check-in hours free', () => {
  const want = [...S.osaka.slice(0, 4).map(x => ({ c: 'osaka', k: 'sight', n: x.name })), { c: 'osaka', k: 'eat', n: C.osaka.eats[0].name },
    { c: 'kyoto', k: 'sight', n: S.kyoto[0].name }, { c: 'tokyo', k: 'eat', n: C.tokyo.eats[0].name }];
  const { days, left } = A.pickDays({ cities: ['osaka', 'osaka', 'kyoto'] }, C, S, want, [['14:00', '16:00'], [], []]);
  const titles = days.flat().map(x => x.title);
  const allowed = [...S.osaka, ...S.kyoto, ...C.osaka.eats];
  // 도착·이동·귀국이 아닌 항목은 모두 고른 곳
  titles.filter(t => !/도착|이동|귀국/.test(t)).forEach(t => assert.ok(want.some(w => t.includes(w.n)), t));
  assert.ok(allowed.length);
  // 체크인 시간(14·16시)은 비워 둠
  assert.ok(!days[0].some(x => x.time === '14:00' || x.time === '16:00'));
  // 오사카 관광지 4곳이 모두 들어가고 이틀에 나뉨
  assert.equal(S.osaka.slice(0, 4).filter(s => titles.some(t => t.includes(s.name))).length, 4);
  assert.ok(days[1].some(x => S.osaka.some(s => x.title.includes(s.name))));
  // 일정에 없는 도시(도쿄)는 남김
  assert.deepEqual(left.map(w => w.c), ['tokyo']);
});

test('buildPrompt restricts AI to picked places and fixed check-in times', () => {
  const txt = handler.buildPrompt(['osaka'], '', '', [{ c: 'osaka', k: 'eat', n: '타코야키' }], [[{ time: '15:00', title: '체크인 · 오사카 숙소' }]]);
  assert.match(txt, /고른 곳: 이것만 넣기/);
  assert.match(txt, /15:00 체크인/);
});

test('pickedOf finds places added with + and keeps stays and custom items', () => {
  const plan = { cities: ['osaka', 'kyoto'], days: [
    [{ time: '11:00', title: '간사이공항 도착', note: '' }, { time: '12:00', title: `${C.osaka.eats[0].name} · ${C.osaka.eats[0].area}`, note: '' }, { time: '15:00', title: '체크인 · 오사카 숙소', note: 'stay:in:osaka' }],
    [{ time: '10:00', title: S.kyoto[0].name, note: '' }, { time: '18:00', title: `저녁 ${C.osaka.eats[0].name} · ${C.osaka.eats[0].area}`, note: '' }]] };
  const { want, keep } = A.pickedOf(plan, C, S);
  assert.deepEqual(want, [{ c: 'osaka', k: 'eat', n: C.osaka.eats[0].name }, { c: 'kyoto', k: 'sight', n: S.kyoto[0].name }]); // 같은 곳 두 번은 한 번만
  assert.deepEqual(keep[0].map(x => x.title), ['간사이공항 도착', '체크인 · 오사카 숙소']);
  const r = A.pickDays(plan, C, S, want, [['11:00', '15:00'], []], { frame: false });
  assert.ok(!r.days.flat().some(x => /도착|이동|귀국/.test(x.title)));
  assert.equal(r.days.flat().length, 2);
});
