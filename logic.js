/* 순수 계산 로직: 화면과 무관하게 재사용 (브라우저: window.JTP, Node: require) */
(function (root) {
  const ERR = '코드를 읽을 수 없어요';
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const arr = v => (Array.isArray(v) ? v : []);
  const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
  let seq = 0;
  const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);

  const CATS = [
    ['flight', '항공'], ['stay', '숙박'], ['food', '식비'],
    ['transport', '교통'], ['sights', '관광'], ['shopping', '쇼핑'],
  ];

  function defaultPlan() {
    return { v: 1, people: 2, rate: 9.4, start: '', stops: [], flightKrw: 0, overrides: {}, days: [[]], checklist: [] };
  }

  function normalizePlan(raw, cities) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const p = defaultPlan();
    p.people = Math.max(1, Math.min(30, Math.round(num(r.people, 2)) || 1));
    p.rate = num(r.rate, 9.4) > 0 ? num(r.rate, 9.4) : 9.4;
    p.start = /^\d{4}-\d{2}-\d{2}$/.test(r.start) ? r.start : '';
    p.flightKrw = Math.max(0, num(r.flightKrw));
    const known = cities || (root.JTP_CITIES || null);
    p.stops = arr(r.stops)
      .filter(s => s && typeof s.city === 'string' && (!known || known[s.city]))
      .map(s => ({ city: s.city, nights: Math.max(0, Math.min(30, Math.round(num(s.nights)))) }));
    const ov = r.overrides && typeof r.overrides === 'object' ? r.overrides : {};
    for (const [k] of CATS) if (ov[k] !== undefined && ov[k] !== '' && ov[k] !== null && Number.isFinite(Number(ov[k]))) p.overrides[k] = Math.max(0, Number(ov[k]));
    p.days = arr(r.days).map(d => arr(d).filter(i => i && typeof i === 'object').map(i => ({
      id: str(i.id, 40) || uid(), title: str(i.title), time: /^\d{2}:\d{2}$/.test(i.time) ? i.time : '',
      note: str(i.note), yen: Math.max(0, num(i.yen)), qty: Math.max(1, Math.min(99, Math.round(num(i.qty, 1)) || 1)),
    })));
    if (!p.days.length) p.days = [[]];
    p.checklist = arr(r.checklist).filter(c => c && typeof c.text === 'string' && c.text.trim())
      .map(c => ({ id: str(c.id, 40) || uid(), text: str(c.text, 80), group: str(c.group, 20) || '기타', done: !!c.done }));
    return p;
  }

  function buildDays(plan) {
    const out = [];
    plan.stops.forEach(s => { for (let i = 0; i < s.nights; i++) out.push({ index: out.length, city: s.city }); });
    const last = plan.stops.length ? plan.stops[plan.stops.length - 1].city : null;
    out.push({ index: out.length, city: last });
    return out;
  }

  function syncDays(plan) {
    const n = buildDays(plan).length;
    const days = plan.days.map(d => d.slice());
    while (days.length < n) days.push([]);
    if (days.length > n) {
      const extra = days.splice(n).flat();
      days[n - 1] = days[n - 1].concat(extra);
    }
    return { ...plan, days };
  }

  /* 모든 금액은 1인 기준. 숙박은 2인 1실 방값의 절반 */
  function estimateBudget(plan, cities) {
    const t = { flight: plan.flightKrw / plan.rate, stay: 0, food: 0, transport: 0, sights: 0, shopping: 0 };
    plan.stops.forEach((s, i) => {
      const c = cities[s.city]; if (!c) return;
      const days = s.nights + (i === plan.stops.length - 1 ? 1 : 0);
      t.stay += s.nights * c.daily.hotel / 2;
      for (const k of ['food', 'transport', 'sights', 'shopping']) t[k] += days * c.daily[k];
    });
    return CATS.map(([key, label]) => {
      const auto = key === 'flight' ? t[key] : Math.round(t[key]);
      const manual = plan.overrides[key] !== undefined;
      return { key, label, auto, manual, yen: manual ? plan.overrides[key] : auto };
    });
  }

  function moveItem(plan, fromDay, fromIdx, toDay, toIdx) {
    const days = plan.days.map(d => d.slice());
    if (!days[fromDay] || !days[toDay] || !days[fromDay][fromIdx]) return plan;
    const [it] = days[fromDay].splice(fromIdx, 1);
    const at = Math.max(0, Math.min(toIdx, days[toDay].length));
    days[toDay].splice(at, 0, it);
    return { ...plan, days };
  }

  /* 시간표: 시간 없는 항목이 맨 위, 나머지는 시간순 (같은 시간이면 원래 순서) */
  const tkey = t => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : -1);
  const sortDay = items => items.map((x, i) => [x, i]).sort((a, b) => tkey(a[0].time) - tkey(b[0].time) || a[1] - b[1]).map(a => a[0]);
  /* 항목을 toDay의 hour 시간대로 옮김 (hour가 null이면 '시간 미정'). 같은 시간대로 옮기면 분은 그대로 */
  function placeItem(plan, fromDay, fromIdx, toDay, hour, beforeId) {
    const days = plan.days.map(d => d.slice());
    if (!days[fromDay] || !days[toDay] || !days[fromDay][fromIdx]) return plan;
    const it = { ...days[fromDay].splice(fromIdx, 1)[0] };
    if (hour === null || hour === undefined) it.time = '';
    else if (!(it.time && +it.time.slice(0, 2) === +hour)) it.time = String(hour).padStart(2, '0') + ':00';
    let at = beforeId ? days[toDay].findIndex(x => x.id === beforeId) : -1;
    if (at < 0) at = days[toDay].length;
    days[toDay].splice(at, 0, it);
    days[toDay] = sortDay(days[toDay]);
    return { ...plan, days };
  }

  /* 공유 코드: JSON → deflate-raw → base64url */
  async function pipe(bytes, Stream) {
    const s = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  const b64 = u8 => { let s = ''; u8.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  async function encodePlan(plan) {
    const bytes = new TextEncoder().encode(JSON.stringify(plan));
    return 'JP1.' + b64(await pipe(bytes, CompressionStream));
  }

  async function decodePlan(code, cities) {
    try {
      const c = String(code || '').replace(/\s+/g, '');
      const m = c.match(/JP1\.([A-Za-z0-9_-]+)/);
      if (!m) throw 0;
      const json = new TextDecoder().decode(await pipe(unb64(m[1]), DecompressionStream));
      return normalizePlan(JSON.parse(json), cities);
    } catch (e) { throw new Error(ERR); }
  }

  const yenToKrw = (yen, rate) => Math.round(yen * rate);
  const fmtYen = y => '¥' + Math.round(y).toLocaleString('ko-KR');
  const fmtKrw = w => Math.round(w).toLocaleString('ko-KR') + '원';

  const api = { CATS, uid, defaultPlan, normalizePlan, buildDays, syncDays, estimateBudget, moveItem, sortDay, placeItem, encodePlan, decodePlan, yenToKrw, fmtYen, fmtKrw };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
