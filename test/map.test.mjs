import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../map.js');
const C = require('../data.js');

const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };

test('every city gets a region', () => {
  const { out } = M.regions(C);
  for (const id of Object.keys(C)) assert.ok(out[id] && out[id].length >= 1, id);
});

test('regions partition the land (areas add up)', () => {
  const { out, islands } = M.regions(C);
  const land = islands.reduce((s, p) => s + M.area(p), 0);
  const parts = Object.entries(out).filter(([id]) => id !== 'naha').flatMap(([, ps]) => ps).reduce((s, p) => s + M.area(p), 0);
  assert.ok(Math.abs(land - parts) / land < 0.01, `${land} vs ${parts}`);
});

test('each city lies inside its own region', () => {
  const { out } = M.regions(C);
  for (const id of Object.keys(C)) {
    const pt = M.cityXY(C[id], id);
    assert.ok(out[id].some(p => inside(pt, p)), id);
  }
});

test('clipCloser keeps the side nearer to a', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const r = M.clipCloser(sq, [2, 5], [8, 5]);
  assert.equal(M.area(r), 50);
});

test('Hokkaido belongs only to Sapporo, Honshu not to Sapporo or Fukuoka', () => {
  const { out, islands } = M.regions(C);
  const [honshu, kyushu, , hokkaido] = islands;
  assert.ok(Math.abs(out.sapporo.reduce((s, p) => s + M.area(p), 0) - M.area(hokkaido)) < 1);
  assert.equal(out.sapporo.length, 1);
  assert.ok(Math.abs(out.fukuoka.reduce((s, p) => s + M.area(p), 0) - M.area(kyushu)) < 1);
  for (const id of ['tokyo', 'kyoto', 'hiroshima']) assert.ok(out[id].length >= 1);
});
