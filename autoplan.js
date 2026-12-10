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
    // 호텔을 고른 도시는 체크인·체크아웃을 앱이 따로 넣으므로(logic.syncStays) 여기선 빼기
    const stay = city => (plan.stayPick && plan.stayPick[city] ? null : it('15:00', '체크인 · 숙소'));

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

  const api = { ruleDays, cleanDays };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.JTP_AUTO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
