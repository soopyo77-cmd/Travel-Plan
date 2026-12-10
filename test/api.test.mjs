import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const handler = require('../api/rates.js');
const call = async query => { const out = { headers: {} }; const res = { setHeader: (k, v) => { out.headers[k] = v; }, status: c => { out.code = c; return res; }, json: b => { out.body = b; } }; await handler({ query }, res); return out; };

test('api/rates rejects bad input', async () => {
  assert.equal((await call({ key: 'x', in: '2027-01-20', out: '2027-01-21' })).code, 400);
  assert.equal((await call({ key: 'g1-d1', in: '2027-01-21', out: '2027-01-20' })).code, 400);
});

test('api/rates returns the cheapest nightly rate in yen', async () => {
  const orig = globalThis.fetch; let asked = '';
  globalThis.fetch = async url => { asked = url; return { json: async () => ({ result: { rates: [{ name: 'Booking.com', rate: 47532 }, { name: 'Agoda.com', rate: 43000.4 }, { name: 'Bad', rate: null }] } }) }; };
  try {
    const r = await call({ key: 'g298566-d23985407', in: '2027-01-20', out: '2027-01-21' });
    assert.equal(r.code, 200);
    assert.deepEqual(r.body.min, { site: 'Agoda.com', yen: 43000 });
    assert.equal(r.body.rates.length, 2);
    assert.match(asked, /currency=JPY/);
  } finally { globalThis.fetch = orig; }
});
