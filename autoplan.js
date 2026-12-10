/* 일정 자동 작성: 무료 규칙 기반 일정 + AI 결과 정리 (브라우저: window.JTP_AUTO, Node: require)
   - ruleDays: 앱에 있는 관광지·대표음식으로 Day마다 오전 관광 → 점심 → 오후 관광 → 저녁을 채움(키 없음)
   - cleanDays: AI가 돌려준 일정을 앱 형식으로 다듬음(시간 HH:00 형식, 글자 수·금액 제한) */
(function (root) {
  const it = (time, title, yen = 0) => ({ time, title, yen: Math.max(0, Math.round(yen || 0)) });
  const label = x => (x.area && !x.name.includes(x.area) ? `${x.name} · ${x.area}` : x.name);
  const LIGHT = /디저트|카페|체험/; // 저녁 식사로는 맞지 않는 음식

  function ruleDays(plan, C, S) {
    const cities = (plan && plan.cities) || [], n = cities.length, ptr = {};
    const pick = (city, key, list) => {
      const k = city + ':' + key, i = ptr[k] || 0; ptr[k] = i + 1;
      return list && i < list.length ? list[i] : null;
    };
    const sight = (city, time) => { const s = pick(city, 's', S && S[city]); return s ? it(time, label(s), s.yen) : it(time, `자유 시간 · ${C[city].name} 산책·쇼핑`); };
    const used = new Set();
    const meal = (city, time, what) => {
      const list = C[city].eats || [];
      const e = list.find(x => !used.has(x) && !(what === '저녁' && LIGHT.test(x.kind))) || list.find(x => !used.has(x));
      if (e) used.add(e);
      return e ? it(time, `${what} ${label(e)}`, e.yen) : it(time, `${what} 근처 맛집 찾아보기`); };
    // 체크인·체크아웃은 앱이 묵는 도시마다 따로 넣으므로(logic.syncStays) 여기선 빼기
    const stay = () => null;

    return cities.map((city, d) => {
      if (!city || !C[city]) return [];
      const name = C[city].name, prev = d > 0 ? cities[d - 1] : null;
      const first = d === 0, last = n > 1 && d === n - 1, moved = !first && prev && prev !== city && C[prev];
      if (last) return [sight(city, '10:00'), meal(city, '12:00', '점심'), it('15:00', '공항으로 이동 · 귀국')];
      if (first) return [it('11:00', `${name} 도착 · 숙소에 짐 맡기기`), meal(city, '13:00', '점심'), stay(city), sight(city, '16:00'), meal(city, '19:00', '저녁')].filter(Boolean);
      if (moved) return [it('10:00', `${C[prev].name} → ${name} 이동`), meal(city, '12:00', '점심'), stay(city), sight(city, '16:00'), meal(city, '19:00', '저녁')].filter(Boolean);
      return [sight(city, '10:00'), meal(city, '12:00', '점심'), sight(city, '14:00'), sight(city, '16:00'), meal(city, '19:00', '저녁')];
    });
  }

  /* 일정표에 +로 넣은 대표음식·관광지 찾기 → want [{c, k:'eat'|'sight', n}] (나머지 항목은 keep에 그대로)
     숙소 체크인·체크아웃(note stay: 또는 제목이 체크인/체크아웃으로 시작)과 직접 쓴 항목은 keep */
  const STAYT = /^(체크인|체크아웃)(\s|·|→|$)/;
  function pickedOf(plan, C, S) {
    const cities = (plan && plan.cities) || [], want = [], keep = [], seen = new Set();
    const find = (city, title) => {
      if (!city || !C[city]) return null;
      let best = null;
      for (const e of [...(C[city].eats || []), ...(C[city].foods || [])]) if (title.includes(e.name) && (!best || e.name.length > best.n.length)) best = { c: city, k: 'eat', n: e.name };
      for (const s of (S && S[city]) || []) if (title.includes(s.name) && (!best || s.name.length > best.n.length)) best = { c: city, k: 'sight', n: s.name };
      return best;
    };
    ((plan && plan.days) || []).forEach((items, d) => {
      keep.push([]);
      for (const x of items || []) {
        const t = String(x.title || '');
        if (String(x.note || '').startsWith('stay:') || STAYT.test(t)) { keep[d].push(x); continue; }
        let w = find(cities[d], t);
        if (!w) for (const c of Object.keys(C)) { if (cities.includes(c) && (w = find(c, t))) break; }
        const k = w && w.c + '|' + w.k + '|' + w.n;
        if (w && !seen.has(k)) { seen.add(k); want.push(w); } else if (!w) keep[d].push(x);
      }
    });
    return { want, keep };
  }

  /* 고른 곳(일정표에 +로 넣은 곳)으로만 일정 짜기 (무료, 키 없음)
     want: [{c, k:'eat'|'sight', n}] · busy: Day별 이미 정해진 시간(체크인·체크아웃 "HH:MM" 배열)
     같은 동네 관광지를 같은 날로 묶고, 점심·저녁은 그날 관광지와 같은 동네 음식을 먼저 고름. 고르지 않은 곳은 넣지 않음 */
  function pickDays(plan, C, S, want, busy, opt = {}) {
    const cities = (plan && plan.cities) || [], n = cities.length;
    const out = cities.map(() => []), left = [];
    const hourOf = t => +String(t || '').slice(0, 2);
    const taken = cities.map((_, d) => new Set(((busy && busy[d]) || []).map(hourOf)));
    const put = (d, h, x) => { taken[d].add(h); if (x) out[d].push(x); };
    const lab = x => (opt.frame === false ? null : x); // frame:false면 도착·이동·귀국 글은 넣지 않고 시간만 비움
    const freeAt = (d, hs) => hs.find(h => !taken[d].has(h));
    const hh = h => String(h).padStart(2, '0') + ':00';
    // Day 뼈대: 도착·이동·귀국 + 관광·식사 자리
    const frame = cities.map((city, d) => {
      if (!city || !C[city]) return null;
      const prev = d > 0 ? cities[d - 1] : null, first = d === 0, last = n > 1 && d === n - 1, moved = !first && prev && prev !== city && C[prev];
      if (last) { put(d, 15, lab(it('15:00', '공항으로 이동 · 귀국'))); return { sight: [10], lunch: [12], dinner: [] }; }
      if (first) { put(d, 11, lab(it('11:00', `${C[city].name} 도착 · 숙소에 짐 맡기기`))); return { sight: [16, 14], lunch: [13], dinner: [19] }; }
      if (moved) { // 아침 체크아웃이 있으면 그 뒤에 이동
        const co = [...taken[d]].filter(h => h < 13).sort((x, y) => x - y)[0], mh = co !== undefined && co >= 10 ? co + 1 : 10;
        put(d, mh, lab(it(hh(mh), `${C[prev].name} → ${C[city].name} 이동`))); return { sight: [16, 14], lunch: [mh + 2 > 12 ? mh + 2 : 12], dinner: [19] }; }
      return { sight: [10, 14, 16], lunch: [12], dinner: [19] };
    });
    const byCity = {};
    for (const w of want || []) {
      const list = w.k === 'eat' ? (C[w.c] ? [...(C[w.c].eats || []), ...(C[w.c].foods || [])] : []) : (S && S[w.c]) || [];
      const x = list.find(v => v.name === w.n);
      if (!x) continue;
      if (!cities.includes(w.c)) { left.push(w); continue; }
      (byCity[w.c] = byCity[w.c] || { eat: [], sight: [] })[w.k].push(x);
    }
    for (const [city, g] of Object.entries(byCity)) {
      const ds = cities.map((c, d) => (c === city && frame[d] ? d : -1)).filter(d => d >= 0);
      // 관광지: 동네끼리 붙여 순서대로 Day 자리에 채움
      const sights = [...g.sight].sort((a, b) => String(a.area).localeCompare(String(b.area), 'ko'));
      const areas = ds.map(() => new Set());
      let si = 0;
      const per = Math.ceil(sights.length / Math.max(1, ds.length)); // 하루에 몰리지 않게 고르게 나눔
      for (const d of ds) { let cnt = 0; for (const h of frame[d].sight) {
        if (si >= sights.length || cnt >= per) break;
        if (taken[d].has(h)) continue;
        const s = sights[si++]; areas[ds.indexOf(d)].add(s.area); cnt++;
        put(d, h, it(hh(h), label(s), s.yen));
      } }
      // 남은 관광지: 빈 시간에
      for (; si < sights.length; si++) {
        const s = sights[si]; const d = ds.find(x => freeAt(x, [11, 15, 17, 9])); if (d === undefined) { left.push({ c: city, k: 'sight', n: s.name }); continue; }
        const h = freeAt(d, [11, 15, 17, 9]); areas[ds.indexOf(d)].add(s.area); put(d, h, it(hh(h), label(s), s.yen));
      }
      // 음식: 그날 관광지 동네와 같은 곳을 먼저, 저녁엔 카페·디저트는 피함
      const eats = [...g.eat];
      const slots = [];
      ds.forEach((d, k) => { frame[d].lunch.forEach(h => slots.push({ d, h, what: '점심', k })); frame[d].dinner.forEach(h => slots.push({ d, h, what: '저녁', k })); });
      // 음식마다 빈 식사 자리 중: 그날 관광지와 같은 동네 > 항목이 적은 날 > 앞쪽 날 (저녁엔 카페·디저트 피함)
      const rest = [];
      for (const e of eats) {
        let best = null, bs = Infinity;
        for (const sl of slots) {
          if (taken[sl.d].has(sl.h) || (sl.what === '저녁' && LIGHT.test(e.kind))) continue;
          const sc = (areas[sl.k].has(e.area) ? -100 : 0) + taken[sl.d].size * 10 + sl.k;
          if (sc < bs) { bs = sc; best = sl; }
        }
        if (!best) { rest.push(e); continue; }
        areas[best.k].add(e.area);
        put(best.d, best.h, it(hh(best.h), `${best.what} ${label(e)}`, e.yen));
      }
      eats.length = 0; eats.push(...rest);
      for (const e of eats) { // 남은 음식: 간식·카페 시간에
        const d = ds.find(x => freeAt(x, [15, 17, 21, 9])); if (d === undefined) { left.push({ c: city, k: 'eat', n: e.name }); continue; }
        const h = freeAt(d, [15, 17, 21, 9]); put(d, h, it(hh(h), label(e), e.yen));
      }
    }
    return { days: out.map(d => d.sort((a, b) => a.time.localeCompare(b.time))), left };
  }

  /* AI 응답 → [[{time,title,yen}], ...] 길이 n. 이상한 값은 버림 */
  function cleanDays(raw, n) {
    const days = raw && Array.isArray(raw.days) ? raw.days : [];
    const out = [];
    for (let d = 0; d < n; d++) {
      const items = days[d] && Array.isArray(days[d].items) ? days[d].items : [];
      out.push(items.slice(0, 12).filter(x => x && typeof x.title === 'string' && x.title.trim()).map(x => {
        const m = /^(\d{1,2}):(\d{2})$/.exec(String(x.time || '').trim());
        const h = m ? +m[1] : -1;
        const yen = Number(x.yen);
        return it(h >= 0 && h < 24 ? String(h).padStart(2, '0') + ':' + m[2] : '', x.title.trim().slice(0, 80), Number.isFinite(yen) && yen < 1e6 ? yen : 0);
      }));
    }
    return out;
  }

  const api = { ruleDays, pickDays, pickedOf, cleanDays };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTP_AUTO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
