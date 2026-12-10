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

  /* 기준 환율: 1엔 = RATE원 (한국무역협회 2026-12-08 고시 100엔 = 818.6원) */
  const RATE = 8.186, RATE_AT = '2026-12-08';
  function defaultPlan() {
    return { v: 1, people: 2, rate: RATE, flightKrw: 0, overrides: {}, days: [[]], cities: [null], checklist: [] };
  }

  function normalizePlan(raw, cities) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const p = defaultPlan();
    p.people = Math.max(1, Math.min(30, Math.round(num(r.people, 2)) || 1));
    p.rate = num(r.rate, RATE) > 0 ? num(r.rate, RATE) : RATE;
    if (p.rate === 9.4) p.rate = RATE;
    p.rateManual = !!r.rateManual; // 직접 고친 환율이면 실시간 환율로 덮어쓰지 않음 // 예전 기본값(940원)을 그대로 쓰던 계획은 새 기준 환율로
    p.flightKrw = Math.max(0, num(r.flightKrw));
    p.cashPct = Math.max(0, Math.min(100, Math.round(num(r.cashPct, 30)))); // 현지 경비 중 현금으로 낼 비율(%)
    p.stayOnSite = !!r.stayOnSite; // 숙박비를 현지에서 결제하면 환전 계획에 포함
    p.startDate = isYmd(r.startDate) ? r.startDate : ''; // 출발 날짜(Day 1). 호텔 가격 링크에 날짜를 넣을 때 씀
    const known = cities || (root.JTP_CITIES || null);
    const ok = c => typeof c === 'string' && (!known || !!known[c]);
    // 도시별로 고른 호텔과 실제 1박 요금(엔, 1실). 예산의 숙박비에 그 도시 평균 대신 씀
    p.stayPick = {};
    const sp = r.stayPick && typeof r.stayPick === 'object' ? r.stayPick : {};
    const hm = v => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
    for (const [c, v] of Object.entries(sp)) if (ok(c) && v && num(v.yen) > 0) p.stayPick[c] = { name: str(v.name, 80), yen: Math.round(num(v.yen)), site: str(v.site, 40), at: isYmd(v.at) ? v.at : '', ci: hm(v.ci), co: hm(v.co) };
    // 도시별로 직접 정한 체크인·체크아웃 날짜(없으면 출발 날짜와 일정으로 계산)
    p.stayDate = {};
    const sdt = r.stayDate && typeof r.stayDate === 'object' ? r.stayDate : {};
    for (const [c, v] of Object.entries(sdt)) if (ok(c) && v && isYmd(v.in) && isYmd(v.out) && v.out > v.in && dayDiff(v.in, v.out) <= 30) p.stayDate[c] = { in: v.in, out: v.out };
    // 도시별 체크인·체크아웃 시간(호텔을 안 골라도). 없으면 고른 호텔의 시간, 그것도 없으면 15:00·11:00
    p.stayTime = {};
    const stt = r.stayTime && typeof r.stayTime === 'object' ? r.stayTime : {};
    for (const [c, v] of Object.entries(stt)) if (ok(c) && v && (hm(v.ci) || hm(v.co))) p.stayTime[c] = { ci: hm(v.ci), co: hm(v.co) };
    // 날짜별 도시. 예전 형식(stops: 도시·박수)은 날짜별로 풀어서 받음
    let dc = arr(r.cities).map(c => (ok(c) ? c : null));
    if (!Array.isArray(r.cities) && Array.isArray(r.stops)) {
      const st = r.stops.filter(s => s && ok(s.city)).map(s => ({ city: s.city, n: Math.max(0, Math.min(30, Math.round(num(s.nights)))) }));
      st.forEach(s => { for (let i = 0; i < s.n; i++) dc.push(s.city); });
      if (st.length) dc.push(st[st.length - 1].city);
    }
    const ov = r.overrides && typeof r.overrides === 'object' ? r.overrides : {};
    for (const [k] of CATS) if (ov[k] !== undefined && ov[k] !== '' && ov[k] !== null && Number.isFinite(Number(ov[k]))) p.overrides[k] = Math.max(0, Number(ov[k]));
    p.days = arr(r.days).map(d => arr(d).filter(i => i && typeof i === 'object').map(i => ({
      id: str(i.id, 40) || uid(), title: str(i.title), time: /^\d{2}:\d{2}$/.test(i.time) ? i.time : '',
      note: str(i.note), yen: Math.max(0, num(i.yen)), qty: Math.max(1, Math.min(99, Math.round(num(i.qty, 1)) || 1)),
    })));
    const n = Math.min(60, Math.max(1, p.days.length, dc.length));
    while (p.days.length < n) p.days.push([]);
    if (p.days.length > n) { const extra = p.days.splice(n).flat(); p.days[n - 1] = p.days[n - 1].concat(extra); }
    dc = dc.slice(0, n);
    while (dc.length < n) dc.push(dc.length ? dc[dc.length - 1] : null);
    p.cities = dc;
    p.checklist = arr(r.checklist).filter(c => c && typeof c.text === 'string' && c.text.trim())
      .map(c => ({ id: str(c.id, 40) || uid(), text: str(c.text, 80), group: str(c.group, 20) || '기타', done: !!c.done }));
    return p;
  }

  /* 날짜: 'YYYY-MM-DD' 문자열로만 다룸(시간대 영향 없게 UTC로 계산) */
  function isYmd(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v;
  }
  const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  /* 그 도시에서 처음 묵는 구간의 체크인·체크아웃. 밤 i는 cities[i]에서 잠(마지막 날 제외).
     출발 날짜가 없으면 null, 그 도시에서 자는 밤이 없으면 출발일 1박 */
  function stayDates(plan, city) {
    const o = plan.stayDate && plan.stayDate[city];
    if (o && isYmd(o.in) && isYmd(o.out) && o.out > o.in) return { checkIn: o.in, checkOut: o.out, nights: dayDiff(o.in, o.out), inPlan: true, custom: true };
    if (!isYmd(plan.startDate)) return null;
    const nights = plan.cities.slice(0, Math.max(0, plan.cities.length - 1));
    const a = nights.indexOf(city);
    if (a < 0) return { checkIn: plan.startDate, checkOut: addDays(plan.startDate, 1), nights: 1, inPlan: false };
    let b = a; while (b + 1 < nights.length && nights[b + 1] === city) b++;
    return { checkIn: addDays(plan.startDate, a), checkOut: addDays(plan.startDate, b + 1), nights: b - a + 1, inPlan: true };
  }

  /* 연속된 같은 도시를 묶음: [{city, days}] */
  function stopsOf(plan) {
    const out = [];
    plan.cities.forEach(c => { if (!c) return; const l = out[out.length - 1]; if (l && l.city === c) l.days++; else out.push({ city: c, days: 1 }); });
    return out;
  }

  /* 모든 금액은 1인 기준. 숙박은 2인 1실 방값의 절반 */
  /* 그 도시 1박 방값(엔, 2인 1실): 고른 호텔의 실제 요금, 없으면 도시 평균 */
  const nightYen = (plan, id, c) => (plan.stayPick && plan.stayPick[id] ? plan.stayPick[id].yen : c.daily.hotel);
  /* 일정표 항목을 예산 항목으로 나눔: 도시 대표음식 이름 → 식비, 그다음 낱말로 판단. 나머지는 관광 */
  const RX = [
    ['transport', /이동|공항|전철|지하철|버스|택시|JR|신칸센|라피트|하루카|패스|열차|기차|페리|→/],
    ['stay', /체크인|체크아웃|호텔|숙소|료칸/],
    ['food', /점심|저녁|아침|브런치|식사|카페|디저트|라멘|스시|초밥|야키|덮밥|소바|우동|맛집|이자카야|맥주|시장 .*(해산물|꼬치|간식)/],
    ['shopping', /쇼핑|기념품|돈키호테|아울렛|면세|드럭|백화점/],
  ];
  function itemCat(title, city) {
    const t = String(title || '');
    if (city && [...(city.eats || []), ...(city.foods || [])].some(e => t.includes(e.name))) return 'food'; // 대표음식·맛집
    for (const [k, rx] of RX) if (rx.test(t)) return k;
    return 'sights';
  }

  /* 1인 예산. 숙박은 박수 × (고른 호텔 또는 도시 평균) / 2.
     식비·교통·관광은 일정표 항목 금액의 합계만(빈 날에 평균을 넣지 않음, 사용자 요청).
     쇼핑은 자동값 없음(0원), 예산 표에 직접 적은 금액만.
     숙소 항목(체크인 등)·쇼핑 항목의 금액은 숙박비·쇼핑 평균과 겹치므로 더하지 않음 */
  const FROM_PLAN = { food: 1, transport: 1, sights: 1 };
  function estimateBudget(plan, cities) {
    const t = { flight: plan.flightKrw / plan.rate, stay: 0, food: 0, transport: 0, sights: 0, shopping: 0 };
    const src = { food: { items: 0 }, transport: { items: 0 }, sights: { items: 0 }, shopping: { ask: true } };
    const n = plan.days.length;
    plan.days.forEach((items, i) => {
      const id = plan.cities[i], c = id && cities[id];
      if (c && i < n - 1) t.stay += nightYen(plan, id, c) / 2; // 마지막 날은 숙박 없음
      // 쇼핑은 사람마다 너무 달라 평균을 넣지 않음: 직접 적은 금액만(기본 0원, 2026-12-10 사용자 결정)
      for (const it of items || []) {
        const y = (it.yen || 0) * (it.qty || 1); if (!y) continue;
        const k = itemCat(it.title, c); if (!FROM_PLAN[k]) continue;
        t[k] += y; src[k].items++;
      }
    });
    return CATS.map(([key, label]) => {
      const auto = key === 'flight' ? t[key] : Math.round(t[key]);
      const manual = plan.overrides[key] !== undefined;
      return { key, label, auto, manual, yen: manual ? plan.overrides[key] : auto, src: src[key] || null };
    });
  }


  /* 2단계: 쓰는 곳(예산) → 내는 방법(환전 계획). 금액은 엔화
     현지 경비 = 식비+교통+관광+쇼핑(+숙박, 현지 결제일 때)
     교통은 IC카드 충전, 나머지를 현금 비율대로 현금(1,000엔 단위 올림) / 카드로 나눔 */
  function cashPlan(plan, rows) {
    const y = k => (rows.find(r => r.key === k) || { yen: 0 }).yen;
    const local = y('food') + y('transport') + y('sights') + y('shopping') + (plan.stayOnSite ? y('stay') : 0);
    const ic = Math.round(y('transport'));
    const rest = Math.max(0, local - ic);
    const cash = Math.min(Math.ceil(rest * plan.cashPct / 100 / 1000) * 1000, Math.ceil(rest / 1000) * 1000);
    return { local: Math.round(local), ic, cash, card: Math.max(0, Math.round(rest - cash)) };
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

  /* 묵는 도시마다 체크인·체크아웃을 일정표에 넣음(note 'stay:'로 표시해 다시 계산할 때 바꿔 끼움). 호텔을 안 골랐으면 "○○ 숙소".
     출발 날짜가 있으면 숙박 날짜로 Day를 찾고, 없으면 일정에서 그 도시에 처음 묵는 밤으로 찾음. names: 도시 id → 한국어 이름 */
  const STAY = 'stay:', CI = '15:00', CO = '11:00';
  const stayTimes = (plan, city) => { const t = (plan.stayTime || {})[city] || {}, h = (plan.stayPick || {})[city] || {}; return { ci: t.ci || h.ci || CI, co: t.co || h.co || CO }; };
  function syncStays(plan, names) {
    const days = plan.days.map(d => d.filter(it => !String(it.note || '').startsWith(STAY)));
    const n = days.length, nights = plan.cities.slice(0, Math.max(0, n - 1));
    const cities = [...new Set([...nights.filter(Boolean), ...Object.keys(plan.stayDate || {}), ...Object.keys(plan.stayPick || {})])];
    for (const city of cities) {
      const pk = (plan.stayPick || {})[city], tm = stayTimes(plan, city);
      const h = { name: pk ? pk.name : `${(names && names[city] && names[city].name) || ''} 숙소`.trim(), ci: tm.ci, co: tm.co };
      const sd = stayDates(plan, city);
      let a = -1, b = -1;
      if (sd && sd.inPlan && isYmd(plan.startDate)) { a = dayDiff(plan.startDate, sd.checkIn); b = dayDiff(plan.startDate, sd.checkOut); }
      else { a = nights.indexOf(city); if (a < 0) continue; b = a; while (b + 1 < nights.length && nights[b + 1] === city) b++; b++; }
      const add = (di, time, kind, word) => { if (di >= 0 && di < n && !days[di].some(x => x.title.startsWith(word) && !/[가-힣A-Za-z0-9]/.test(x.title.charAt(word.length)))) days[di].push( // 직접 넣은 체크인이 있으면 겹쳐 넣지 않음
        { id: uid(), time, title: `${word} · ${h.name}`, note: STAY + kind + ':' + city, yen: 0, qty: 1 }); };
      add(a, h.ci || CI, 'in', '체크인'); add(b, h.co || CO, 'out', '체크아웃');
    }
    // 공항 ↔ 시내 이동(2026-12-10 사용자 요청): 첫날 공항 → 시내, 마지막 날 시내 → 공항. 비행 시간이 유동적이라 시간은 비워 두고 노선만 고정.
    // 그날 직접 쓴 '공항' 항목이 있으면 넣지 않음
    const air = id => names && names[id] && names[id].air;
    const own = di => days[di].some(x => /공항/.test(x.title) && !String(x.note || '').startsWith(STAY));
    const c0 = plan.cities[0] || plan.cities.find(Boolean), a0 = air(c0);
    if (n && a0 && !own(0)) days[0].push({ id: uid(), time: '', title: `${a0.ap} → ${a0.to} (${a0.way} 약 ${a0.min}분)`, note: STAY + 'air:in:' + c0, yen: a0.yen, qty: 1 });
    const cl = plan.cities[n - 1] || plan.cities[n - 2], al = air(cl);
    if (n > 1 && al && !own(n - 1)) days[n - 1].push({ id: uid(), time: '', title: `${al.to} → ${al.ap} (${al.way} 약 ${al.min}분)`, note: STAY + 'air:out:' + cl, yen: al.yen, qty: 1 });
    return { ...plan, days: days.map(sortDay) };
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

  /* 현지에서 쓸 돈(교통·식비·관광·쇼핑, 숙박·항공은 미리 결제) + 환전 추천(10% 여유, 1,000엔 단위 올림). 2026-12-10 사용자 요청 */
  const LOCAL = ['transport', 'food', 'sights', 'shopping'];
  function localCash(rows) { const yen = rows.filter(r => LOCAL.includes(r.key)).reduce((a, r) => a + r.yen, 0); return { yen, exchange: Math.ceil(yen * 1.1 / 1000) * 1000 }; }
  const yenToKrw = (yen, rate) => Math.round(yen * rate);
  const fmtYen = y => '¥' + Math.round(y).toLocaleString('ko-KR');
  const r100 = w => Math.round(w / 100) * 100; // 원화는 100원 단위까지
  const fmtKrw = w => r100(w).toLocaleString('ko-KR') + '원';

  const api = { localCash, itemCat, syncStays, stayTimes, STAY_CI: CI, STAY_CO: CO, dayDiff, nightYen, isYmd, addDays, stayDates, RATE, RATE_AT, CATS, cashPlan, uid, defaultPlan, normalizePlan, stopsOf, estimateBudget, moveItem, sortDay, placeItem, encodePlan, decodePlan, yenToKrw, fmtYen, fmtKrw, r100 };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
