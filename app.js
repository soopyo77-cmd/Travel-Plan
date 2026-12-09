{
const C = window.JTP_CITIES, L = window.JTP;
const KEY = 'jtp.plan.v1';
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
  let p = L.normalizePlan({ people: 2, rate: 9.4, flightKrw: 350000, stops: [{ city: 'osaka', nights: 2 }, { city: 'kyoto', nights: 2 }], checklist: DEFAULT_CHECK }, C);
  p = L.syncDays(p);
  const it = (time, title, yen = 0) => ({ id: L.uid(), time, title, note: '', yen });
  p.days[0] = [it('11:00', '간사이공항 도착 → 난바 (라피트)', 1450), it('14:00', '호텔 체크인 · 비즈니스 호텔 (난바)'), it('18:00', '타코야키 · 도톤보리', 800)];
  p.days[1] = [it('10:00', '오사카성'), it('13:00', '쿠로몬시장 해산물 · 닛폰바시', 3000), it('19:00', '쿠시카츠 · 신세카이', 2500)];
  p.days[2] = [it('10:00', '교토로 이동 (한큐 전철)', 410), it('12:00', '니시키시장 꼬치·간식 · 니시키', 2000), it('16:00', '기온 산책')];
  p.days[3] = [it('08:00', '후시미이나리 신사'), it('13:00', '아라시야마 대나무숲'), it('15:00', '유도후 (두부 요리) · 아라시야마', 3500)];
  p.days[4] = [it('10:00', '체크아웃 → 간사이공항 (하루카)', 2000)];
  return p;
}

let plan, sel = 'osaka', isSample = false;
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return L.syncDays(L.normalizePlan(JSON.parse(raw), C)); } catch (e) { /* 저장소 없음/손상 */ }
  isSample = true; return samplePlan();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch (e) { /* 저장 불가해도 동작 */ } }
function commit(p) { plan = L.syncDays(L.normalizePlan(p, C)); isSample = false; save(); render(); }
const clone = () => JSON.parse(JSON.stringify(plan));

let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2200); }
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
const dateOf = i => { if (!plan.start) return ''; const [y, m, d] = plan.start.split('-').map(Number); const dt = new Date(y, m - 1, d + i); return `${dt.getMonth() + 1}/${dt.getDate()}(${'일월화수목금토'[dt.getDay()]})`; };

/* ---------- 지도 ---------- */
const P = (lon, lat) => [(lon - 128) * 50, (46 - lat) * 62];
const POK = (lon, lat) => [150 + (lon - 127.68) * 80, 150 + (26.21 - lat) * 99];
const SHAPES = [
  // 혼슈
  [[130.9,33.95],[131.4,34.4],[132.1,34.9],[132.7,35.45],[133.3,35.55],[134.2,35.55],[135.1,35.75],[135.6,35.5],[136.05,35.65],[136.1,36.2],[136.6,36.6],[136.75,37.1],[137.3,37.5],[137.0,37.1],[137.2,36.75],[137.6,36.95],[138.2,37.15],[139.0,37.9],[139.5,38.4],[139.8,38.9],[140.05,39.6],[139.7,39.95],[140.0,40.75],[140.35,41.25],[140.75,40.85],[140.9,41.15],[141.2,41.4],[141.45,41.4],[141.4,40.9],[141.5,40.5],[141.9,40.0],[142.0,39.6],[141.9,39.2],[141.6,38.9],[141.5,38.3],[140.95,38.2],[141.0,37.6],[140.95,37.0],[140.6,36.5],[140.6,36.1],[140.85,35.7],[140.4,35.2],[139.85,34.9],[139.8,35.25],[139.95,35.6],[139.75,35.55],[139.65,35.15],[139.15,35.25],[139.15,34.85],[138.85,34.6],[138.75,35.05],[138.4,34.9],[138.2,34.6],[137.6,34.68],[137.0,34.6],[136.85,34.9],[136.55,34.7],[136.8,34.3],[136.3,34.15],[135.75,33.45],[135.35,33.7],[135.05,34.25],[135.4,34.65],[135.1,34.65],[134.5,34.75],[133.9,34.55],[133.2,34.4],[132.45,34.35],[132.2,34.15],[131.9,34.0],[131.2,33.95]],
  // 규슈
  [[130.9,33.9],[131.15,33.6],[131.7,33.6],[131.55,33.25],[131.95,32.95],[131.75,32.5],[131.45,31.9],[131.35,31.4],[131.1,31.25],[130.65,31.0],[130.75,31.55],[130.55,31.6],[130.65,31.25],[130.2,31.25],[130.3,31.75],[130.2,32.0],[130.6,32.6],[130.3,32.65],[130.15,32.5],[129.8,32.6],[129.8,32.75],[129.95,33.0],[129.7,33.2],[129.75,33.4],[130.0,33.5],[130.35,33.65],[130.55,33.85]],
  // 시코쿠
  [[132.7,33.85],[132.4,33.5],[132.0,33.35],[132.5,33.2],[132.55,32.9],[132.95,32.75],[133.2,33.3],[133.55,33.5],[133.95,33.5],[134.2,33.25],[134.4,33.6],[134.75,33.85],[134.6,34.05],[134.6,34.25],[134.05,34.35],[133.6,34.25],[133.0,34.1]],
  // 홋카이도
  [[140.75,41.75],[141.2,41.8],[140.95,42.1],[141.0,42.3],[141.6,42.6],[142.5,42.2],[143.25,41.95],[143.4,42.5],[144.0,42.9],[144.4,42.95],[145.0,43.0],[145.6,43.35],[145.2,43.6],[145.3,44.35],[144.75,44.05],[144.25,44.0],[143.3,44.35],[142.6,44.9],[141.9,45.5],[141.65,45.2],[141.75,44.5],[141.65,43.95],[141.4,43.4],[141.0,43.2],[140.45,43.35],[140.3,42.9],[139.85,42.45],[140.1,42.1],[140.1,41.42],[140.6,41.7]],
];
const OKI = [[127.65,26.1],[127.7,26.3],[127.75,26.45],[127.85,26.6],[127.9,26.75],[128.25,26.88],[128.3,26.75],[128.05,26.6],[127.95,26.4],[127.85,26.25],[127.8,26.15]];
const pathOf = (pts, f) => 'M' + pts.map(p => f(p[0], p[1]).map(n => n.toFixed(1)).join(',')).join('L') + 'Z';
const cityXY = id => (id === 'naha' ? POK : P)(C[id].lon, C[id].lat);

function drawMap() {
  const inRoute = new Set(plan.stops.map(s => s.city));
  const land = SHAPES.map(s => `<path class="land" d="${pathOf(s, P)}"/>`).join('') + `<path class="land" d="${pathOf(OKI, POK)}"/>`;
  const inset = `<rect class="inset" x="70" y="40" width="210" height="190" rx="14"/><text class="insetl" x="84" y="70">오키나와</text>`;
  const pts = plan.stops.filter(s => s.city !== 'naha').map(s => cityXY(s.city).join(','));
  const line = pts.length > 1 ? `<polyline class="rline" points="${pts.join(' ')}"/>` : '';
  const dots = Object.entries(C).map(([id, c]) => {
    const [x, y] = cityXY(id); const [dx, dy, an] = c.label;
    const cls = ['dot', inRoute.has(id) && 'on', id === sel && 'sel'].filter(Boolean).join(' ');
    return `<g class="${cls}" data-city="${id}" tabindex="0" role="button" aria-label="${c.name}"><circle class="hit" cx="${x}" cy="${y}" r="16"/><circle cx="${x}" cy="${y}" r="9"/><text x="${x + dx}" y="${y + dy}" text-anchor="${an}">${c.name}</text></g>`;
  }).join('');
  $('map').innerHTML = inset + land + line + dots;
  $('city-chips').innerHTML = Object.entries(C).map(([id, c]) =>
    `<button class="chip${inRoute.has(id) ? ' on' : ''}${id === sel ? ' sel' : ''}" data-city="${id}" aria-pressed="${id === sel}">${c.name}</button>`).join('');
}

/* ---------- 경로 ---------- */
function drawRoute() {
  $('route').innerHTML = plan.stops.length ? plan.stops.map((s, i) => `<li>
    <span class="nm">${i + 1}. ${C[s.city].name}</span>
    <button class="ib" data-act="n-" data-i="${i}" aria-label="${C[s.city].name} 1박 줄이기">−</button>
    <span class="num">${s.nights}박</span>
    <button class="ib" data-act="n+" data-i="${i}" aria-label="${C[s.city].name} 1박 늘리기">+</button>
    <button class="ib" data-act="up" data-i="${i}" aria-label="앞으로" ${i ? '' : 'disabled'}>↑</button>
    <button class="ib x" data-act="rm" data-i="${i}" aria-label="${C[s.city].name} 경로에서 빼기">✕</button></li>`).join('')
    : '<li class="empty">아직 경로가 없어요. 지도에서 도시를 고르고 "경로에 추가"를 눌러 주세요.</li>';
}

/* ---------- 도시 패널 ---------- */
function drawPanel() {
  const c = C[sel], d = c.daily, stop = plan.stops.findIndex(s => s.city === sel);
  const per = d.food + d.transport + d.sights + d.shopping;
  const cell = (k, y) => `<div><span>${k}</span><b>${L.fmtYen(y)}</b><span>${krw(y)}</span></div>`;
  $('city-panel').innerHTML = `
    <h2>${c.name} <small>${c.ja}</small></h2>
    <p class="note">${esc(c.tip)}</p>
    <div class="addcity">${stop < 0
      ? `<button class="btn primary" data-act="add-city">경로에 추가 (2박)</button>`
      : `<span>경로 ${stop + 1}번째 · <b>${plan.stops[stop].nights}박</b></span><button class="btn sm" data-act="rm-city">경로에서 빼기</button>`}</div>
    <h3>하루 예상 경비</h3>
    <div class="daily">${cell('숙박 (2인 1실 1박)', d.hotel)}${cell('식비 (1인)', d.food)}${cell('교통 (1인)', d.transport)}${cell('관광 (1인)', d.sights)}${cell('1인 하루 합계*', per + d.hotel / 2)}</div>
    <p class="note">* 1인 하루 합계 = 숙박 절반 + 식비·교통·관광·쇼핑(${L.fmtYen(d.shopping)}). 대략적인 추정치예요.</p>
    <h3>맛집</h3>
    <ul class="list">${c.eats.map((e, i) => `<li><div><b>${esc(e.name)}</b><div class="k">${esc(e.area)} · ${esc(e.kind)}</div></div>
      <span class="p">${L.fmtYen(e.yen)}<small>${krw(e.yen)} / 1인</small></span>
      <button class="ib" data-act="eat" data-i="${i}" aria-label="${esc(e.name)} 일정에 추가">+</button></li>`).join('')}</ul>
    <h3>숙소</h3>
    <ul class="list">${c.stays.map((s, i) => `<li><div><span class="tier">${esc(s.tier)}</span><b>${esc(s.name)}</b><div class="k">${esc(s.area)}</div></div>
      <span class="p">${L.fmtYen(s.yen)}<small>${krw(s.yen)} / 1박·1실</small></span>
      <button class="ib" data-act="stay" data-i="${i}" aria-label="${esc(s.name)} 일정에 추가">+</button></li>`).join('')}</ul>
    <p class="note">+ 를 누르면 이 도시의 첫날 일정에 추가돼요. 맛집·숙소는 예시 목록이니 방문 전 영업 정보를 확인하세요.</p>`;
}

/* ---------- 예산 ---------- */
function drawBudget() {
  const rows = L.estimateBudget(plan, C), total = rows.reduce((a, r) => a + r.yen, 0);
  const nDays = plan.days.length;
  $('budget-title').textContent = total ? `예산 ${L.fmtYen(total)} · 1인당 ${krw(total / plan.people)}` : '예산';
  $('btable').innerHTML = rows.map(r => `<tr><td><span class="sw" style="background:${COLORS[r.key]}"></span>${r.label}${r.manual ? '<span class="man">직접</span>' : ''}</td>
    <td class="r">${L.fmtYen(r.yen)}</td><td class="r">${krw(r.yen)}</td>
    <td class="r"><input type="number" min="0" step="1000" inputmode="numeric" data-ov="${r.key}" value="${r.manual ? r.yen : ''}" placeholder="${Math.round(r.auto).toLocaleString('ko-KR')}" aria-label="${r.label} 직접 입력"></td></tr>`).join('')
    + `<tr class="tot"><td><b>합계</b></td><td class="r"><b>${L.fmtYen(total)}</b></td><td class="r"><b>${krw(total)}</b></td><td></td></tr>`;
  $('kpis').innerHTML = `
    <div class="kpi"><b>${plan.stops.length ? `${nDays - 1}박 ${nDays}일` : '—'}</b><span>${plan.stops.map(s => C[s.city].name).join(' → ') || '경로 없음'}</span></div>
    <div class="kpi"><b>${krw(total)}</b><span class="krw">${L.fmtYen(total)} · ${plan.people}명 총예산</span></div>
    <div class="kpi"><b>${krw(total / plan.people)}</b><span class="krw">1인당</span></div>`;
  drawDonut(rows, total);
}
const svgDonut = $('donut');
function drawDonut(rows, total) {
  const W = svgDonut.clientWidth, H = svgDonut.clientHeight; if (!W || !H) return;
  const R = Math.min(W, H) / 2 - 8, r = R * 0.62, cx = W / 2, cy = H / 2;
  if (!total) { svgDonut.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="var(--line)" stroke-width="${R - r}"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" fill="var(--mut)" font-size="15">경로를 추가하면 계산돼요</text>`; return; }
  let a = -Math.PI / 2, out = '';
  const pt = (ang, rad) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  for (const row of rows) {
    if (!row.yen) continue;
    const sweep = (row.yen / total) * Math.PI * 2, b = a + Math.min(sweep, Math.PI * 2 - 1e-4), big = sweep > Math.PI ? 1 : 0;
    out += `<path fill="${COLORS[row.key]}" stroke="var(--alt)" stroke-width="2" d="M${pt(a, R)}A${R},${R} 0 ${big} 1 ${pt(b, R)}L${pt(b, r)}A${r},${r} 0 ${big} 0 ${pt(a, r)}Z"><title>${row.label} ${Math.round(row.yen / total * 100)}%</title></path>`;
    const mid = (a + b) / 2, pct = Math.round(row.yen / total * 100);
    if (pct >= 6 && W > 240) out += `<text x="${pt(mid, (R + r) / 2).split(',')[0]}" y="${+pt(mid, (R + r) / 2).split(',')[1] + 5}" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">${pct}%</text>`;
    a = b;
  }
  out += `<text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="var(--mut)" font-size="13">총예산</text><text x="${cx}" y="${cy + 18}" text-anchor="middle" fill="var(--ink)" font-size="${R > 110 ? 22 : 17}" font-weight="800">${krw(total)}</text>`;
  svgDonut.innerHTML = out;
}
const donutObs = new ResizeObserver(() => drawBudget());
donutObs.observe(svgDonut);

/* ---------- 일정표 ---------- */
function drawDays() {
  const info = L.buildDays(plan);
  const opts = di => info.map((d, j) => `<option value="${j}"${j === di ? ' selected' : ''}>Day ${j + 1}</option>`).join('');
  $('days').innerHTML = plan.days.map((items, di) => {
    const city = info[di] && info[di].city ? C[info[di].city].name : '';
    const spend = items.reduce((a, it) => a + (it.yen || 0), 0);
    return `<div class="day" data-day="${di}"><h3>Day ${di + 1} ${dateOf(di) ? `· ${dateOf(di)}` : ''}<small>${city}${spend ? ` · ${L.fmtYen(spend)}` : ''}</small></h3>
    <ul class="items">${items.map((it, ii) => `<li class="item" draggable="true" data-d="${di}" data-i="${ii}">
      <input class="tm" type="time" value="${it.time}" data-f="time" aria-label="시간">
      <span class="tt">${esc(it.title)}</span>
      <div class="meta">${it.yen ? `<span>${L.fmtYen(it.yen)} · ${krw(it.yen)}</span>` : ''}<span class="sp"></span>
        <button class="ib" data-act="i-up" aria-label="위로" ${ii ? '' : 'disabled'}>▲</button>
        <button class="ib" data-act="i-dn" aria-label="아래로" ${ii < items.length - 1 ? '' : 'disabled'}>▼</button>
        <select data-act="i-day" aria-label="다른 날로 옮기기">${opts(di)}</select>
        <button class="ib x" data-act="i-rm" aria-label="삭제">✕</button></div></li>`).join('')}</ul>
    <form class="addrow" data-add="${di}"><input placeholder="일정 추가 (예: 13:00 쇼핑)" maxlength="120" aria-label="Day ${di + 1} 일정 추가"><button class="btn">추가</button></form></div>`;
  }).join('');
}

/* ---------- 준비물 ---------- */
function drawCheck() {
  const list = plan.checklist, done = list.filter(c => c.done).length;
  $('chk-bar').style.width = list.length ? (done / list.length * 100) + '%' : '0';
  $('chk-count').textContent = list.length ? `${list.length}개 중 ${done}개 준비 완료` : '준비물이 비어 있어요.';
  const groups = [...new Set(list.map(c => c.group))];
  $('checklist').innerHTML = groups.map(g => `<div class="cgroup"><h3>${esc(g)}</h3>${list.filter(c => c.group === g).map(c =>
    `<div class="citem${c.done ? ' done' : ''}"><label><input type="checkbox" data-chk="${esc(c.id)}"${c.done ? ' checked' : ''}>${esc(c.text)}</label><button class="ib x" data-chk-rm="${esc(c.id)}" aria-label="${esc(c.text)} 삭제">✕</button></div>`).join('')}</div>`).join('')
    + (list.length ? '' : '<button class="btn" id="chk-defaults">기본 준비물 넣기</button>');
}

function render() {
  $('f-start').value = plan.start; $('f-people').value = plan.people; $('f-rate').value = +(plan.rate * 100).toFixed(1); $('f-flight').value = plan.flightKrw || '';
  $('sum-line').textContent = isSample ? '예시 계획(오사카·교토 4박 5일)이 열려 있어요. 지도에서 도시를 고르거나 "새 계획으로 시작"을 눌러 바꿔 보세요.' : '지도에서 도시를 고르고, 박수를 정하면 예산과 일정이 자동으로 채워져요.';
  drawMap(); drawRoute(); drawPanel(); drawBudget(); drawDays(); drawCheck();
}

/* ---------- 이벤트 ---------- */
function addItemForCity(city, title, yen) {
  const p = clone(), info = L.buildDays(p);
  let di = info.findIndex(d => d.city === city); if (di < 0) di = 0;
  p.days[di].push({ id: L.uid(), time: '', title, note: '', yen });
  commit(p); toast(`Day ${di + 1}에 추가했어요`);
}
function pickCity(id) { if (C[id]) { sel = id; drawMap(); drawPanel(); } }

$('map').addEventListener('click', e => { const g = e.target.closest('[data-city]'); if (g) pickCity(g.dataset.city); });
$('map').addEventListener('keydown', e => { const g = e.target.closest('[data-city]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickCity(g.dataset.city); } });
$('city-chips').addEventListener('click', e => { const b = e.target.closest('[data-city]'); if (b) pickCity(b.dataset.city); });

$('city-panel').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const p = clone(), c = C[sel], i = +b.dataset.i;
  if (b.dataset.act === 'add-city') { p.stops.push({ city: sel, nights: 2 }); commit(p); toast(`${c.name} 2박을 경로에 추가했어요`); }
  if (b.dataset.act === 'rm-city') { p.stops = p.stops.filter(s => s.city !== sel); commit(p); }
  if (b.dataset.act === 'eat') addItemForCity(sel, `${c.eats[i].name} · ${c.eats[i].area}`, c.eats[i].yen * plan.people);
  if (b.dataset.act === 'stay') addItemForCity(sel, `체크인 · ${c.stays[i].name} (${c.stays[i].area})`, 0);
});

$('route').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const p = clone(), i = +b.dataset.i, s = p.stops[i]; if (!s) return;
  if (b.dataset.act === 'n+') s.nights = Math.min(30, s.nights + 1);
  if (b.dataset.act === 'n-') s.nights = Math.max(0, s.nights - 1);
  if (b.dataset.act === 'up' && i) [p.stops[i - 1], p.stops[i]] = [p.stops[i], p.stops[i - 1]];
  if (b.dataset.act === 'rm') p.stops.splice(i, 1);
  commit(p);
});

$('settings').addEventListener('submit', e => e.preventDefault());
$('settings').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) { const p = clone(); p.people += +b.dataset.step; commit(p); } });
$('settings').addEventListener('change', e => {
  const p = clone(), v = e.target.value;
  if (e.target.id === 'f-start') p.start = v;
  if (e.target.id === 'f-people') p.people = v;
  if (e.target.id === 'f-rate') { if (+v > 0) p.rate = +v / 100; else toast('환율은 0보다 커야 해요'); }
  if (e.target.id === 'f-flight') p.flightKrw = +v || 0;
  commit(p);
});

$('btable').addEventListener('change', e => {
  const k = e.target.dataset.ov; if (!k) return;
  const p = clone(); if (e.target.value === '') delete p.overrides[k]; else p.overrides[k] = +e.target.value;
  commit(p);
});

const days = $('days');
const at = el => { const li = el.closest('.item'); return li ? [+li.dataset.d, +li.dataset.i] : null; };
days.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
  const pos = at(b); if (!pos) return; const [d, i] = pos;
  if (b.dataset.act === 'i-up') commit(L.moveItem(plan, d, i, d, i - 1));
  if (b.dataset.act === 'i-dn') commit(L.moveItem(plan, d, i, d, i + 1));
  if (b.dataset.act === 'i-rm') { const p = clone(); p.days[d].splice(i, 1); commit(p); }
});
days.addEventListener('change', e => {
  const pos = at(e.target); if (!pos) return; const [d, i] = pos;
  if (e.target.dataset.act === 'i-day') { const to = +e.target.value; commit(L.moveItem(plan, d, i, to, plan.days[to].length)); toast(`Day ${to + 1}로 옮겼어요`); }
  if (e.target.dataset.f === 'time') { const p = clone(); p.days[d][i].time = e.target.value; commit(p); }
});
days.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.closest('[data-add]'); const inp = f.querySelector('input'); const raw = inp.value.trim(); if (!raw) return;
  const m = raw.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);
  const p = clone(); p.days[+f.dataset.add].push({ id: L.uid(), time: m ? m[1].padStart(2, '0') + ':' + m[2] : '', title: m ? m[3] : raw, note: '', yen: 0 });
  commit(p);
});
let drag = null;
days.addEventListener('dragstart', e => { const pos = at(e.target); if (!pos) return; drag = pos; e.target.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', pos.join(',')); } catch (x) {} });
days.addEventListener('dragend', () => { drag = null; days.querySelectorAll('.dragging,.over').forEach(el => el.classList.remove('dragging', 'over')); });
days.addEventListener('dragover', e => { const day = e.target.closest('.day'); if (!drag || !day) return; e.preventDefault(); days.querySelectorAll('.over').forEach(el => el !== day && el.classList.remove('over')); day.classList.add('over'); });
days.addEventListener('drop', e => {
  const day = e.target.closest('.day'); if (!drag || !day) return; e.preventDefault();
  const to = +day.dataset.day, tgt = at(e.target);
  let idx = tgt && tgt[0] === to ? tgt[1] : plan.days[to].length;
  if (drag[0] === to && drag[1] < idx && !(tgt && tgt[0] === to)) idx--;
  const from = drag; drag = null; commit(L.moveItem(plan, from[0], from[1], to, idx));
});

$('checklist').addEventListener('change', e => { const id = e.target.dataset.chk; if (!id) return; const p = clone(); const c = p.checklist.find(x => x.id === id); if (c) c.done = e.target.checked; commit(p); });
$('checklist').addEventListener('click', e => {
  const id = e.target.closest('[data-chk-rm]')?.dataset.chkRm;
  if (id) { const p = clone(); p.checklist = p.checklist.filter(x => x.id !== id); commit(p); }
  if (e.target.id === 'chk-defaults') { const p = clone(); p.checklist = DEFAULT_CHECK.map(c => ({ ...c, id: L.uid() })); commit(p); }
});
$('chk-add').addEventListener('submit', e => { e.preventDefault(); const t = $('chk-text').value.trim(); if (!t) return; const p = clone(); p.checklist.push({ id: L.uid(), group: $('chk-group').value, text: t, done: false }); commit(p); $('chk-text').value = ''; $('chk-text').focus(); });

function summaryText() {
  const info = L.buildDays(plan), rows = L.estimateBudget(plan, C), total = rows.reduce((a, r) => a + r.yen, 0);
  const lines = [`🗾 일본 여행 ${plan.days.length - 1}박 ${plan.days.length}일 (${plan.people}명)`, `경로: ${plan.stops.map(s => `${C[s.city].name} ${s.nights}박`).join(' → ') || '-'}`, `예산: ${krw(total)} (1인 ${krw(total / plan.people)}) · 100엔=${(plan.rate * 100).toFixed(1)}원`, ''];
  plan.days.forEach((items, i) => {
    lines.push(`[Day ${i + 1}${dateOf(i) ? ' ' + dateOf(i) : ''}${info[i] && info[i].city ? ' · ' + C[info[i].city].name : ''}]`);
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
  let p; try { p = await L.decodePlan(v, C); } catch (e) { toast(e.message + '. 코드 전체가 복사됐는지 확인해 주세요.'); return; }
  if (await ask('지금 계획을 받은 계획으로 바꿀까요? 지금 계획은 사라져요.')) { commit(p); $('sh-in').value = ''; sel = p.stops[0]?.city || sel; render(); toast('계획을 불러왔어요'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});
$('sh-reset').addEventListener('click', async () => {
  if (await ask('경로와 일정을 비우고 새로 시작할까요? (인원·환율·준비물은 유지)')) { const p = clone(); p.stops = []; p.days = [[]]; p.overrides = {}; p.start = ''; commit(p); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog').hidden) $('d-no').click(); });

plan = load();
render();
}
