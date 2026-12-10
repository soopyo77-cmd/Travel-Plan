{
const C = window.JTP_CITIES, L = window.JTP;
const KEY = 'jtp.plan.v1';
try { localStorage.removeItem('jtp.design.v1'); } catch (e) { /* 디자인 설정 메뉴를 없애서(2026-12-10) 예전에 저장한 디자인도 지움 */ }
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = { flight: '#6b7788', stay: '#23408e', food: '#d93a24', transport: '#1b8a8a', sights: '#d99a1e', shopping: '#8a3d8f' };

const DEFAULT_CHECK = [
  ['서류', '여권 (유효기간 6개월 이상)'], ['서류', '항공권 e-티켓'], ['서류', 'Visit Japan Web 등록 (입국 QR)'], ['서류', '여행자 보험'],
  ['돈', '엔화 현금'], ['돈', '해외결제 카드 / 트래블카드'], ['돈', '교통 IC카드 (스이카·이코카)'],
  ['전자기기', '110V 돼지코 어댑터 (A타입)'], ['전자기기', '보조배터리 (기내 반입)'], ['전자기기', 'eSIM 또는 포켓 와이파이'], ['전자기기', '충전기·케이블'],
  ['생활', '상비약'], ['생활', '편한 신발'], ['생활', '접이식 우산'], ['생활', '동전지갑'],
].map(([group, text]) => ({ id: L.uid(), group, text, done: false }));

function samplePlan() {
  const p = L.normalizePlan({ people: 2, rate: L.RATE, flightKrw: 350000, cities: ['osaka', 'osaka', 'kyoto', 'kyoto', 'kyoto'], checklist: DEFAULT_CHECK }, C);
  const it = (time, title, yen = 0) => ({ id: L.uid(), time, title, note: '', yen });
  p.days[0] = [it('11:00', '간사이공항 도착 → 난바 (라피트)', 1450), it('14:00', '체크인 · 호텔 빌라 폰테뉴 그랜드 오사카 우메다 (우메다)'), it('18:00', '타코야키 · 도톤보리', 800)];
  p.days[1] = [it('10:00', '오사카성'), it('13:00', '쿠로몬시장 해산물 · 닛폰바시', 3000), it('19:00', '쿠시카츠 · 신세카이', 2500)];
  p.days[2] = [it('10:00', '교토로 이동 (한큐 전철)', 410), it('12:00', '니시키시장 꼬치·간식 · 니시키', 2000), it('16:00', '기온 산책')];
  p.days[3] = [it('08:00', '후시미이나리 신사'), it('13:00', '아라시야마 대나무숲'), it('15:00', '유도후 (두부 요리) · 아라시야마', 3500)];
  p.days[4] = [it('10:00', '체크아웃 → 간사이공항 (하루카)', 2000)];
  return p;
}

let plan, sel = 'osaka', isSample = false, activeDay = 0; // activeDay: 지도에서 도시를 고르면 바뀌는 Day
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return L.normalizePlan(JSON.parse(raw), C); } catch (e) { /* 저장소 없음/손상 */ }
  isSample = true; return samplePlan();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch (e) { /* 저장 불가해도 동작 */ } }
function commit(p) { const moved = plan && (p.cities || []).join() !== plan.cities.join(); plan = L.normalizePlan(p, C); if (moved) plan = L.syncStays(plan, C); // 도시·Day가 바뀌면 체크인·체크아웃도 다시 계산
  activeDay = Math.min(activeDay, plan.days.length - 1); isSample = false; save(); render(); }
const clone = () => JSON.parse(JSON.stringify(plan));

let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 1900); }
function ask(msg) {
  return new Promise(res => {
    $('d-msg').textContent = msg; $('dialog').hidden = false; $('d-yes').focus();
    const done = v => { $('dialog').hidden = true; $('d-yes').onclick = $('d-no').onclick = null; res(v); };
    $('d-yes').onclick = () => done(true); $('d-no').onclick = () => done(false);
  });
}
async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch (e) { toast('복사가 막혔어요. 글자를 길게 눌러 직접 복사해 주세요.'); }
}

const krw = y => L.fmtKrw(L.yenToKrw(y, plan.rate));
/* 항목별 금액을 100원 단위로 맞춰 두면 합계도 항목을 더한 값과 똑같이 맞아요 */
const budgetOf = () => L.estimateBudget(plan, C).map(r => ({ ...r, yen: L.r100(r.yen * plan.rate) / plan.rate }));
/* 금액 칸: 숫자만, 입력하면 자동으로 쉼표 (원은 100원 단위) */
const numOf = v => Math.max(0, +String(v).replace(/[^\d.]/g, '') || 0);
const comma = w => L.r100(w).toLocaleString('ko-KR');
document.addEventListener('input', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('money')) return;
  const pos = el.selectionStart ?? el.value.length, before = el.value.slice(0, pos).replace(/\D/g, '').length;
  const digits = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
  el.value = digits ? (+digits).toLocaleString('ko-KR') : '';
  let i = 0, c = 0; while (i < el.value.length && c < before) { if (/\d/.test(el.value[i])) c++; i++; }
  el.setSelectionRange(i, i); // 쉼표가 들어가도 커서 자리 유지
}, true);
/* 원화가 기본, 엔화는 옆에 작게 */
const won = y => `<span class="mny"><b>${krw(y)}</b><small>${L.fmtYen(y)}</small></span>`;
let colTab = 'eat'; // 대표음식·맛집·숙소·관광지 중 보이는 탭
const CTABS = ['eat', 'food', 'stay', 'sight'];
const hotelsOf = id => window.JTP_HOTELS_SORT(window.JTP_HOTELS[id] || []);
const gmap = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const daysOf = id => plan.cities.map((c, i) => (c === id ? i + 1 : 0)).filter(Boolean);
const dayList = id => { const d = daysOf(id); return d.length ? 'Day ' + d.join('·') : ''; };

/* ---------- 지도 ---------- */
const M = window.JTPM, PREFS = window.JTP_PREFS;
const cityXY = id => M.cityXY(C[id], id);
const PREFS_BY = Object.fromEntries(PREFS.map(p => [p.iso, p]));
const cityOfPref = iso => Object.keys(C).find(id => C[id].pref === iso) || null;
let selPref = C[sel].pref;       // 선택된 현 (도시가 없는 현일 수도 있음)
let vb = { ...M.BASE };          // 현재 보이는 범위
const svg = $('map');

/* 지도는 한 번만 만들고, 이후엔 클래스만 바꾼다 */
function buildMap() {
  const NS = 'http://www.w3.org/2000/svg';
  const prefs = PREFS.map(p => {
    const city = cityOfPref(p.iso);
    return `<g class="pref${city ? ' has' : ''}" data-pref="${p.iso}" tabindex="0" role="button" aria-label="${esc(p.ko)}${city ? ' · ' + C[city].name : ''}"><path d="${p.d}"/></g>`;
  }).join('');
  const plabels = PREFS.map(p => {
    // 도시 정보가 있는 현은 도시 이름만 (예: 효고 → 고베). 두 줄로 겹쳐 보이지 않게
    const city = cityOfPref(p.iso), name = city ? C[city].name : M.shortName(p.ko);
    const sub = '';
    return `<text class="plab${city ? ' has' : ''}" data-pref="${p.iso}" data-r="${p.lr}" data-n="${name.length}" data-two="${sub ? 1 : 0}" x="${p.lx}" y="${p.ly}" text-anchor="middle" dominant-baseline="central">${esc(name)}${sub}</text>`;
  }).join('');
  const majors = Object.keys(C).map(id => {
    const p = PREFS_BY[C[id].pref];
    return `<text class="mlab${C[id].major ? ' major' : ''}" data-city="${id}" data-pref="${p.iso}" x="${p.lx}" y="${p.ly}" text-anchor="middle" dominant-baseline="central">${C[id].name}</text>`;
  }).join('');
  svg.innerHTML = `<rect class="inset" x="70" y="40" width="210" height="190" rx="14"/><text class="insetl" x="84" y="70">오키나와</text>
    <g id="m-prefs">${prefs}</g><g id="m-leads"></g><g id="m-plabels">${plabels}</g><g id="m-major">${majors}</g>`;
  void NS;
  setVB(vb);
}

let uLay = 1, settleT = 0, zoomNext = false;
/* fast: 확대 움직임·두 손가락 확대 중에는 이름 배치(무거움)를 건너뛰고 이름 크기만 맞춰 두었다가, 멈추면 한 번에 다시 배치 */
function setVB(next, fast) {
  vb = M.clampVB(next);
  svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const z = M.zoomOf(vb);
  const cw = svg.clientWidth || 580, ch = svg.clientHeight || 640;
  const u = Math.max(vb.w / cw, vb.h / ch); // 화면 1px에 해당하는 지도 단위 (글자·점을 화면 크기 기준으로 고정)
  $('z-level').textContent = `${z.toFixed(1)}배`;
  $('z-out').disabled = z <= 1.001; $('z-reset').disabled = z <= 1.001; $('z-in').disabled = z >= M.MAX_Z - 0.01;
  svg.parentElement.classList.toggle('zoomed', z > 1.001);
  svg.classList.toggle('panning-ok', z > 1.001);
  if (fast) {
    svg.style.setProperty('--k', (u / uLay).toFixed(4));
    svg.classList.add('moving');
    svg.classList.toggle('shrink', svg.classList.contains('zoomed') && z < 1.6); // 축소 중엔 촘촘한 현 이름을 잠시 숨김
    clearTimeout(settleT);
    settleT = setTimeout(() => { glideUntil = performance.now() + 600; setVB(vb); }, 140);
    return;
  }
  clearTimeout(settleT); svg.classList.remove('moving', 'shrink');
  svg.style.setProperty('--z', z.toFixed(3));
  svg.style.setProperty('--u', u.toFixed(4));
  svg.classList.toggle('zoomed', z >= 1.6);
  layoutLabels(u, z);
  svg.style.setProperty('--k', (u / uLay).toFixed(4));
}

/* 지역명 배치: 지역 안에 들어가면 가운데, 안 들어가면 가까운 바다에 두고 선으로 연결 (경계선과 겹치지 않게) */
const RING_IDX = M.ringIndex([...PREFS.map(p => ({ iso: p.iso, rings: M.parsePath(p.d) })),
  { iso: '_inset', rings: [[[70, 40], [280, 40], [280, 230], [70, 230]]] }]);
let labelKey = '', glideUntil = 0;
const isSelOf = t => t.dataset.pref === selPref;
function layoutLabels(u, z) {
  const zoomed = z >= 1.6;
  const ts = [...svg.querySelectorAll(zoomed ? '.plab' : '.mlab')];
  const key = [zoomed, u.toFixed(4), selPref, plan.cities.join()].join('|');
  if (key === labelKey) return;
  labelKey = key; uLay = u;
  const items = ts.map(t => {
    const pref = PREFS_BY[t.dataset.pref], sub = t.querySelector('tspan');
    const fpx = zoomed ? (t.classList.contains('has') ? 13 : 12) : 14; // 선택해도 크기·자리는 그대로 (강조는 색·테두리로)
    const n = +t.dataset.n || t.textContent.length, sn = sub ? sub.textContent.length * 0.85 : 0;
    const padX = 2, padY = 1; // 굵은 글씨 테두리 자리
    const w = (Math.max(n, sn) * fpx * 1.02 + padX * 2) * u, h = (fpx * 1.2 + (sub ? fpx * 0.85 * 1.15 : 0) + padY * 2) * u;
    const pri = t.classList.contains('has') || t.classList.contains('on') ? 1 : 2; // 선택 여부로 순서를 바꾸지 않아야 이름들이 튀지 않음
    return { t, sub, fpx, id: t.dataset.city || t.dataset.pref, iso: pref.iso, ax: pref.lx, ay: pref.ly, r: pref.lr, w, h, pri };
  }).sort((a, b) => a.pri - b.pri || b.r - a.r);
  svg.classList.toggle('glide', performance.now() < glideUntil); // 확대·이동 때는 바로, 선택 때만 미끄러지게
  const res = M.placeLabels(RING_IDX, items, { step: 10 * u, pad: 2.5 * u, bounds: M.BASE, rings: 14 });
  let leads = '';
  items.forEach((it, k) => {
    const p = res[k], t = it.t;
    t.setAttribute('font-size', (it.fpx * u).toFixed(2));
    t.style.strokeWidth = ((isSelOf(t) ? 4.5 : 2.6) * u).toFixed(2) + 'px'; // CSS로 넣어야 부드럽게 바뀜
    // 자리는 CSS transform으로: 지역을 고를 때 이름들이 새 자리로 부드럽게 미끄러짐
    t.setAttribute('x', 0);
    t.setAttribute('y', (it.sub ? -it.h / 2 + it.fpx * 0.6 * u : 0).toFixed(2));
    if (it.sub) { it.sub.setAttribute('x', 0); it.sub.setAttribute('font-size', (it.fpx * 0.85 * u).toFixed(2)); }
    t.style.translate = `${p.cx.toFixed(2)}px ${p.cy.toFixed(2)}px`;
    t.classList.toggle('outside', p.out);
    if (p.out) {
      // 상자 가장자리에서 지역 중심까지 선
      const ex = Math.max(p.cx - it.w / 2, Math.min(it.ax, p.cx + it.w / 2)), ey = Math.max(p.cy - it.h / 2, Math.min(it.ay, p.cy + it.h / 2));
      leads += `<line class="lead${t.classList.contains('sel') ? ' sel' : ''}" x1="${it.ax.toFixed(2)}" y1="${it.ay.toFixed(2)}" x2="${ex.toFixed(2)}" y2="${ey.toFixed(2)}"/><circle class="lead-dot${t.classList.contains('sel') ? ' sel' : ''}" cx="${it.ax.toFixed(2)}" cy="${it.ay.toFixed(2)}" r="${(2.2 * u).toFixed(2)}"/>`;
    }
  });
  $('m-leads').innerHTML = leads;
}

function drawMap(pop) {
  if (!svg.firstChild) buildMap();
  const routeCities = new Set(plan.cities.filter(Boolean));
  const inRoute = new Set([...routeCities].map(id => C[id].pref));
  const box = $('m-prefs');
  box.querySelectorAll('.pref').forEach(g => {
    const iso = g.dataset.pref;
    g.classList.toggle('on', inRoute.has(iso));
    g.classList.toggle('sel', iso === selPref);
    g.setAttribute('aria-pressed', String(iso === selPref));
  });
  const selG = box.querySelector(`[data-pref="${selPref}"]`);
  if (selG) {
    box.appendChild(selG); // 이웃 현 위로
    if (pop) { selG.classList.remove('pop'); void selG.getBoundingClientRect(); selG.classList.add('pop'); }
  }
  $('m-plabels').querySelectorAll('.plab').forEach(t => {
    t.classList.toggle('on', inRoute.has(t.dataset.pref));
    t.classList.toggle('sel', t.dataset.pref === selPref);
  });
  $('m-major').querySelectorAll('.mlab').forEach(t => {
    t.classList.toggle('on', routeCities.has(t.dataset.city));
    t.classList.toggle('sel', t.dataset.pref === selPref);
  });
  labelKey = '';
  setVB(vb, zoomNext); // 바로 확대가 이어지면 이름 배치는 확대가 끝난 뒤 한 번만
  $('city-chips').innerHTML = Object.entries(C).map(([id, c]) =>
    `<button class="chip${routeCities.has(id) ? ' on' : ''}${c.pref === selPref ? ' sel' : ''}" data-city="${id}" aria-pressed="${c.pref === selPref}">${c.name}</button>`).join('');
}

/* 가장 가까운 등록 도시 (도시 정보가 없는 현에서 안내용) */
function nearestCity(iso) {
  const p = PREFS.find(x => x.iso === iso);
  return Object.keys(C).filter(id => id !== 'naha' || iso === 'JP-47')
    .map(id => { const [x, y] = cityXY(id); return [id, (x - p.lx) ** 2 + (y - p.ly) ** 2]; })
    .sort((a, b) => a[1] - b[1]).slice(0, 2).map(a => a[0]);
}

/* ---------- 도시 패널 ---------- */
function drawCard() {
  const city = cityOfPref(selPref), p = PREFS.find(x => x.iso === selPref);
  if (!city) {
    $('m-card').innerHTML = `<b>${esc(p.ko)}</b><span class="mc-sub">아직 정보가 없어요 · 가까운 도시</span>
      <div class="mc-btns">${nearestCity(selPref).map(id => `<button class="btn sm" data-act="go-city" data-city="${id}">${C[id].name}</button>`).join('')}</div>`;
    return;
  }
  const c = C[city], d = c.daily;
  const per = d.food + d.transport + d.sights + L.nightYen(plan, city, c) / 2;
  if (MOB.matches) { $('m-card').innerHTML = `<b>${c.name} <small>${esc(p.ko)}</small></b><span class="mc-sub">${esc(c.tip)}</span>`; return; } // 휴대폰 첫 화면: 이름 + 도시 설명 (Day·금액 없음)
  $('m-card').innerHTML = `<b>${c.name} <small>${esc(p.ko)}</small></b>
    <span class="mc-sub">1인 하루 약 ${won(per)}</span>
    <div class="mc-btns">${dayList(city) ? `<span class="mc-in">${dayList(city)}</span>` : ''}
    <button class="btn sm" data-act="more">${!MOB.matches ? '대표음식·숙소 보기 ↓' : dayOfSel() >= 0 ? `Day ${dayOfSel() + 1} 일정·숙소 보기 →` : '대표음식·숙소 보기 →'}</button></div>`;
}

/* 호텔 실제 요금: /api/rates(Vercel 서버 기능 → Xotelo)에서 날짜별 최저 1박 요금(엔, 1실)을 받아 둠 */
const RATES = {}, TAX = 1.1;
/* 숙소 정렬: 작은 선택 메뉴로 별점순·후기순·가격순. data-i는 원래 순서 번호 그대로 */
const SORTS = { rating: '별점순', reviews: '후기순', price: '가격순' };
let staySort = 'rating';
function sortedStay(sd) {
  const list = hotelsOf(sel).map((h, i) => ({ h, i }));
  const yen = h => { const r = sd && h.ta && RATES[rateKey(h, sd)]; return r && r.state === 'ok' ? r.min.yen : Infinity; };
  if (staySort === 'reviews') list.sort((a, b) => b.h.reviews - a.h.reviews);
  if (staySort === 'price') list.sort((a, b) => yen(a.h) - yen(b.h) || a.i - b.i); // 요금 모르는 곳은 뒤로
  return list;
}
const rateKey = (h, sd) => `${h.ta}|${sd.checkIn}|${sd.checkOut}`;
function loadRate(h) {
  const sd = L.stayDates(plan, sel); if (!h.ta || !sd) return;
  const k = rateKey(h, sd); if (RATES[k]) return;
  RATES[k] = { state: 'loading' };
  fetch(`/api/rates?key=${encodeURIComponent(h.ta)}&in=${sd.checkIn}&out=${sd.checkOut}`)
    .then(r => (r.ok ? r.json() : null))
    .then(j => {
      // 보여 줄 사이트: 아고다(호텔 번호가 있을 때) → 부킹닷컴 → 그 밖의 최저가. 누른 가격과 열린 사이트가 같도록
      // 받아 온 요금은 세금(일본 소비세 10%) 전 금액이라, 예약 사이트 화면과 맞추려고 10%를 더함(부킹닷컴과 비교해 확인)
      const tax = x => x && { site: x.site, yen: Math.round(x.yen * TAX) };
      const find = re => j && (j.rates || []).find(x => re.test(x.site));
      const ag = h.ag && find(/agoda/i), bk = find(/booking/i);
      RATES[k] = ag ? { state: 'ok', min: tax(ag), via: 'agoda' } : bk ? { state: 'ok', min: tax(bk), via: 'booking' }
        : j && j.min ? { state: 'ok', min: tax(j.min), via: '' } : { state: 'none' };
    })
    .catch(() => { RATES[k] = { state: 'none' }; })
    .finally(() => { if (L.stayDates(plan, sel) && rateKey(h, L.stayDates(plan, sel)) === k) drawPanel(); });
}
/* 호텔 링크: 요금을 보여 준 사이트(아고다·부킹닷컴)로, 아니면 여기어때(날짜 포함) */
const VIA = { agoda: '아고다', booking: '부킹닷컴' };
const viaOf = (h, sd) => { const r = sd && h.ta && RATES[rateKey(h, sd)]; return r && r.state === 'ok' ? r.via : ''; };
function hotelLink(h, sd) {
  const v = viaOf(h, sd);
  return v === 'agoda' ? window.JTP_AGODA_URL(h, sd) : v === 'booking' ? window.JTP_BOOKING_URL(h, sd) : window.JTP_HOTEL_URL(h, sd);
}
function priceRow(h, i, sd) {
  const r = h.ta ? RATES[rateKey(h, sd)] : { state: 'none' }, link = esc(hotelLink(h, sd));
  const picked = plan.stayPick[sel] && plan.stayPick[sel].name === h.name;
  let body;
  if (!r || r.state === 'loading') body = '<span class="pr-m">실제 요금 불러오는 중…</span>';
  else if (r.state === 'ok') body = `<span class="pr-v">1박 <b>${krw(r.min.yen)}</b> <small>${L.fmtYen(r.min.yen)} · ${esc(r.min.site)} · 세금 포함 · 2인 1실</small></span>
        <button class="btn sm pick${picked ? ' on' : ''}" data-act="pick" data-i="${i}" aria-pressed="${picked}">${picked ? '✓ 예산에 반영됨' : '예산에 넣기'}</button>`;
  else body = '<span class="pr-m">요금 정보 없음</span>';
  const site = VIA[viaOf(h, sd)] || '여기어때';
  return `<div class="prow">${body}<a class="lp" href="${link}" target="_blank" rel="noopener" aria-label="${esc(h.name)} ${site}에서 이 날짜 요금 보기">${site}</a></div>`;
}
/* 숙소 탭: 체크인 날짜(→ plan.startDate를 거꾸로 계산)를 넣으면 이 도시에 묵는 날짜로 호텔 최저가 링크를 만듦 */
const md = ymd => { const [, m, dd] = ymd.split('-'); const w = '일월화수목금토'[new Date(ymd + 'T00:00:00Z').getUTCDay()]; return `${+m}/${+dd}(${w})`; };
function stayBox(id) {
  const sd = L.stayDates(plan, id);
  const msg = !sd ? '날짜를 넣으면 실제 요금이 나오고 일정표에도 들어가요.'
    : `${sd.nights}박 · 2인 1실 · 일정표에 자동 반영${sd.custom ? ' · 직접 정한 날짜 <button type="button" class="lnk" data-act="stay-auto">일정에 맞추기</button>' : sd.inPlan ? '' : ' (일정에 이 도시 숙박이 없어 Day 1 하루로 찾아요)'}`;
  const pk = plan.stayPick[id];
  const pmsg = pk ? `<p class="note pk">예산 반영 중: <b>${esc(pk.name)}</b> 1박 ${krw(pk.yen)} (1인 ${krw(pk.yen / 2)}) <button type="button" class="lnk" data-act="unpick">해제</button></p>` : '';
  // 날짜 칸 바로 옆에 시간 칸 (호텔을 골랐을 때만): [체크인 날짜][체크인 시간] / [체크아웃 날짜][체크아웃 시간]
  const dIn = `<label>체크인 날짜<span class="dwrap"><input type="date" data-sdt="in" value="${sd ? sd.checkIn : ''}" required aria-label="체크인 날짜"><span class="dph" aria-hidden="true">${sd ? md(sd.checkIn) : '날짜 선택'}</span></span></label>`, dOut = `<label>체크아웃 날짜<span class="dwrap"><input type="date" data-sdt="out" value="${sd ? sd.checkOut : ''}" required aria-label="체크아웃 날짜"><span class="dph" aria-hidden="true">${sd ? md(sd.checkOut) : '날짜 선택'}</span></span></label>`;
  const tm = L.stayTimes(plan, id);
  // 시간은 고르기 칸(30분 단위, 24시간 표기)으로: 휴대폰 시계 칸은 기기에 따라 영어(AM/PM)로 나와서
  const tSel = (k, v) => { const opts = [...Array(48)].map((_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`); if (v && !opts.includes(v)) opts.push(v), opts.sort();
    return `<select data-stt="${k}">${opts.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>`; };
  const tIn = `<label>체크인 시간${tSel('ci', tm.ci)}</label>`, tOut = `<label>체크아웃 시간${tSel('co', tm.co)}</label>`;
  const rows = `<div class="srow">${dIn}${tIn}</div><div class="srow">${dOut}${tOut}</div>`; // 호텔을 안 골라도 늘 보임
  const tnote = '';
  return `<div class="stayd">${pmsg}
    ${rows}
    <p class="note">${msg}</p>${tnote}</div>`;
}
/* 고른 호텔 체크인·체크아웃을 일정표에 다시 넣고 저장 */
const commitStay = p => commit(L.syncStays(L.normalizePlan(p, C), C));
/* AI 채우기 안내: 일정표에 +로 넣은 대표음식·관광지 개수 */
function drawAiNote() {
  const n = window.JTP_AUTO.pickedOf(plan, C, window.JTP_SIGHTS).want.length;
  $('ai-note').textContent = n ? `고른 ${n}곳으로 동선·시간을 짜요. 숙소 체크인·체크아웃은 그대로예요.` : '대표음식·관광지에서 +로 넣으면 그곳으로 동선·시간을 짜요.';
}
function drawPanel() {
  drawCard();
  if (!cityOfPref(selPref)) {
    const p = PREFS.find(x => x.iso === selPref), near = nearestCity(selPref);
    $('city-panel').innerHTML = `<h2>${esc(p.ko)}</h2>
      <p class="note tip">아직 정보가 없는 지역이에요. 가까운 도시를 골라 보세요.</p>
      <div class="btns">${near.map(id => `<button class="btn" data-act="go-city" data-city="${id}">${C[id].name} 보기</button>`).join('')}</div>
      <p class="note">진하게 칠한 곳에 정보가 있어요.</p>`;
    return;
  }
  const c = C[sel], sd = L.stayDates(plan, sel);
  if (sd) hotelsOf(sel).forEach(loadRate);
  $('city-panel').innerHTML = `
    <h2>${c.name} <small>${c.ja}</small></h2>
    <p class="note tip">${esc(c.tip)}</p>
    <div class="ctabs" role="tablist" aria-label="보기 선택" style="--i:${CTABS.indexOf(colTab)}">${[['eat', '대표음식'], ['food', '맛집'], ['stay', '숙소'], ['sight', '관광지']].map(([k, t]) => `<button role="tab" data-ctab="${k}" aria-selected="${colTab === k}"${colTab === k ? ' class="on"' : ''}>${t}</button>`).join('')}</div>
    <div class="cols3" data-show="${colTab}"><section class="col" data-col="eat">
    <h3 class="hrow">대표음식 <a class="ext" href="${gmap(c.name + ' 맛집')}" target="_blank" rel="noopener">구글지도</a></h3>
    <ul class="list">${c.eats.slice(0, 5).map((e, i) => `<li><div><a class="nm" href="${gmap(e.name + ' ' + e.area + ' ' + c.ja)}" target="_blank" rel="noopener">${esc(e.name)}</a><div class="k">${esc(e.area)} · ${esc(e.kind)}</div></div>
      <span class="p">${won(e.yen)}<small>1인</small></span>
      <button class="ib" data-act="eat" data-i="${i}" aria-label="${esc(e.name)} 일정에 추가">+</button></li>`).join('')}</ul></section>
    <section class="col" data-col="food">
    <h3 class="hrow">맛집 <a class="ext" href="${gmap(c.name + ' 맛집')}" target="_blank" rel="noopener">구글지도</a></h3>
    <p class="note src2">여행 매거진·블로그 추천 모음 · ${window.JTP_FOODS_AT} 조사</p>
    <ul class="list">${(c.foods || []).map((r, i) => `<li><div><a class="nm" href="${gmap(r.name + ' ' + c.ja)}" target="_blank" rel="noopener">${esc(r.name)}</a><div class="k">${esc(r.area)}</div></div>
      <span class="p">${won(r.yen)}<small class="mn">${esc(r.kind)}</small></span>
      <button class="ib" data-act="food" data-i="${i}" aria-label="${esc(r.name)} 일정에 추가">+</button></li>`).join('')}</ul></section>
    <section class="col" data-col="stay">
    <h3 class="hrow">숙소 <select class="sortb" id="stay-sort" aria-label="숙소 정렬">${Object.entries(SORTS).map(([k, t]) => `<option value="${k}"${k === staySort ? ' selected' : ''}>${t}</option>`).join('')}</select></h3>
    <p class="note src2">여기어때 평점 · ${window.JTP_HOTELS_AT} 기준 · <a class="ext" href="${gmap(c.name + ' 호텔')}" target="_blank" rel="noopener">구글지도</a></p>
    ${stayBox(sel)}
    <ul class="list">${sortedStay(sd).map(({ h, i }) => `<li><div><a class="nm web" href="${esc(hotelLink(h, sd))}" target="_blank" rel="noopener">${esc(h.name)}</a><div class="k">${esc(h.area)}</div></div>
      <span class="p"><b class="star">★ ${h.rating.toFixed(1)}</b><small>평가 ${h.reviews.toLocaleString('ko-KR')}건</small></span>
      ${sd ? priceRow(h, i, sd) : ''}
      <button class="ib" data-act="stay" data-i="${i}" aria-label="${esc(h.name)} 일정에 추가">+</button></li>`).join('')}</ul></section>
    <section class="col" data-col="sight">
    <h3 class="hrow">관광지 <a class="ext" href="${gmap(c.name + ' 관광지')}" target="_blank" rel="noopener">구글지도</a></h3>
    <ul class="list">${(window.JTP_SIGHTS[sel] || []).map((t, i) => `<li><div><a class="nm" href="${gmap(t.name + ' ' + c.ja)}" target="_blank" rel="noopener">${esc(t.name)}</a><div class="k">${esc(t.area)} · ${esc(t.kind)}</div></div>
      <span class="p">${t.yen ? won(t.yen) : '<b class="free">무료</b>'}<small>입장료</small></span>
      <button class="ib" data-act="sight" data-i="${i}" aria-label="${esc(t.name)} 일정에 추가">+</button></li>`).join('')}</ul></section></div>
    <p class="note">+ 는 일정에 추가, 이름은 지도·예약 링크예요. 금액은 대략이에요.</p>`;
  drawAiNote();
}

/* ---------- 예산 ---------- */
function drawBudget() {
  const rows = budgetOf(), total = rows.reduce((a, r) => a + r.yen, 0);
  const nDays = plan.days.length;
  $('budget-title').textContent = total ? `1인 예산 ${krw(total)}` : '예산';
  const ae = document.activeElement, keep = ae && $('btable').contains(ae) && ae.dataset.ov ? `[data-ov="${ae.dataset.ov}"]` : null; // 다시 그려도 입력 중인 칸 유지
  $('btable').innerHTML = rows.map(r => `<tr data-k="${r.key}"><td><span class="sw" style="background:${COLORS[r.key]}"></span>${r.label}${r.manual ? '<span class="man">직접</span>' : ''}${!r.manual && r.src ? `<small class="bsrc">${r.src.ask ? '직접 적어 주세요' : r.src.avg ? '도시 하루 평균' : `일정표 ${r.src.items}개 항목`}</small>` : ''}</td>
    <td class="r">${won(r.yen)}</td>
    <td class="r"><input type="text" class="money" inputmode="numeric" autocomplete="off" data-ov="${r.key}" value="${r.manual ? comma(r.yen * plan.rate) : ''}" placeholder="${r.key === 'shopping' && !r.auto ? '금액 입력' : comma(r.auto * plan.rate)}" aria-label="${r.label} 직접 입력 (원)"></td></tr>`).join('')
    + `<tr class="tot"><td><b>합계</b></td><td class="r">${won(total)}</td><td></td></tr>`;
  if (keep) $('btable').querySelector(keep)?.focus();
  const lc = L.localCash(rows);
  $('local').innerHTML = lc.yen ? `<div class="lsum"><span>현지에서 쓸 돈<small>교통·식비·관광·쇼핑 (숙박·항공 제외)</small></span><b>${krw(lc.yen)}<small>${L.fmtYen(lc.yen)}</small></b></div>
    <p class="lex">환전 추천: 약 <b>${L.fmtYen(lc.exchange)}</b> (${krw(lc.exchange)}) · 10% 여유 포함</p>` : '';
  $('kpis').innerHTML = `
    <div class="kpi"><b>${nDays > 1 ? `${nDays - 1}박 ${nDays}일` : '당일'}</b><span>${L.stopsOf(plan).map(s => C[s.city].name).join(' → ') || '도시 미정'}</span></div>
    <div class="kpi"><b>${krw(total)}<small>${L.fmtYen(total)}</small></b><span class="krw">1인 총예산</span></div>`;
  // 그래프는 항공권(고정 금액)을 뺀 여행 경비만. 합계·총예산에는 항공권 포함
  budgetRows = rows;
  const trip = rows.filter(r => r.key !== 'flight');
  drawDonut(trip, trip.reduce((a, r) => a + r.yen, 0));
}
let budgetRows = [];
const svgDonut = $('donut');
function drawDonut(rows, total) {
  const W = svgDonut.clientWidth, H = svgDonut.clientHeight; if (!W || !H) return;
  const R = Math.min(W, H) / 2 - 8, r = R * 0.62, cx = W / 2, cy = H / 2;
  if (!total) { svgDonut.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="var(--line)" stroke-width="${R - r}"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" fill="var(--mut)" font-size="15">도시를 고르면 계산돼요</text>`; return; }
  let a = -Math.PI / 2, out = '';
  const pt = (ang, rad) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  for (const row of rows) {
    if (!row.yen) continue;
    const sweep = (row.yen / total) * Math.PI * 2, b = a + Math.min(sweep, Math.PI * 2 - 1e-4), big = sweep > Math.PI ? 1 : 0;
    const m0 = a + Math.min(sweep, Math.PI * 2 - 1e-4) / 2;
    out += `<path class="slice" data-k="${row.key}" style="--dx:${Math.cos(m0).toFixed(3)};--dy:${Math.sin(m0).toFixed(3)};transform-origin:${cx}px ${cy}px" fill="${COLORS[row.key]}" stroke="var(--alt)" stroke-width="2" d="M${pt(a, R)}A${R},${R} 0 ${big} 1 ${pt(b, R)}L${pt(b, r)}A${r},${r} 0 ${big} 0 ${pt(a, r)}Z"><title>${row.label} ${Math.round(row.yen / total * 100)}%</title></path>`;
    const mid = (a + b) / 2, pct = Math.round(row.yen / total * 100);
    if (pct >= 6 && W > 240) out += `<text x="${pt(mid, (R + r) / 2).split(',')[0]}" y="${+pt(mid, (R + r) / 2).split(',')[1] + 5}" text-anchor="middle" fill="#fff" font-size="13" font-weight="800" pointer-events="none">${pct}%</text>`;
    a = b;
  }
  out += `<text id="dn-l" x="${cx}" y="${cy - 6}" text-anchor="middle" fill="var(--mut)" font-size="13" pointer-events="none">여행 경비</text><text id="dn-v" x="${cx}" y="${cy + 18}" text-anchor="middle" fill="var(--ink)" font-size="${R > 110 ? 22 : 17}" font-weight="800" pointer-events="none">${krw(total)}</text>`;
  svgDonut.innerHTML = out;
  donutRows = { rows, total };
  if (hiKey) highlight(hiKey, false);
}
/* 그래프 ↔ 표: 마우스를 올리면 조각이 튀어나오고 같은 항목이 강조됨 */
let donutRows = null, hiKey = null;
function highlight(k, spring = true) {
  hiKey = k;
  svgDonut.querySelectorAll('.slice').forEach(s => {
    const on = s.dataset.k === k;
    s.classList.toggle('dim', !!k && !on);
    if (on && spring) { s.classList.remove('pop'); void s.getBoundingClientRect(); s.classList.add('pop'); }
    if (!on) s.classList.remove('pop');
  });
  $('btable').querySelectorAll('tr[data-k]').forEach(tr => tr.classList.toggle('hi', tr.dataset.k === k));
  const l = $('dn-l'), v = $('dn-v'); if (!l || !donutRows) return;
  const r = k && donutRows.rows.find(x => x.key === k);
  if (r && r.yen) { l.textContent = `${r.label} ${Math.round(r.yen / donutRows.total * 100)}%`; v.textContent = krw(r.yen); }
  else { l.textContent = k === 'flight' ? '항공권은 그래프에서 제외' : '여행 경비'; v.textContent = krw(donutRows.total); }
}
/* 마우스는 올리면 강조, 터치는 눌러야 강조 (스크롤하다 손가락이 닿아도 강조되지 않게) */
const isMouse = e => e.pointerType === 'mouse' || e.pointerType === 'pen';
svgDonut.addEventListener('pointerover', e => { if (!isMouse(e)) return; const s = e.target.closest('.slice'); if (s && s.dataset.k !== hiKey) highlight(s.dataset.k); });
svgDonut.addEventListener('pointerleave', e => { if (isMouse(e)) highlight(null); });
$('btable').addEventListener('pointerover', e => { if (!isMouse(e)) return; const tr = e.target.closest('tr[data-k]'); if (tr && tr.dataset.k !== hiKey) highlight(tr.dataset.k); });
$('btable').addEventListener('pointerleave', e => { if (isMouse(e)) highlight(null); });
let lastPtr = 'mouse';
document.addEventListener('pointerdown', e => {
  lastPtr = e.pointerType;
  if (!isMouse(e) && hiKey && !e.target.closest('#donut, #btable')) highlight(null); // 다른 곳을 누르면 강조 해제
}, true);
svgDonut.addEventListener('click', e => { if (lastPtr === 'mouse' || lastPtr === 'pen') return; const s = e.target.closest('.slice'); highlight(s && s.dataset.k !== hiKey ? s.dataset.k : null); });
$('btable').addEventListener('click', e => { if (lastPtr === 'mouse' || lastPtr === 'pen' || e.target.closest('input')) return; const tr = e.target.closest('tr[data-k]'); if (tr) highlight(tr.dataset.k !== hiKey ? tr.dataset.k : null); });
const donutObs = new ResizeObserver(() => drawBudget());
donutObs.observe(svgDonut);

/* ---------- 일정표 ---------- */
const hh = h => String(h).padStart(2, '0') + ':00';
function itemHTML(it, di, ii) {
  const q = it.qty || 1;
  return `<li class="item" tabindex="0" data-d="${di}" data-i="${ii}" data-id="${esc(it.id)}" aria-label="${esc(it.title)}. 꾹 눌러 원하는 시간대로 끌거나 Alt+화살표로 옮기기">
      <span class="tt" title="${esc(it.title)}">${esc(it.title)}</span>
      <div class="meta">${it.yen ? won(it.yen * q) : ''}<span class="sp"></span>
        ${q > 1 ? `<button class="ib" data-act="i-dec" aria-label="하나 빼기">−</button><span class="qty" aria-label="${q}개">×${q}</span><button class="ib" data-act="i-inc" aria-label="하나 더">+</button>` : ''}
        <button class="ib x" data-act="i-rm" aria-label="삭제">✕</button></div></li>`;
}
function drawDays() {
  $('days').innerHTML = plan.days.map((items, di) => {
    const city = plan.cities[di] ? C[plan.cities[di]].name : '도시 미정';
    const spend = items.reduce((a, it) => a + (it.yen || 0) * (it.qty || 1), 0);
    // 시간대: 기본 07~22시, 그 밖의 시간 항목이 있으면 넓힘
    const hours = items.filter(it => it.time).map(it => +it.time.slice(0, 2));
    const lo = Math.min(7, ...hours), hi = Math.max(22, ...hours);
    const slot = (h, label) => {
      const inSlot = items.map((it, ii) => [it, ii]).filter(([it]) => (h === '' ? !it.time : it.time && +it.time.slice(0, 2) === h));
      return `<div class="slot${h === '' ? ' none' : ''}${inSlot.length ? '' : ' vacant'}" data-h="${h}"><span class="hl">${label}</span><ul class="items">${inSlot.map(([it, ii]) => itemHTML(it, di, ii)).join('')}</ul></div>`;
    };
    let rows = slot('', '미정');
    for (let h = lo; h <= hi; h++) rows += slot(h, hh(h));
    const on = di === activeDay;
    const opts = `<option value=""${plan.cities[di] ? '' : ' selected'}>도시 미정</option>` + Object.entries(C).map(([id, c]) => `<option value="${id}"${plan.cities[di] === id ? ' selected' : ''}>${c.name}</option>`).join('');
    return `<div class="day${on ? ' active' : ''}" data-day="${di}"><h3><button class="dpick" data-pick="${di}" aria-pressed="${on}" title="누르고 지도에서 도시를 고르면 이 날의 도시가 바뀌어요">Day ${di + 1}</button><label class="dcwrap"><span class="dcity">${city}</span><span class="dcar" aria-hidden="true">▾</span><select class="dcsel" data-cityday="${di}" aria-label="Day ${di + 1} 도시 바꾸기">${opts}</select></label><small>${spend ? krw(spend) : ''}</small>${plan.days.length > 1 ? `<button class="ib x" data-rmday="${di}" aria-label="Day ${di + 1} 삭제">✕</button>` : ''}</h3>
    <div class="tl">${rows}</div>
    <form class="addrow" data-add="${di}"><input placeholder="일정 추가" maxlength="120" aria-label="Day ${di + 1} 일정 추가"><button class="btn">추가</button></form></div>`;
  }).join('') + `<button class="btn adday" id="add-day">+ Day 추가</button>`;
  drawTabs(); snapDays();
}
/* 지도 위 Day 탭: 고르고 바로 지도에서 도시 선택 */
function drawTabs() {
  const box = $('day-tabs');
  box.innerHTML = plan.days.map((_, di) => {
    const on = di === activeDay, c = plan.cities[di];
    return `<button class="dtab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-tab="${di}"><b>Day ${di + 1}</b><span>${c ? C[c].name : '미정'}</span></button>`;
  }).join('') + `<button class="dtab add" data-tab-add aria-label="Day 추가">+</button>`;
  const a = box.querySelector('.dtab.on');
  if (a) { const l = a.offsetLeft - box.offsetLeft, r = l + a.offsetWidth; if (l < box.scrollLeft || r > box.scrollLeft + box.clientWidth) box.scrollLeft = l - 12; }
  drawPgbar();
}

/* ---------- 휴대폰 페이지 나누기 (1023px 이하) ----------
   home: 머리말 + Day 탭 + 지도 + 도시 칩 + 예산·준비물 버튼
   day: 그날 일정표 + 도시 정보(대표음식·숙소·관광지), budget: 예산, prep: 준비물·공유, city: 일정에 없는 도시 정보
   휴대폰 뒤로 가기 버튼으로 지도에 돌아오도록 history에 기록. PC에서는 body[data-pg]를 CSS가 무시함 */
const MOB = matchMedia('(max-width:1023px)');
let page = 'home';
const PG_TITLE = { budget: '예산', prep: '준비물 체크', share: '공유하기' };
const dayOfSel = () => plan.cities[activeDay] === sel ? activeDay : plan.cities.indexOf(sel);
function go(pg, how, back) {
  const was = page; page = pg; document.body.dataset.pg = pg;
  const n = (history.state && history.state.n) || 0;
  if (was !== pg && MOB.matches && !calm()) { // 페이지 전환 효과: 앞으로는 오른쪽에서, 뒤로는 왼쪽에서 살짝 밀려 들어옴
    const b = document.body; b.dataset.dir = back || pg === 'home' ? 'back' : 'fwd';
    b.classList.remove('pg-anim'); void b.offsetWidth; b.classList.add('pg-anim');
  } // n: 지도에서 몇 페이지 들어왔는지 (← 지도 때 한 번에 돌아가려고)
  if (how === 'push') history.pushState({ pg, d: activeDay, n: n + 1 }, ''); else if (how === 'replace') history.replaceState({ pg, d: activeDay, n: pg === 'home' ? 0 : n }, '');
  if (how !== 'none') lastN = (history.state && history.state.n) || 0;
  drawPgbar(); drawCard(); snapDays();
  if (MOB.matches && (was !== pg || pg === 'day')) window.scrollTo(0, 0);
  if (pg === 'home' && was !== 'home') { drawMap(true); requestAnimationFrame(() => setVB(vb)); } // 숨겨졌던 지도 크기 다시 맞춤
}
/* 일정표를 옆으로 밀어 하루씩 (scroll-snap). 멈춘 카드가 그날이 됨. 휴대폰은 Day 페이지에서, PC는 늘 */
const swipeMode = () => MOB.matches ? page === 'day' : true;
function dayLeft(di) { const box = $('days'), card = box.querySelector(`.day[data-day="${di}"]`), first = box.querySelector('.day'); return card ? card.offsetLeft - first.offsetLeft : null; }
let snapSmooth = false; // Day 탭을 눌러 넘길 때는 옆으로 미끄러지게
const calm = () => false; // 2026-12-10 사용자 요청: 기기 '동작 줄이기' 설정과 상관없이 효과를 보여 줌
function snapDays() {
  if (!swipeMode()) return;
  const x = dayLeft(activeDay), smooth = snapSmooth && !calm(); snapSmooth = false;
  if (x !== null) { if (smooth) $('days').scrollTo({ left: x, behavior: 'smooth' }); else $('days').scrollLeft = x; }
}
function drawDnav() {
  const n = plan.days.length, c = plan.cities[activeDay];
  $('dnav').innerHTML = `<button class="dnb" data-dn="-1" aria-label="이전 Day"${activeDay ? '' : ' disabled'}>‹</button>
    <span class="dnt"><b>Day ${activeDay + 1}</b> / ${n}<small>${c ? C[c].name : '도시 미정'}</small></span>
    <button class="dnb" data-dn="1" aria-label="다음 Day"${activeDay < n - 1 ? '' : ' disabled'}>›</button>`;
}
$('dnav').addEventListener('click', e => {
  const b = e.target.closest('[data-dn]'); if (!b) return;
  const di = Math.max(0, Math.min(plan.days.length - 1, activeDay + +b.dataset.dn)), x = dayLeft(di);
  if (x !== null) $('days').scrollTo({ left: x, behavior: 'smooth' });
});
let panelRaf = 0;
function swipeTo(di) {
  activeDay = di; const c = plan.cities[di];
  if (c) { sel = c; selPref = C[c].pref; }
  $('days').querySelectorAll('.day').forEach(d => d.classList.toggle('active', +d.dataset.day === di));
  drawTabs();
  cancelAnimationFrame(panelRaf); panelRaf = requestAnimationFrame(() => { panelRaf = requestAnimationFrame(drawPanel); }); // 무거운 도시 정보는 화면이 멈춘 다음 프레임에 그림(넘기기 시간차 줄임)
  if (MOB.matches) history.replaceState({ ...history.state, pg: 'day', d: di }, '');
  else { glideUntil = performance.now() + 700; drawMap(true); } // PC: 왼쪽 지도도 그날 도시로
}
let swT;
// 멈춘 카드 찾기: 스크롤 위치로 바로 계산(카드 폭이 모두 같음). scrollend가 되는 브라우저는 멈추자마자, 아니면 짧게 기다림
function settleDay() {
  const box = $('days'), first = box.querySelector('.day'), second = first && first.nextElementSibling;
  if (!first) return;
  const step = second ? second.offsetLeft - first.offsetLeft : box.clientWidth;
  const di = Math.max(0, Math.min(plan.days.length - 1, Math.round(box.scrollLeft / Math.max(1, step))));
  if (di !== activeDay) swipeTo(di);
}
const hasScrollEnd = 'onscrollend' in window;
$('days').addEventListener('scroll', () => {
  if (!swipeMode()) return;
  clearTimeout(swT);
  swT = setTimeout(settleDay, hasScrollEnd ? 400 : 70); // scrollend가 있으면 그게 먼저 옴(혹시 안 오면 대비)
}, { passive: true });
if (hasScrollEnd) $('days').addEventListener('scrollend', () => { if (swipeMode()) { clearTimeout(swT); settleDay(); } });
function openDay(di) { if (page === 'day') snapSmooth = true; selectDay(di, true); go('day', page === 'home' ? 'push' : 'replace'); }
function openPage(pg) { if (pg === 'day') { openDay(activeDay); return; } go(pg, 'push'); }
function goHome() { if (page === 'home') return; const n = (history.state && history.state.n) || 0; if (n > 0) history.go(-n); else go('home', 'replace'); }
function drawPgbar() {
  drawDnav();
  const bar = $('pgbar'); if (!bar) return;
  if (page === 'home') { bar.innerHTML = ''; return; }
  const c = page === 'day' ? plan.cities[activeDay] : sel;
  const title = page === 'day' ? `Day ${activeDay + 1}<small>${c ? C[c].name : '도시 미정'}</small>` : PG_TITLE[page] || `${C[sel].name}<small>일정에 없는 도시</small>`;
  const tabs = page !== 'day' ? '' : `<div class="dtabs pgtabs" role="tablist" aria-label="다른 Day 보기">${plan.days.map((_, di) => {
    const on = di === activeDay, cc = plan.cities[di];
    return `<button class="dtab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-tab="${di}"><b>Day ${di + 1}</b><span>${cc ? C[cc].name : '미정'}</span></button>`;
  }).join('')}<button class="dtab add" data-tab-add aria-label="Day 추가">+</button></div>`;
  bar.innerHTML = `<div class="pgtop"><button class="pgprev" data-prev aria-label="뒤로 가기">‹</button><b class="pgtitle">${title}</b></div>${tabs}`;
  const a = bar.querySelector('.dtab.on'), box = a && a.parentElement;
  if (a && (a.offsetLeft + a.offsetWidth > box.clientWidth)) box.scrollLeft = a.offsetLeft - 12;
}
$('pgbar').addEventListener('click', e => {
  if (e.target.closest('[data-back]')) { goHome(); return; }
  if (e.target.closest('[data-prev]')) { if (history.state && history.state.n > 0) history.back(); else go('home', 'replace'); return; } // 한 단계 이전 페이지
  if (e.target.closest('[data-tab-add]')) { addDay(); return; }
  const t = e.target.closest('[data-tab]'); if (t) openDay(+t.dataset.tab);
});
/* 페이지 아래 다음 단계 버튼: 일정표 만들기 → 예산 확인하기 → 준비물 체크 → 공유하기 */
document.addEventListener('click', e => { const b = e.target.closest('.nextbtn[data-go]'); if (b) openPage(b.dataset.go); });
let lastN = 0;
addEventListener('popstate', e => {
  const st = e.state || {};
  if (st.pg === 'day' && plan.days[st.d]) selectDay(st.d, true);
  go(st.pg || 'home', 'none', (st.n || 0) < lastN); lastN = st.n || 0;
});
MOB.addEventListener('change', () => { drawCard(); if (!MOB.matches) window.scrollTo(0, 0); requestAnimationFrame(snapDays); });
function selectDay(di, quiet) {
  activeDay = di; const c = plan.cities[di];
  if (c) { sel = c; selPref = C[c].pref; glideUntil = performance.now() + 700; }
  drawMap(true); drawPanel(); drawDays();
  if (!quiet) toast(`Day ${di + 1} 선택 · 지도에서 도시를 누르세요`);
}
function addDay() { const p = clone(); p.days.push([]); p.cities.push(p.cities[p.cities.length - 1] || null); activeDay = p.days.length - 1; commit(p); toast(`Day ${activeDay + 1}을 추가했어요. 지도에서 도시를 골라 주세요`); }

/* ---------- 준비물 ---------- */
function drawCheck() {
  const list = plan.checklist, done = list.filter(c => c.done).length;
  $('chk-bar').style.width = list.length ? (done / list.length * 100) + '%' : '0';
  $('chk-count').textContent = list.length ? `${list.length}개 중 ${done}개 준비 완료` : '준비물이 비어 있어요.';
  const groups = [...new Set(list.map(c => c.group))];
  $('checklist').innerHTML = groups.map(g => `<div class="cgroup" data-g="${esc(g)}"><h3>${esc(g)}</h3><div class="clist">${list.filter(c => c.group === g).map(c =>
    `<div class="citem${c.done ? ' done' : ''}" tabindex="0" data-id="${esc(c.id)}"><span class="grip" aria-hidden="true">⋮⋮</span><label><input type="checkbox" data-chk="${esc(c.id)}"${c.done ? ' checked' : ''}>${esc(c.text)}</label><button class="ib x" data-chk-rm="${esc(c.id)}" aria-label="${esc(c.text)} 삭제">✕</button></div>`).join('')}</div></div>`).join('')
    + (list.length ? '' : '<button class="btn" id="chk-defaults">기본 준비물 넣기</button>');
}

function render() {
  $('f-rate').value = +(plan.rate * 100).toFixed(1); rateLabel();
$('f-flight').value = plan.flightKrw ? comma(plan.flightKrw) : '';
  $('sum-line').textContent = isSample ? '예시 계획(오사카·교토 4박 5일)이에요. 도시를 골라 바꿔 보세요.' : 'Day를 고르고 도시를 누르면 그날 도시가 바뀌어요.';
  drawMap(); drawPanel(); drawBudget(); drawDays(); drawCheck(); drawAiNote();
}

/* ---------- 이벤트 ---------- */
function addItemForCity(city, title, yen) {
  const p = clone();
  let di = p.cities[activeDay] === city ? activeDay : p.cities.indexOf(city); if (di < 0) di = activeDay;
  const same = p.days[di].find(it => it.title === title);
  if (same) { same.qty = Math.min(99, (same.qty || 1) + 1); commit(p); toast(`Day ${di + 1} · ${same.qty}개로 늘렸어요`); return; }
  p.days[di].push({ id: L.uid(), time: '', title, note: '', yen, qty: 1 }); p.days[di] = L.sortDay(p.days[di]);
  commit(p); toast(`Day ${di + 1}에 추가했어요`);
}
/* 지도에서 도시를 고르면 선택한 Day의 도시도 바뀜 */
function pickCity(id) {
  if (!C[id]) return;
  glideUntil = performance.now() + 700;
  sel = id; selPref = C[id].pref;
  if (plan.cities[activeDay] !== id) { const p = clone(); p.cities[activeDay] = id; commit(p); toast(`Day ${activeDay + 1} 도시를 ${C[id].name}(으)로 바꿨어요`); }
  drawMap(true); drawPanel();
}
function pickPref(iso) {
  glideUntil = performance.now() + 700;
  const city = cityOfPref(iso);
  if (city) { pickCity(city); return; }
  selPref = iso; drawMap(true); drawPanel();
}

/* 지도: 클릭·확대·이동 */
const toMap = (cx, cy) => { const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
const ptrs = new Map(); let gesture = null, moved = false;
svg.addEventListener('pointerdown', e => {
  cancelAnimationFrame(vbAnim); // 확대 움직임 중에 손대면 멈춤
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) { moved = false; gesture = { type: 'pan', x: e.clientX, y: e.clientY, vb: { ...vb }, scale: 1 / svg.getScreenCTM().a }; }
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), vb: { ...vb }, mid: toMap((a.x + b.x) / 2, (a.y + b.y) / 2) };
    moved = true;
  }
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !gesture) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.type === 'pan') {
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    if (M.zoomOf(vb) <= 1.001) return; // 확대 전에는 페이지 스크롤에 양보
    moved = true;
    try { svg.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
    setVB(M.panBy(gesture.vb, dx * gesture.scale, dy * gesture.scale));
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (gesture.d > 0) setVB(M.zoomAt(gesture.vb, d / gesture.d, gesture.mid.x, gesture.mid.y), true);
  }
});
const endPtr = e => {
  ptrs.delete(e.pointerId);
  if (!ptrs.size) { gesture = null; return; }
  if (ptrs.size === 1) { const [r] = [...ptrs.values()]; gesture = { type: 'pan', x: r.x, y: r.y, vb: { ...vb }, scale: 1 / svg.getScreenCTM().a }; moved = true; }
};
svg.addEventListener('pointerup', endPtr); svg.addEventListener('pointercancel', endPtr);
svg.addEventListener('click', e => {
  if (moved) { moved = false; return; }
  const c = e.target.closest('[data-city]'), g = e.target.closest('[data-pref]');
  zoomNext = true;
  if (c) pickCity(c.dataset.city); else if (g) pickPref(g.dataset.pref); else { zoomNext = false; return; }
  zoomNext = false;
  zoomToPref(selPref, true, 3.5); // 누른 지역으로 부드럽게 확대
});
svg.addEventListener('dblclick', e => { e.preventDefault(); const p = toMap(e.clientX, e.clientY); setVB(M.zoomAt(vb, 2, p.x, p.y)); });
let hintT;
svg.addEventListener('wheel', e => {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    const p = toMap(e.clientX, e.clientY);
    setVB(M.zoomAt(vb, Math.exp(-e.deltaY * 0.01), p.x, p.y), true);
    return;
  }
  if (M.zoomOf(vb) > 1.001) { // 확대 중: 스크롤로 지도 이동
    e.preventDefault();
    const s = 1 / svg.getScreenCTM().a, k = e.deltaMode === 1 ? 16 : 1;
    setVB(M.panBy(vb, -e.deltaX * s * k, -e.deltaY * s * k));
    return;
  }
  const h = $('z-hint'); h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 1400);
}, { passive: false });
svg.addEventListener('keydown', e => {
  const g = e.target.closest('[data-pref]');
  if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickPref(g.dataset.pref); }
  if (e.key === '+' || e.key === '=') zoomCenter(1.6);
  if (e.key === '-') zoomCenter(1 / 1.6);
  const step = vb.w * 0.12, dir = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
  if (dir && M.zoomOf(vb) > 1.001) { e.preventDefault(); setVB(M.panBy(vb, dir[0], dir[1])); }
});
function zoomCenter(f) { setVB(M.zoomAt(vb, f, vb.x + vb.w / 2, vb.y + vb.h / 2)); }
/* 지도 보기 범위를 부드럽게 옮김 (지역을 누르면 그 지역으로 확대) */
let vbAnim = 0;
function animateVB(to, ms = 480) {
  cancelAnimationFrame(vbAnim);
  const from = { ...vb }, t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => {
    const t = Math.min(1, (now - t0) / ms), e = ease(t);
    if (t >= 1) glideUntil = performance.now() + 600; // 멈추면 이름들이 새 자리로 미끄러짐
    setVB({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e }, t < 1);
    if (t < 1) vbAnim = requestAnimationFrame(step);
  };
  vbAnim = requestAnimationFrame(step);
}
/* maxZ: 지도를 눌러 확대할 때는 너무 가깝지 않게(주변 지역이 보이게) */
function zoomToPref(iso, smooth, maxZ = 6) {
  const g = svg.querySelector(`[data-pref="${iso}"] path`); if (!g) return;
  const b = g.getBBox(), z = Math.min(maxZ, Math.max(1.5, Math.min(M.BASE.w / (b.width * 2.4), M.BASE.h / (b.height * 2.4))));
  const to = M.clampVB({ x: b.x + b.width / 2 - M.BASE.w / z / 2, y: b.y + b.height / 2 - M.BASE.h / z / 2, w: M.BASE.w / z, h: M.BASE.h / z });
  if (smooth) animateVB(to); else setVB(to);
}
$('z-in').addEventListener('click', () => zoomCenter(1.6));
$('z-out').addEventListener('click', () => zoomCenter(1 / 1.6));
$('z-reset').addEventListener('click', () => animateVB({ ...M.BASE }));
const mapObs = new ResizeObserver(() => setVB(vb));
mapObs.observe(svg);
$('z-fit').addEventListener('click', () => zoomToPref(selPref, true));
$('m-card').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'go-city') { pickCity(b.dataset.city); return; }
  if (b.dataset.act === 'more') {
    if (MOB.matches) { const di = dayOfSel(); if (di >= 0) openDay(di); else openPage('city'); return; }
    $('city-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
  }
});
$('city-chips').addEventListener('click', e => { const b = e.target.closest('[data-city]'); if (b) pickCity(b.dataset.city); });

$('city-panel').addEventListener('change', e => {
  if (e.target.id === 'stay-sort') {
    staySort = SORTS[e.target.value] ? e.target.value : 'rating'; drawPanel();
    if (staySort === 'price' && !L.stayDates(plan, sel)) toast('체크인 날짜를 넣으면 가격순으로 정렬돼요');
    return;
  }
  const sdt = e.target.dataset.sdt, stt = e.target.dataset.stt;
  if (stt) {
    const p = clone(), v = /^\d{2}:\d{2}$/.test(e.target.value) ? e.target.value : '';
    p.stayTime[sel] = { ...(p.stayTime[sel] || {}), [stt]: v };
    if (p.stayPick[sel]) p.stayPick[sel][stt] = v; // 예전 값과 맞춰 둠
    commitStay(p); toast(`${stt === 'ci' ? '체크인' : '체크아웃'} 시간을 ${L.stayTimes(L.normalizePlan(p, C), sel)[stt]}로 바꿨어요 · 일정표에도 반영했어요`); return;
  }
  if (sdt) {
    const p = clone(), cur = L.stayDates(plan, sel) || {}, v = L.isYmd(e.target.value) ? e.target.value : '';
    // 출발 날짜 칸은 없앰: 처음 체크인 날짜를 넣으면 그 도시가 일정에서 처음 묵는 날로 Day 1 날짜를 거꾸로 정함 → 다른 도시 날짜도 자동
    const a = plan.cities.slice(0, -1).indexOf(sel);
    if (!plan.startDate && sdt === 'in' && v && a >= 0) {
      p.startDate = L.addDays(v, -a); commitStay(p);
      const sd = L.stayDates(plan, sel); toast(sd ? `${C[sel].name} 숙박을 ${md(sd.checkIn)} ~ ${md(sd.checkOut)}로 정했어요 · 다른 도시 날짜도 일정에 맞춰 정했어요` : '날짜를 정했어요'); return;
    }
    if (!cur.checkIn && sdt === 'out') { toast('체크인 날짜를 먼저 골라 주세요'); drawPanel(); return; }
    let din = sdt === 'in' ? v : cur.checkIn, dout = sdt === 'out' ? v : cur.checkOut;
    if (sdt === 'in' && din && (!dout || dout <= din)) dout = L.addDays(din, Math.max(1, cur.nights || 1)); // 체크인을 옮기면 박수 유지
    if (!din || !dout || dout <= din) { toast('체크아웃은 체크인 다음 날 이후로 골라 주세요'); drawPanel(); return; }
    p.stayDate[sel] = { in: din, out: dout };
    const auto = L.stayDates({ ...p, stayDate: {} }, sel); // 일정으로 계산한 날짜와 같으면 '직접 정한 날짜'로 두지 않음
    if (auto && auto.inPlan && auto.checkIn === din && auto.checkOut === dout) delete p.stayDate[sel];
    commitStay(p); toast(`${C[sel].name} 숙박을 ${md(din)} ~ ${md(dout)}로 정했어요`); return;
  }
});
$('city-panel').addEventListener('click', e => {
  const ct = e.target.closest('[data-ctab]');
  if (ct) { colTab = ct.dataset.ctab; const box = $('city-panel'); box.querySelector('.cols3').dataset.show = colTab; ct.parentNode.style.setProperty('--i', CTABS.indexOf(colTab)); box.querySelectorAll('[data-ctab]').forEach(b => { const on = b === ct; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'go-city') { pickCity(b.dataset.city); return; }
  const c = C[sel], i = +b.dataset.i;
  if (b.dataset.act === 'food') { const r = c.foods[i]; addItemForCity(sel, `${r.name} · ${r.area}`, r.yen); }
  if (b.dataset.act === 'eat') addItemForCity(sel, `${c.eats[i].name} · ${c.eats[i].area}`, c.eats[i].yen);
  if (b.dataset.act === 'sight') { const t = window.JTP_SIGHTS[sel][i]; addItemForCity(sel, t.name, t.yen); }
  if (b.dataset.act === 'pick' || b.dataset.act === 'unpick') {
    const p = clone(), h = b.dataset.act === 'pick' ? hotelsOf(sel)[i] : null, sd = L.stayDates(plan, sel);
    const r = h && sd && RATES[rateKey(h, sd)];
    if (!h || (p.stayPick[sel] && p.stayPick[sel].name === h.name)) { delete p.stayPick[sel]; commitStay(p); toast(`${C[sel].name} 숙박비를 도시 평균으로 되돌렸어요`); return; }
    if (!r || r.state !== 'ok') return;
    const was = p.stayPick[sel] || {};
    p.stayPick[sel] = { name: h.name, yen: r.min.yen, site: r.min.site, at: sd.checkIn, ci: was.ci || '', co: was.co || '' };
    commitStay(p); toast(`${h.name}을 예산에 넣고 체크인·체크아웃을 일정표에 넣었어요`); return;
  }
  if (b.dataset.act === 'stay-auto') { const p = clone(); delete p.stayDate[sel]; commitStay(p); toast('숙박 날짜를 일정에 맞췄어요'); return;
  }
  if (b.dataset.act === 'stay') { const h = hotelsOf(sel)[i]; addItemForCity(sel, `체크인 · ${h.name} (${h.area})`, 0); }
});

$('settings').addEventListener('submit', e => e.preventDefault());
/* 환율: 인터넷에서 오늘 환율을 받아오고(Vercel 등 일반 웹사이트에서), 못 받으면 기준 환율 */
let LIVE = null;
const baseRate = () => (LIVE ? LIVE.rate : L.RATE);
function rateLabel() {
  const b = $('rate-at'), ymd = d => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const at = LIVE ? ymd(LIVE.at) : L.RATE_AT.replace(/-/g, '.');
  $('rate-date').textContent = plan.rateManual ? `직접 입력 · 환율 ${at} 업데이트` : `${LIVE ? '실시간' : '기준'} · ${at} 업데이트`;
  $('rate-date').classList.toggle('live', !!LIVE && !plan.rateManual);
  b.hidden = !plan.rateManual; b.textContent = `${(baseRate() * 100).toFixed(1)}원으로 되돌리기`;
}
async function getJSON(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
  try { const r = await fetch(url, { signal: ac.signal, cache: 'no-store' }); return r.ok ? await r.json() : null; } finally { clearTimeout(t); }
}
async function loadLiveRate() {
  const sources = [
    async () => { const j = await getJSON('https://open.er-api.com/v6/latest/JPY'); return j && j.rates && { rate: j.rates.KRW, at: new Date(j.time_last_update_unix * 1000) }; },
    async () => { const j = await getJSON('https://api.frankfurter.app/latest?from=JPY&to=KRW'); return j && j.rates && { rate: j.rates.KRW, at: new Date(j.date) }; },
  ];
  for (const src of sources) {
    try { const r = await src(); if (r && r.rate > 3 && r.rate < 30) { LIVE = r; break; } } catch (e) { /* 막혔거나 오프라인: 다음 곳 */ }
  }
  if (!LIVE) return; // 아티팩트처럼 외부 접속이 막힌 곳에서는 기준 환율 그대로
  if (!plan.rateManual && Math.abs(plan.rate - LIVE.rate) > 1e-6) { plan = L.normalizePlan({ ...plan, rate: LIVE.rate }, C); if (!isSample) save(); render(); convert('krw'); }
  else rateLabel();
}
$('rate-at').addEventListener('click', () => { const p = clone(); p.rate = baseRate(); p.rateManual = false; commit(p); setTimeout(() => convert('krw')); toast(`${LIVE ? '오늘' : '기준'} 환율 100엔 = ${(p.rate * 100).toFixed(1)}원으로 맞췄어요`); });
/* 환전 계산: 한쪽을 넣으면 다른 쪽이 자동으로 */
function convert(from) {
  const k = $('cv-krw'), y = $('cv-yen');
  if (from === 'yen') k.value = y.value === '' ? '' : comma(numOf(y.value) * plan.rate);
  else y.value = k.value === '' ? '' : (Math.round(numOf(k.value) / plan.rate)).toLocaleString('ko-KR');
}
$('cv-krw').addEventListener('input', () => convert('krw'));
$('cv-yen').addEventListener('input', () => convert('yen'));
$('settings').addEventListener('change', e => {
  if (e.target.id && e.target.id.startsWith('cv-')) return;
  const p = clone(), v = e.target.value;
  if (e.target.id === 'f-rate') { if (numOf(v) > 0) { p.rate = numOf(v) / 100; p.rateManual = true; setTimeout(() => convert('krw')); } else toast('환율은 0보다 커야 해요'); }
  if (e.target.id === 'f-flight') p.flightKrw = numOf(v);
  commit(p);
});

$('btable').addEventListener('change', e => {
  const k = e.target.dataset.ov; if (!k) return;
  const v = e.target.value;
  setTimeout(() => { const p = clone(); if (v === '') delete p.overrides[k]; else p.overrides[k] = numOf(v) / plan.rate; commit(p); }); // 원으로 받아 엔으로 저장
});

const days = $('days');
$('day-tabs').addEventListener('click', e => {
  if (e.target.closest('[data-tab-add]')) { addDay(); return; }
  const t = e.target.closest('[data-tab]'); if (!t) return;
  if (MOB.matches) openDay(+t.dataset.tab); else { snapSmooth = true; selectDay(+t.dataset.tab); }
});
/* 일정표에서 도시 이름을 눌러 바로 바꾸기 */
days.addEventListener('change', e => {
  const s = e.target.closest('[data-cityday]'); if (!s) return;
  const di = +s.dataset.cityday, id = s.value || null;
  activeDay = di; if (id) { sel = id; selPref = C[id].pref; glideUntil = performance.now() + 700; }
  const p = clone(); p.cities[di] = id; commit(p);
  drawMap(true); drawPanel();
  toast(id ? `Day ${di + 1} 도시를 ${C[id].name}(으)로 바꿨어요` : `Day ${di + 1} 도시를 비웠어요`);
});
const at = el => { const li = el.closest('.item'); return li ? [+li.dataset.d, +li.dataset.i] : null; };
days.addEventListener('click', async e => {
  const pick = e.target.closest('[data-pick]');
  if (pick) { selectDay(+pick.dataset.pick); return; } // 이 Day를 선택 → 지도에서 고르는 도시가 이 날로 들어감
  if (e.target.id === 'add-day') { addDay(); return; }
  const rmd = e.target.closest('[data-rmday]');
  if (rmd) {
    const di = +rmd.dataset.rmday;
    if (plan.days[di].length && !(await ask(`Day ${di + 1}과 일정 ${plan.days[di].length}개를 지울까요?`))) return;
    const p = clone(); p.days.splice(di, 1); p.cities.splice(di, 1); if (activeDay >= di && activeDay > 0) activeDay--; commit(p); return;
  }
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
  const pos = at(b); if (!pos) return; const [d, i] = pos;
  if (b.dataset.act === 'i-inc' || b.dataset.act === 'i-dec') { const p = clone(), it = p.days[d][i]; it.qty = Math.max(1, Math.min(99, (it.qty || 1) + (b.dataset.act === 'i-inc' ? 1 : -1))); commit(p); }
  if (b.dataset.act === 'i-rm') { const p = clone(); p.days[d].splice(i, 1); commit(p); }
});
days.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.closest('[data-add]'); const inp = f.querySelector('input'); const raw = inp.value.trim(); if (!raw) return;
  const m = raw.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);
  let title = m ? m[3] : raw, yen = 0;
  // 끝에 "1200엔", "¥1200", "15000원"을 쓰면 금액으로 (원은 환율로 엔화 계산)
  const money = title.match(/\s*(?:[¥￥]\s*([\d,]+)|([\d,]+)\s*(엔|円|원))\s*$/);
  if (money && title.slice(0, money.index).trim()) {
    const n = +(money[1] || money[2]).replace(/,/g, '');
    yen = money[3] === '원' ? n / plan.rate : n;
    title = title.slice(0, money.index).trim();
  }
  const p = clone(), di = +f.dataset.add; p.days[di].push({ id: L.uid(), time: m ? m[1].padStart(2, '0') + ':' + m[2] : '', title, note: '', yen: Math.round(yen), qty: 1 }); p.days[di] = L.sortDay(p.days[di]);
  commit(p);
});
/* 꾹 눌러 끌기: 일정 → 원하는 날짜·시간대로 */
const sortable = window.JTPSortable;
sortable(days, {
  item: '.item',
  zone: el => el.closest('.slot')?.querySelector('.items'),
  mark: list => list.closest('.slot'),
  drop({ el, list, next, cancel }) {
    const slot = list && list.closest('.slot'), day = list && list.closest('.day');
    if (cancel || !slot || !day) return;
    const fd = +el.dataset.d, fi = +el.dataset.i, to = +day.dataset.day, h = slot.dataset.h === '' ? null : +slot.dataset.h;
    const before = plan.days[fd][fi];
    const p = L.placeItem(plan, fd, fi, to, h, next ? next.dataset.id : null);
    const after = p.days[to].find(x => x.id === before.id);
    if (to === fd && after.time === before.time && p.days[to].indexOf(after) === fi) return;
    commit(p);
    toast(`${to !== fd ? `Day ${to + 1} · ` : ''}${after.time || '시간 미정'}으로 옮겼어요`);
  },
});
/* 준비물: 순서와 묶음 바꾸기 */
function moveCheck(id, group, beforeId) {
  const p = clone(), i = p.checklist.findIndex(c => c.id === id); if (i < 0) return;
  const [c] = p.checklist.splice(i, 1); c.group = group;
  let at = beforeId ? p.checklist.findIndex(x => x.id === beforeId) : -1;
  if (at < 0) { const last = p.checklist.map(x => x.group).lastIndexOf(group); at = last < 0 ? p.checklist.length : last + 1; }
  p.checklist.splice(at, 0, c); commit(p);
}
sortable($('checklist'), {
  item: '.citem',
  zone: el => el.closest('.cgroup')?.querySelector('.clist'),
  mark: list => list.closest('.cgroup'),
  drop({ el, list, next, cancel }) {
    if (cancel || !list) return;
    moveCheck(el.dataset.id, list.closest('.cgroup').dataset.g, next ? next.dataset.id : null);
  },
});
$('checklist').addEventListener('keydown', e => {
  const row = e.target.closest('.citem'); if (!row || e.target !== row || !e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const l = plan.checklist, i = l.findIndex(c => c.id === row.dataset.id), j = i + (e.key === 'ArrowUp' ? -1 : 1);
  if (j < 0 || j >= l.length) return;
  const p = clone(); const [c] = p.checklist.splice(i, 1); c.group = l[j].group; p.checklist.splice(j, 0, c); commit(p);
  $('checklist').querySelector(`.citem[data-id="${CSS.escape(c.id)}"]`)?.focus();
});

// 키보드: Alt+↑↓ 한 시간 앞/뒤, Alt+←→ 다른 날 (같은 시간)
days.addEventListener('keydown', e => {
  const li = e.target.closest('.item'); if (!li || e.target !== li || !e.altKey) return;
  const d = +li.dataset.d, i = +li.dataset.i, n = plan.days.length, it = plan.days[d][i];
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const p = clone();
  let to = d;
  if (e.key === 'ArrowLeft') to = Math.max(0, d - 1);
  if (e.key === 'ArrowRight') to = Math.min(n - 1, d + 1);
  const [x] = p.days[d].splice(i, 1);
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const m = x.time ? +x.time.slice(0, 2) * 60 + +x.time.slice(3, 5) : 9 * 60 + (e.key === 'ArrowUp' ? 60 : -60);
    const nm = Math.max(0, Math.min(23 * 60 + 59, m + (e.key === 'ArrowUp' ? -60 : 60)));
    x.time = String(Math.floor(nm / 60)).padStart(2, '0') + ':' + String(nm % 60).padStart(2, '0');
  }
  p.days[to].push(x); p.days[to] = L.sortDay(p.days[to]);
  commit(p);
  const again = days.querySelector(`.item[data-id="${CSS.escape(it.id)}"]`); if (again) again.focus();
});
// 빈 시간대를 누르면 그 시간으로 일정 추가 칸 채우기
days.addEventListener('click', e => {
  const sl = e.target.closest('.slot'); if (!sl || e.target.closest('.item') || sl.dataset.h === '') return;
  const inp = sl.closest('.day').querySelector('.addrow input');
  inp.value = hh(+sl.dataset.h) + ' ' + inp.value.replace(/^\d{1,2}:\d{2}\s*/, ''); inp.focus();
});

$('checklist').addEventListener('change', e => { const id = e.target.dataset.chk; if (!id) return; const p = clone(); const c = p.checklist.find(x => x.id === id); if (c) c.done = e.target.checked; commit(p); });
$('checklist').addEventListener('click', e => {
  const id = e.target.closest('[data-chk-rm]')?.dataset.chkRm;
  if (id) { const p = clone(); p.checklist = p.checklist.filter(x => x.id !== id); commit(p); }
  if (e.target.id === 'chk-defaults') { const p = clone(); p.checklist = DEFAULT_CHECK.map(c => ({ ...c, id: L.uid() })); commit(p); }
});
$('chk-add').addEventListener('submit', e => { e.preventDefault(); const t = $('chk-text').value.trim(); if (!t) return; const p = clone(); p.checklist.push({ id: L.uid(), group: $('chk-group').value, text: t, done: false }); commit(p); $('chk-text').value = ''; $('chk-text').focus(); });

/* AI로 일정 채우기: 일정표에 +로 넣은 대표음식·관광지(고른 곳)만으로 날짜·시간을 다시 짬(같은 동네끼리, 하루에 몰리지 않게).
   고른 곳이 없으면 도시 정보로 추천. 숙소 체크인·체크아웃과 직접 쓴 항목은 그대로 두고 그 시간은 비워 둠.
   /api/plan(Claude) → 안 되면 무료(autoplan.js pickDays / ruleDays) */
$('aiplan').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('ai-go');
  if (btn.disabled) return;
  if (!plan.cities.some(Boolean)) { toast('먼저 Day별 도시를 골라 주세요'); return; }
  const cities = plan.cities.map(c => c || plan.cities.find(Boolean));
  const base = L.syncStays(L.normalizePlan(clone(), C), C); // 숙소 체크인·체크아웃을 먼저 맞춰 둠
  const { want, keep } = window.JTP_AUTO.pickedOf({ ...base, cities }, C, window.JTP_SIGHTS);
  if (!want.length) {
    const count = keep.reduce((a, d) => a + d.filter(x => !String(x.note || '').startsWith('stay:') && !/^(체크인|체크아웃)/.test(x.title)).length, 0);
    if (count && !(await ask(`고른 곳이 없어 도시 정보로 새로 채워요. 숙소 체크인·체크아웃 말고 지금 일정 ${count}개는 지워져요. 진행할까요?`))) return;
  }
  const label = btn.textContent; btn.disabled = true; btn.textContent = '일정 짜는 중…';
  const isStay = x => String(x.note || '').startsWith('stay:') || /^(체크인|체크아웃)(\s|·|→|$)/.test(x.title);
  const fixedItems = want.length ? keep : keep.map(d => d.filter(isStay)); // 고른 곳이 없으면 숙소만 남김
  const fixed = fixedItems.map(d => d.map(x => ({ time: x.time, title: x.title })));
  let days = null, why = '';
  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 55000);
    const r = await fetch('/api/plan', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cities, startDate: plan.startDate || '', wish: $('ai-wish').value, want, fixed }) }).finally(() => clearTimeout(t));
    const j = await r.json().catch(() => ({}));
    if (r.ok && Array.isArray(j.days) && j.days.some(d => d.length)) days = j.days;
    else why = j.error === 'nokey' ? 'AI 키가 아직 등록되지 않아' : 'AI가 응답하지 않아';
  } catch (err) { why = 'AI에 연결하지 못해'; }
  const filled = days || (want.length ? window.JTP_AUTO.pickDays({ ...base, cities }, C, window.JTP_SIGHTS, want, fixed.map(d => d.map(x => x.time)), { frame: false }).days
    : window.JTP_AUTO.ruleDays({ ...base, cities }, C, window.JTP_SIGHTS));
  const p = base;
  p.days = p.days.map((_, di) => L.sortDay([...(fixedItems[di] || []), ...(filled[di] || []).filter(x => !isStay(x) && !(/공항|도착 ·/.test(x.title) && (fixedItems[di] || []).some(y => /공항/.test(y.title)))).map(x => ({ id: L.uid(), time: x.time, title: x.title, note: '', yen: x.yen || 0, qty: 1 }))]));
  btn.disabled = false; btn.textContent = label;
  commitStay(p);
  const how = want.length ? `고른 ${want.length}곳으로 ` : '';
  toast(days ? `AI가 ${how}일정을 짰어요. 체크인·체크아웃은 그대로예요` : `${why} 무료 방식으로 ${how}짰어요`);
});

function summaryText() {
  const rows = budgetOf(), total = rows.reduce((a, r) => a + r.yen, 0);
  const lines = [`🗾 토코토코(とことこ) · 일본 여행 ${plan.days.length - 1}박 ${plan.days.length}일 (금액은 1인 기준)`, `도시: ${L.stopsOf(plan).map(s => `${C[s.city].name} ${s.days}일`).join(' → ') || '-'}`, `1인 예산: ${krw(total)} · 100엔=${(plan.rate * 100).toFixed(1)}원`, `환전 추천: 약 ${L.fmtYen(L.localCash(rows).exchange)} (현지 지출 + 10%)`, ''];
  plan.days.forEach((items, i) => {
    lines.push(`[Day ${i + 1}${plan.cities[i] ? ' · ' + C[plan.cities[i]].name : ''}]`);
    items.forEach(it => lines.push(`- ${it.time ? it.time + ' ' : ''}${it.title}`));
  });
  return lines.join('\n');
}
$('sh-make').addEventListener('click', async () => {
  try { const code = await L.encodePlan(plan); $('sh-code').value = code; $('sh-copy').disabled = false; copy(code, '공유 코드를 만들고 복사했어요'); }
  catch (e) { toast('이 브라우저에서는 공유 코드를 만들 수 없어요'); }
});
$('sh-copy').addEventListener('click', () => copy($('sh-code').value, '코드를 복사했어요'));
$('sh-summary').addEventListener('click', () => copy(summaryText(), '일정 요약을 복사했어요. 카톡에 붙여 넣으세요'));
$('sh-load').addEventListener('click', async () => {
  const v = $('sh-in').value; if (!v.trim()) { toast('코드를 먼저 붙여 넣어 주세요'); return; }
  if (!/JP1\./.test(v) && /JD1\./.test(v)) { toast('이건 디자인 코드예요. 오른쪽 아래 "디자인 설정" 맨 아래 칸에 붙여 넣어 주세요'); return; }
  let p; try { p = await L.decodePlan(v, C); } catch (e) { toast(e.message + '. 코드 전체가 복사됐는지 확인해 주세요.'); return; }
  if (await ask('지금 계획을 받은 계획으로 바꿀까요? 지금 계획은 사라져요.')) { commit(p); $('sh-in').value = ''; activeDay = 0; sel = plan.cities[0] || sel; selPref = C[sel].pref; render(); goHome(); toast('계획을 불러왔어요'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});
$('sh-reset').addEventListener('click', async () => {
  if (await ask('일정을 비우고 새로 시작할까요? (환율·준비물은 유지)')) { const p = clone(); p.days = [[]]; p.cities = [sel]; p.overrides = {}; activeDay = 0; commit(p); goHome(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog').hidden) $('d-no').click(); });

setTimeout(() => document.body.classList.remove('intro'), 1600); // 처음 들어올 때 카드 등장 효과(2026-12-10 사용자 요청) 끝나면 풀어 줌
plan = load();
if (!isSample && plan.cities.some(Boolean) && !plan.days.some(d => d.some(x => String(x.note || '').startsWith('stay:air:')))) plan = L.syncStays(plan, C); // 공항 이동(2026-12-10)이 생기기 전에 저장한 계획에도 한 번 넣어 줌
history.replaceState({ pg: 'home', d: 0 }, '');
if (plan.cities[0]) { sel = plan.cities[0]; selPref = C[sel].pref; }
render();
loadLiveRate();
}
