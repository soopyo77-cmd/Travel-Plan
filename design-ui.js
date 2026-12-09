{
const D = window.JTPD, KEY = 'jtp.design.v1';
const $ = id => document.getElementById(id);
const root = document.documentElement;
let design = D.designDefaults();
try { const raw = localStorage.getItem(KEY); if (raw) design = D.normalizeDesign(JSON.parse(raw)); } catch (e) { /* 저장소 없음 */ }

let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2200); }
const fmt = (s, v) => s.unit === '배' ? `${(+v).toFixed(2).replace(/0$/, '')}배` : `${v}${s.unit}`;

function apply() {
  D.COLORS.forEach(c => root.style.removeProperty(c.css));
  for (const [k, v] of Object.entries(D.designVars(design))) root.style.setProperty(k, v);
  let shown = 0;
  design.order.forEach((k, i) => {
    const sec = $(k); if (!sec) return;
    sec.style.order = i;
    sec.hidden = design.hidden.includes(k);
    if (!sec.hidden) sec.classList.toggle('alt', shown++ % 2 === 1);
  });
  try { localStorage.setItem(KEY, JSON.stringify(design)); } catch (e) { /* 저장 불가 */ }
}

function current(c) {
  if (design.colors[c.k]) return design.colors[c.k];
  const probe = document.createElement('span'); probe.style.color = `var(${c.css})`; probe.hidden = true;
  document.body.appendChild(probe); const rgb = getComputedStyle(probe).color; probe.remove();
  const m = rgb.match(/\d+(\.\d+)?/g);
  return m && m.length >= 3 ? '#' + m.slice(0, 3).map(n => Math.round(+n).toString(16).padStart(2, '0')).join('') : c.light;
}
const toHex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000');

function build() {
  $('ds-sizes').innerHTML = D.SIZES.map(s => `<div class="row"><label for="ds-${s.k}">${s.label}</label><output id="ds-o-${s.k}">${fmt(s, design.size[s.k])}</output>
    <input type="range" id="ds-${s.k}" data-size="${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${design.size[s.k]}"></div>`).join('');
  $('ds-colors').innerHTML = D.COLORS.map(c => `<div class="crow"><span>${c.label}</span>
    <button class="lnk" data-cres="${c.k}" ${design.colors[c.k] ? '' : 'disabled'}>기본</button>
    <input type="color" data-color="${c.k}" value="${toHex(current(c))}" aria-label="${c.label} 색"></div>`).join('');
  const lab = k => D.SECTIONS.find(s => s.k === k).label;
  $('ds-secs').innerHTML = design.order.map((k, i) => `<div class="srow" tabindex="0" data-k="${k}" data-i="${i}" aria-label="${lab(k)}. 꾹 눌러 끌거나 Alt+화살표로 순서 바꾸기"><span class="grip" aria-hidden="true">⋮⋮</span><label><input type="checkbox" data-show="${k}"${design.hidden.includes(k) ? '' : ' checked'}>${lab(k)}</label></div>`).join('');
}

const ds = $('ds');
function setOpen(on) { ds.classList.toggle('open', on); ds.setAttribute('aria-hidden', String(!on)); $('ds-open').setAttribute('aria-expanded', String(on)); if (on) { build(); $('ds-close').focus(); } }
$('ds-open').addEventListener('click', () => setOpen(!ds.classList.contains('open')));
$('ds-close').addEventListener('click', () => { setOpen(false); $('ds-open').focus(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ds.classList.contains('open') && $('dialog').hidden) setOpen(false); });

ds.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.size) {
    const s = D.SIZES.find(x => x.k === t.dataset.size);
    design.size[s.k] = +t.value; $('ds-o-' + s.k).textContent = fmt(s, t.value); apply();
  }
  if (t.dataset.color) {
    design.colors[t.dataset.color] = t.value.toLowerCase(); apply();
    const b = ds.querySelector(`[data-cres="${t.dataset.color}"]`); if (b) b.disabled = false;
  }
});
ds.addEventListener('change', e => {
  const k = e.target.dataset.show; if (!k) return;
  const visible = design.order.filter(x => !design.hidden.includes(x));
  if (!e.target.checked && visible.length === 1) { e.target.checked = true; toast('섹션은 하나 이상 보여야 해요'); return; }
  design.hidden = e.target.checked ? design.hidden.filter(x => x !== k) : [...design.hidden, k];
  apply();
});
ds.addEventListener('click', e => {
  const r = e.target.closest('[data-cres]');
  if (r) { delete design.colors[r.dataset.cres]; apply(); build(); return; }
});
/* 섹션 순서: 꾹 눌러 끌기 / Alt+↑↓ */
function moveSec(i, j) {
  if (j < 0 || j >= design.order.length || i === j) return;
  const [k] = design.order.splice(i, 1); design.order.splice(j, 0, k);
  apply(); build();
}
if (window.JTPSortable) window.JTPSortable($('ds-secs'), {
  item: '.srow',
  zone: el => el.closest('#ds-secs'),
  drop({ el, next, cancel }) {
    if (cancel) return;
    const i = +el.dataset.i; let j = next ? +next.dataset.i : design.order.length;
    if (i < j) j--;
    moveSec(i, j);
  },
});
$('ds-secs').addEventListener('keydown', e => {
  const row = e.target.closest('.srow'); if (!row || e.target !== row || !e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const i = +row.dataset.i, j = i + (e.key === 'ArrowUp' ? -1 : 1);
  moveSec(i, j); $('ds-secs').querySelector(`.srow[data-i="${j}"]`)?.focus();
});
$('ds-copy').addEventListener('click', async () => {
  const code = D.encodeDesign(design); $('ds-in').value = code;
  try { await navigator.clipboard.writeText(code); toast('디자인 코드를 복사했어요'); } catch (e) { toast('아래 칸의 코드를 직접 복사해 주세요'); }
});
$('ds-apply').addEventListener('click', () => {
  const v = $('ds-in').value;
  if (!v.trim()) { toast('위 칸에 JD1. 로 시작하는 디자인 코드를 먼저 붙여 넣어 주세요'); $('ds-in').focus(); return; }
  if (!/JD1\./.test(v) && /JP1\./.test(v)) { toast('이건 일정 공유 코드예요. 페이지 아래 "공유" 칸에 붙여 넣어 주세요'); return; }
  try { design = D.decodeDesign($('ds-in').value); apply(); build(); toast('디자인을 적용했어요'); }
  catch (err) { toast(err.message + '. 코드 전체가 복사됐는지 확인해 주세요'); }
});
$('ds-reset').addEventListener('click', () => { design = D.designDefaults(); apply(); build(); toast('기본 디자인으로 돌아왔어요'); });

apply();
}
