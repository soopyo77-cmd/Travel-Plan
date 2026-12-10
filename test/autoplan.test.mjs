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
  assert.ok(!days[2].some(x => /체크인/.test(x.title))); // 고른 호텔은 syncStays가 넣음
  assert.ok(days[0].some(x => x.title === '체크인 · 숙소'));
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
  p = L.syncStays(p);
  assert.deepEqual(p.days.map(d => d.map(x => x.time + ' ' + x.title)), [[], [], ['16:00 체크인 · K호텔'], [], ['11:00 체크아웃 · K호텔']]);
  p.stayDate.kyoto = { in: '2027-01-23', out: '2027-01-24' };
  p = L.syncStays(p);
  assert.deepEqual(p.days.map(d => d.length), [0, 0, 0, 1, 1]);
});

test('syncStays without a start date uses the nights in the plan', () => {
  const p = L.syncStays(L.normalizePlan({ cities: ['tokyo', 'tokyo', 'tokyo'], stayPick: { tokyo: { name: 'T', yen: 9000 } } }, C));
  assert.deepEqual(p.days.map(d => d.map(x => x.time + ' ' + x.title)), [['15:00 체크인 · T'], [], ['11:00 체크아웃 · T']]);
});
