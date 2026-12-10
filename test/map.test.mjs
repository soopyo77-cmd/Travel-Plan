import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../map.js');
const C = require('../data.js');
const PREFS = require('../prefectures.js');

test('47 prefectures with Korean names and paths', () => {
  assert.equal(PREFS.length, 47);
  assert.equal(new Set(PREFS.map(p => p.iso)).size, 47);
  for (const p of PREFS) { assert.ok(p.ko && p.d.startsWith('M'), p.iso); }
  assert.equal(PREFS.find(p => p.iso === 'JP-13').ko, '도쿄도');
});

test('every city lies inside its own prefecture', () => {
  for (const [id, c] of Object.entries(C)) {
    const pref = PREFS.find(p => p.iso === c.pref);
    assert.ok(pref, id);
    const pt = M.cityXY(c, id);
    assert.ok(M.parsePath(pref.d).some(r => M.inside(pt, r)), `${id} not in ${c.pref}`);
  }
});

test('zoom keeps the anchor point fixed and clamps', () => {
  const cx = M.BASE.x + M.BASE.w / 2, cy = M.BASE.y + M.BASE.h / 2;
  const vb = M.zoomAt(M.BASE, 2, cx, cy);
  assert.equal(M.zoomOf(vb), 2);
  // 중앙 고정점은 그대로
  assert.ok(Math.abs(vb.x + vb.w / 2 - cx) < 1e-9);
  const out = M.zoomAt(M.BASE, 0.5, 100, 100);
  assert.deepEqual(out, M.BASE);
  assert.equal(M.zoomOf(M.zoomAt(M.BASE, 1000, 400, 400)), M.MAX_Z);
});

test('pan stays inside the map', () => {
  const vb = M.zoomAt(M.BASE, 4, 400, 400);
  const far = M.panBy(vb, 99999, 99999);
  assert.equal(far.x, M.BASE.x); assert.equal(far.y, M.BASE.y);
  assert.deepEqual(M.panBy(M.BASE, 50, 50), M.BASE);
});

test('every prefecture label point sits inside the prefecture', () => {
  for (const p of PREFS) {
    assert.ok(M.parsePath(p.d).some(r => M.inside([p.lx, p.ly], r)), p.iso + ' ' + p.ko);
    assert.ok(p.lr > 0, p.iso);
  }
});

test('shortName drops 현/부 and 도쿄도 but keeps 홋카이도', () => {
  assert.equal(M.shortName('가나가와현'), '가나가와');
  assert.equal(M.shortName('오사카부'), '오사카');
  assert.equal(M.shortName('도쿄도'), '도쿄');
  assert.equal(M.shortName('홋카이도'), '홋카이도');
});

test('labels never cross a boundary and never overlap', () => {
  const idx = M.ringIndex(PREFS.map(p => ({ iso: p.iso, rings: M.parsePath(p.d) })));
  for (const u of [0.25, 0.4, 0.8]) {
    const items = PREFS.map(p => ({ id: p.iso, iso: p.iso, ax: p.lx, ay: p.ly, r: p.lr, w: M.shortName(p.ko).length * 12 * u, h: 15 * u }));
    const res = M.placeLabels(idx, items, { step: 10 * u, pad: 2 * u, bounds: M.BASE, rings: 14 });
    const boxes = res.map((p, i) => ({ x0: p.cx - items[i].w / 2, x1: p.cx + items[i].w / 2, y0: p.cy - items[i].h / 2, y1: p.cy + items[i].h / 2 }));
    res.forEach((p, i) => { if (!p.forced) assert.ok(M.rectClear(idx, boxes[i]), `${p.id} @${u}`); });
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), `${res[i].id}/${res[j].id} @${u}`);
    }
    assert.ok(res.filter(p => p.forced).length === 0, `forced @${u}`);
  }
});
