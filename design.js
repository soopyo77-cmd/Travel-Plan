/* 디자인 설정: 값 정의·보정·CSS 변수 변환 (브라우저: window.JTPD, Node: require) */
(function (root) {
  const SIZES = [
    { k: 'btn', label: '버튼 높이', min: 32, max: 64, step: 2, def: 44, unit: 'px' },
    { k: 'fs', label: '글자 크기', min: 13, max: 20, step: 1, def: 16, unit: 'px' },
    { k: 'rad', label: '모서리 둥글기', min: 0, max: 2.5, step: 0.25, def: 1, unit: '배' },
    { k: 'pad', label: '여백', min: 0.4, max: 1.8, step: 0.1, def: 1, unit: '배' },
    { k: 'mapsz', label: '지도 너비', min: 50, max: 100, step: 1, def: 100, unit: '%' },
    { k: 'mapvh', label: '지도 최대 높이 (화면 대비)', min: 40, max: 100, step: 2, def: 92, unit: '%' },
    { k: 'donut', label: '예산 그래프 크기', min: 200, max: 520, step: 10, def: 320, unit: 'px' },
  ];
  const COLORS = [
    { k: 'bg', label: '배경', css: '--bg', light: '#ffffff' },
    { k: 'alt', label: '줄무늬 배경', css: '--alt', light: '#f5f5f5' },
    { k: 'card', label: '카드 배경', css: '--card', light: '#fafafa' },
    { k: 'ink', label: '글자', css: '--ink', light: '#111111' },
    { k: 'ind', label: '주 색 (버튼·제목)', css: '--ind', light: '#111111' },
    { k: 'ver', label: '강조색 (선택·경로)', css: '--ver', light: '#000000' },
    { k: 'land', label: '지도 땅', css: '--land', light: '#ffffff' },
  ];
  const SECTIONS = [
    { k: 'explore', label: '지도 · 도시 정보' }, { k: 'schedule', label: '일정표' },
    { k: 'budget', label: '예산' }, { k: 'prep', label: '준비물 · 공유' },
  ];
  const ERR = '디자인 코드를 읽을 수 없어요';
  const HEX = /^#[0-9a-f]{6}$/i;

  function designDefaults() {
    const size = {}; SIZES.forEach(s => { size[s.k] = s.def; });
    return { v: 1, size, colors: {}, order: SECTIONS.map(s => s.k), hidden: [] };
  }

  function normalizeDesign(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const d = designDefaults();
    const sz = r.size && typeof r.size === 'object' ? r.size : {};
    SIZES.forEach(s => {
      const n = Number(sz[s.k]);
      if (sz[s.k] !== undefined && sz[s.k] !== '' && Number.isFinite(n)) d.size[s.k] = Math.min(s.max, Math.max(s.min, n));
    });
    const cl = r.colors && typeof r.colors === 'object' ? r.colors : {};
    COLORS.forEach(c => { if (typeof cl[c.k] === 'string' && HEX.test(cl[c.k])) d.colors[c.k] = cl[c.k].toLowerCase(); });
    const keys = SECTIONS.map(s => s.k);
    const order = [];
    (Array.isArray(r.order) ? r.order : []).forEach(k => { if (keys.includes(k) && !order.includes(k)) order.push(k); });
    keys.forEach(k => { if (!order.includes(k)) order.push(k); });
    // 2026-12-10 기본 순서를 지도 → 일정표 → 예산으로 바꿈. 예전 기본 순서를 그대로 쓰던 저장값도 새 순서로
    d.order = order.join() === 'explore,budget,schedule,prep' ? keys.slice() : order;
    d.hidden = [...new Set((Array.isArray(r.hidden) ? r.hidden : []).filter(k => keys.includes(k)))];
    return d;
  }

  function designVars(d) {
    const s = d.size, v = {
      '--btn-h': s.btn + 'px', '--fz': String(s.fs / 16), '--rad': String(s.rad), '--pad': String(s.pad),
      '--mapsz': s.mapsz + '%', '--maph': s.mapvh + 'vh', '--donut': s.donut + 'px',
    };
    COLORS.forEach(c => { if (d.colors[c.k]) v[c.css] = d.colors[c.k]; });
    return v;
  }

  const encodeDesign = d => 'JD1.' + btoa(JSON.stringify(d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function decodeDesign(code) {
    try {
      const parts = String(code || '').replace(/\s+/g, '').split('JD1.'); // 앞뒤에 다른 글자가 붙어도 마지막 코드를 읽음
      const m = parts.length > 1 && parts[parts.length - 1].match(/^([A-Za-z0-9_-]+)/);
      if (!m) throw 0;
      return normalizeDesign(JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
    } catch (e) { throw new Error(ERR); }
  }

  const api = { SIZES, COLORS, SECTIONS, designDefaults, normalizeDesign, designVars, encodeDesign, decodeDesign };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTPD = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
