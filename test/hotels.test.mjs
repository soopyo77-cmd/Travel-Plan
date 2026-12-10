import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../data.js'); require('../hotels.js');

test('every city has Yeogi hotels sorted by rating, then review count', () => {
  for (const id of Object.keys(window.JTP_CITIES)) {
    const list = window.JTP_HOTELS_SORT(window.JTP_HOTELS[id] || []);
    assert.ok(list.length >= 2 && list.length <= 5, id);
    list.forEach((h, i) => {
      assert.match(h.url, /^https:\/\/www\.yeogi\.com\/overseas-accommodations\/\d+$/, h.name);
      assert.ok(h.rating > 0 && h.rating <= 10 && h.reviews >= 500, h.name);
      if (i) { const p = list[i - 1]; assert.ok(p.rating > h.rating || (p.rating === h.rating && p.reviews >= h.reviews), h.name); }
    });
  }
});

test('hotel link carries the stay dates and 2 guests', () => {
  const h = window.JTP_HOTELS.sapporo[0];
  assert.equal(window.JTP_HOTEL_URL(h, null), h.url);
  assert.equal(window.JTP_HOTEL_URL(h, { checkIn: '2027-01-20', checkOut: '2027-01-22' }), h.url + '?checkIn=2027-01-20&checkOut=2027-01-22&personal=2');
});

test('TripAdvisor keys look right and belong to the city', () => {
  const geo = { sapporo: 'g298560', kanazawa: 'g298115', tokyo: 'g298184', yokohama: 'g298173', nagoya: 'g298106', kyoto: 'g298564', osaka: 'g298566', kobe: 'g298562', nara: 'g298198', hiroshima: 'g298561', fukuoka: 'g298207', kagoshima: 'g298211', naha: 'g298224' };
  for (const [id, list] of Object.entries(window.JTP_HOTELS)) for (const h of list) if (h.ta) assert.ok(h.ta.startsWith(geo[id] + '-d'), h.name);
});

test('Booking link searches the English hotel name with dates and 2 guests', () => {
  const h = window.JTP_HOTELS.osaka.find(x => x.name === '우메다홀릭 호텔');
  const u = new URL(window.JTP_BOOKING_URL(h, { checkIn: '2027-01-30', checkOut: '2027-02-01' }));
  assert.equal(u.hostname, 'www.booking.com');
  assert.equal(u.searchParams.get('ss'), 'Umedaholic Hotel');
  assert.equal(u.searchParams.get('checkin'), '2027-01-30');
  assert.equal(u.searchParams.get('checkout'), '2027-02-01');
  assert.equal(u.searchParams.get('group_adults'), '2');
  for (const list of Object.values(window.JTP_HOTELS)) for (const x of list) assert.ok(x.en, x.name);
});

test('Agoda link opens the hotel with dates and 2 guests', () => {
  const h = window.JTP_HOTELS.osaka.find(x => x.name === '우메다홀릭 호텔');
  const u = new URL(window.JTP_AGODA_URL(h, { checkIn: '2027-01-30', checkOut: '2027-02-01' }));
  assert.equal(u.hostname, 'www.agoda.com');
  assert.equal(u.searchParams.get('hid'), '18456753');
  assert.equal(u.searchParams.get('checkin'), '2027-01-30');
  assert.equal(u.searchParams.get('checkout'), '2027-02-01');
  const all = Object.values(window.JTP_HOTELS).flat();
  assert.ok(all.filter(x => x.ag > 0).length >= 54);
});
