/* 지도 기하·확대 계산 (브라우저: window.JTPM, Node: require) */
(function (root) {
  const P = (lon, lat) => [(lon - 128) * 50, (46 - lat) * 62];
  const POK = (lon, lat) => [150 + (lon - 127.68) * 80, 150 + (26.21 - lat) * 99];
  const BASE = { x: 12, y: 8, w: 912, h: 1008 }; // 2026-12-10: 홋카이도 동쪽·규슈 서쪽·남쪽 섬이 테두리에 잘려 여백을 넓힘(비율 그대로)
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


  /* ---- 지역명 배치: 경계선과 겹치지 않게 ---- */
  // 선분이 사각형과 만나는지 (Liang–Barsky)
  function segHitsRect(x1, y1, x2, y2, r) {
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - r.x0, r.x1 - x1, y1 - r.y0, r.y1 - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return true;
  }
  // 경계선 목록 (현마다 고리별 범위 포함). iso가 '_'로 시작하면 선만 있고 땅이 아님
  function ringIndex(list) {
    const out = [];
    list.forEach(({ iso, rings }) => rings.forEach(pts => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
      out.push({ iso, pts, x0, y0, x1, y1 });
    }));
    return out;
  }
  const rectClear = (idx, r) => {
    for (const g of idx) {
      if (g.x1 < r.x0 || g.x0 > r.x1 || g.y1 < r.y0 || g.y0 > r.y1) continue;
      const p = g.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (segHitsRect(p[j][0], p[j][1], p[i][0], p[i][1], r)) return false;
    }
    return true;
  };
  const regionAt = (idx, x, y) => {
    for (const g of idx) {
      if (g.iso[0] === '_' || x < g.x0 || x > g.x1 || y < g.y0 || y > g.y1) continue;
      if (inside([x, y], g.pts)) return g.iso;
    }
    return null;
  };
  const hits = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  /* items: [{id, iso, ax, ay, r, w, h}] (우선순위 순). 지역 안에 들어가면 가운데, 아니면 바다(없으면 다른 땅 한가운데)에 두고 선으로 연결.
     반환: [{id, cx, cy, out}] — out이면 (ax,ay)에서 상자까지 선을 그림 */
  function placeLabels(idx, items, o) {
    // 한 번 놓아 보고, 연결선이 다른 이름을 지나야만 했던 이름이 있으면 그 이름을 먼저(옆자리도 비워 두고) 다시 놓음 (예: 후쿠오카가 가고시마 자리를 막을 때)
    const stuck = []; let res = placeOnce(idx, items, o, new Set());
    for (let pass = 0; pass < 3; pass++) {
      const more = res.filter(r => r.loose && !stuck.includes(r.id)).map(r => r.id);
      if (!more.length) break;
      stuck.push(...more);
      const order = [...stuck.map(id => items.find(it => it.id === id)), ...items.filter(it => !stuck.includes(it.id))]; // 막혔던 이름부터
      const byId = new Map(placeOnce(idx, order, o, new Set(stuck)).map(r => [r.id, r]));
      res = items.map(it => byId.get(it.id));
    }
    return res;
  }
  function placeOnce(idx, items, o, protect) {
    const placed = [], res = [], leads = []; // leads: 이미 그은 연결선 (다른 이름 상자가 선 위에 앉거나 선이 상자를 지나지 않게)
    const step = o.step, pad = o.pad || 0, B = o.bounds;
    const rectAt = (it, cx, cy) => ({ x0: cx - it.w / 2 - pad, x1: cx + it.w / 2 + pad, y0: cy - it.h / 2 - pad, y1: cy + it.h / 2 + pad });
    const free = (r, strict = true) => !placed.some(q => hits(q, r)) && !(strict && leads.some(s => segHitsRect(s[0], s[1], s[2], s[3], r))) && (!B || (r.x0 >= B.x && r.y0 >= B.y && r.x1 <= B.x + B.w && r.y1 <= B.y + B.h));
    const leadOf = (it, cx, cy) => [it.ax, it.ay, Math.max(cx - it.w / 2, Math.min(it.ax, cx + it.w / 2)), Math.max(cy - it.h / 2, Math.min(it.ay, cy + it.h / 2))];
    const leadClear = l => !placed.some(q => segHitsRect(l[0], l[1], l[2], l[3], q));
    const rest = items.slice(); // 아직 자리를 못 정한 이름들
    for (const it of items) {
      rest.shift();
      let best = null;
      // 1) 지역 안쪽
      const offs = [[0, 0]];
      for (const f of [0.35, 0.7]) for (let a = 0; a < 8; a++) offs.push([Math.cos(a * Math.PI / 4) * it.r * f, Math.sin(a * Math.PI / 4) * it.r * f]);
      for (const [dx, dy] of offs) {
        const cx = it.ax + dx, cy = it.ay + dy, r = rectAt(it, cx, cy);
        if (regionAt(idx, cx, cy) === it.iso && rectClear(idx, r) && free(r)) { best = { cx, cy, r, out: false }; break; }
      }
      // 2) 바깥 (가까운 바다 우선, 다른 땅이면 벌점, 아직 안 놓은 도시 점 바로 옆이면 벌점(그 이름 자리를 막지 않게)).
      //    먼저 연결선이 다른 이름을 지나거나 이름이 다른 선 위에 앉지 않게 찾고, 자리가 없으면 그 조건 없이
      let loose = false;
      for (const strict of [true, false]) {
        if (best) break;
        loose = !strict;
        let score = Infinity;
        for (let k = 1; k <= (o.rings || 10); k++) {
          const d = k * step;
          for (let a = 0; a < 16; a++) {
            const ang = a * Math.PI / 8, cx = it.ax + Math.cos(ang) * (d + it.w / 2 * Math.abs(Math.cos(ang))), cy = it.ay + Math.sin(ang) * (d + it.h / 2 * Math.abs(Math.sin(ang)));
            const r = rectAt(it, cx, cy);
            if (!free(r, strict) || !rectClear(idx, r)) continue;
            const reg = regionAt(idx, cx, cy);
            if (strict && reg !== it.iso && !leadClear(leadOf(it, cx, cy))) continue;
            const near = rest.filter(q => q !== it && protect.has(q.id) && hits(r, { x0: q.ax - q.w - step, x1: q.ax + q.w + step, y0: q.ay - q.h - step, y1: q.ay + q.h + step })).length; // 그 도시 이름이 들어갈 바로 옆자리
            const sc = d + (reg && reg !== it.iso ? (o.landPenalty ?? 3 * step) : 0) + near * 10 * step;
            if (sc < score) { score = sc; best = { cx, cy, r, out: reg !== it.iso }; }
          }
          if (best && score <= d) break;
        }
      }
      if (!best) best = { cx: it.ax, cy: it.ay, r: rectAt(it, it.ax, it.ay), out: false, forced: true };
      placed.push(best.r);
      if (best.out) leads.push(leadOf(it, best.cx, best.cy));
      res.push({ id: it.id, cx: best.cx, cy: best.cy, out: best.out, forced: !!best.forced, loose });
    }
    return res;
  }

  const api = { P, POK, BASE, MAX_Z, cityXY, parsePath, inside, clampVB, zoomAt, panBy, zoomOf, shortName, segHitsRect, ringIndex, rectClear, regionAt, placeLabels };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTPM = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
