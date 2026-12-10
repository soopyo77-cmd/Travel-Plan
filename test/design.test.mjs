import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const D = createRequire(import.meta.url)('../design.js');

test('defaults produce base CSS vars', () => {
  const v = D.designVars(D.designDefaults());
  assert.equal(v['--btn-h'], '44px');
  assert.equal(v['--fz'], '1');
  assert.equal(v['--mapsz'], '100%');
  assert.equal(v['--maph'], '92vh');
  assert.equal(v['--ind'], undefined); // 색은 기본값이면 테마 그대로
});

test('out-of-range sizes are clamped, junk ignored', () => {
  const d = D.normalizeDesign({ size: { btn: 999, fs: 'x', rad: -5 } });
  assert.equal(d.size.btn, 64);
  assert.equal(d.size.fs, 16);
  assert.equal(d.size.rad, 0);
});

test('only #rrggbb colors accepted', () => {
  const d = D.normalizeDesign({ colors: { ind: '#ff0000', ver: 'red', land: 'url(x)', bg: '#ABCDEF', sea: '#000000' } });
  assert.deepEqual(d.colors, { ind: '#ff0000', bg: '#abcdef' });
  assert.equal(D.designVars(d)['--ind'], '#ff0000');
});

test('section order: unknown and duplicates removed, missing appended', () => {
  const d = D.normalizeDesign({ order: ['prep', 'nope', 'prep', 'budget'], hidden: ['budget', 'zzz'] });
  assert.deepEqual(d.order, ['prep', 'budget', 'explore', 'schedule']);
  assert.deepEqual(d.hidden, ['budget']);
});

test('encode/decode roundtrip; bad code throws', () => {
  const d = D.normalizeDesign({ size: { btn: 52 }, colors: { ind: '#112233' }, order: ['schedule'] });
  const code = D.encodeDesign(d);
  assert.ok(code.startsWith('JD1.'));
  assert.deepEqual(D.decodeDesign(' ' + code + '\n'), d);
  assert.throws(() => D.decodeDesign('JD1.@@@'), /디자인 코드를 읽을 수 없어요/);
  assert.throws(() => D.decodeDesign('JP1.abc'), /디자인 코드를 읽을 수 없어요/);
});

test('design code is found even with extra text around it', () => {
  const d = D.normalizeDesign({ size: { btn: 50 } });
  const code = D.encodeDesign(d);
  assert.deepEqual(D.decodeDesign(`내 디자인: ${code} 입니다`), d);
  assert.deepEqual(D.decodeDesign(code + code), d);
});

test('default section order is map, schedule, budget; old default order migrates', () => {
  assert.deepEqual(D.normalizeDesign({}).order, ['explore', 'schedule', 'budget', 'prep']);
  assert.deepEqual(D.normalizeDesign({ order: ['explore', 'budget', 'schedule', 'prep'] }).order, ['explore', 'schedule', 'budget', 'prep']);
});
