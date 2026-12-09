/* 지도 기하·확대 계산 (브라우저: window.JTPM, Node: require) */
(function (root) {
  const P = (lon, lat) => [(lon - 128) * 50, (46 - lat) * 62];
  const POK = (lon, lat) => [150 + (lon - 127.68) * 80, 150 + (26.21 - lat) * 99];
  const BASE = { x: 40, y: 0, w: 860, h: 950 };
  const MAX_Z = 14;

  const cityXY = (c, id) => (id === 'naha' ? POK : P)(c.lon, c.lat);

  /* "M1,2L3,4Z..." → [[ [x,y], ... ], ...] */
  const parsePath = d => d.split('M').filter(Boolean).map(seg => seg.replace('Z', '').split('L').map(p => p.split(',').map(Number)));

  function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  /* 화면 비율을 지킨 채 viewBox를 범위 안으로 */
  function clampVB(vb) {
    const z = Math.min(MAX_Z, Math.max(1, BASE.w / vb.w));
    const w = BASE.w / z, h = BASE.h / z;
    const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
    const x = Math.min(BASE.x + BASE.w - w, Math.max(BASE.x, cx - w / 2));
    const y = Math.min(BASE.y + BASE.h - h, Math.max(BASE.y, cy - h / 2));
    return { x, y, w, h };
  }

  /* (px,py) 지도 좌표를 고정점으로 factor배 확대 */
  function zoomAt(vb, factor, px, py) {
    const w = vb.w / factor, h = vb.h / factor;
    return clampVB({ x: px - (px - vb.x) / factor, y: py - (py - vb.y) / factor, w, h });
  }

  const panBy = (vb, dx, dy) => clampVB({ ...vb, x: vb.x - dx, y: vb.y - dy });
  const zoomOf = vb => BASE.w / vb.w;
  const shortName = ko => (ko === '홋카이도' ? ko : ko === '도쿄도' ? '도쿄' : ko.replace(/(현|부)$/, ''));

  const api = { P, POK, BASE, MAX_Z, cityXY, parsePath, inside, clampVB, zoomAt, panBy, zoomOf, shortName };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTPM = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
