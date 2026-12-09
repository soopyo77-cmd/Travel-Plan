/* 꾹 눌러 끌기 (마우스·터치 공통). 터치는 0.25초 누르고 있으면 들리고, 마우스는 조금 움직이면 들림.
   sortable(root, { item, zone(el) → 놓을 목록 요소, mark?(list) → 강조할 요소, drop({ el, list, next, cancel }) }) */
(function (root) {
  let drag = null;
  const NO = 'input,button,select,textarea,a,label input';

  function sortable(box, o) {
    box.addEventListener('pointerdown', e => {
      const el = e.target.closest(o.item);
      if (!el || !box.contains(el) || e.target.closest(NO) || e.button > 0 || drag) return;
      const st = { o, el, id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: false };
      if (st.type !== 'mouse') st.timer = setTimeout(() => lift(st), 250);
      drag = st;
    });
    box.addEventListener('contextmenu', e => { const el = e.target.closest(o.item); if (el && box.contains(el) && !e.target.closest(NO)) e.preventDefault(); });
  }

  function lift(st) {
    if (drag !== st || st.on) return;
    st.on = true;
    const r = st.el.getBoundingClientRect();
    st.dx = st.x0 - r.left; st.dy = st.y0 - r.top;
    // 같은 부모 안에 두어야 목록 스타일이 그대로 적용됨
    st.ghost = st.el.cloneNode(true); st.ghost.classList.add('ghost'); st.ghost.removeAttribute('tabindex'); st.ghost.removeAttribute('id');
    Object.assign(st.ghost.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
    st.el.parentElement.appendChild(st.ghost);
    st.el.classList.add('dragging');
    st.ph = document.createElement(st.el.tagName); st.ph.className = 'ph'; st.ph.style.height = r.height + 'px';
    st.el.after(st.ph);
    document.body.classList.add('dragging-item');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) { /* 진동 없음 */ }
    move(st); scroll(st);
  }

  const items = (list, st) => [...list.children].filter(c => c.matches(st.o.item) && c !== st.el && !c.classList.contains('ghost'));
  function move(st) {
    st.ghost.style.left = (st.x - st.dx) + 'px'; st.ghost.style.top = (st.y - st.dy) + 'px';
    const hit = document.elementFromPoint(st.x, st.y); if (!hit) return;
    const list = st.o.zone(hit); if (!list) return;
    const m = st.o.mark ? st.o.mark(list) : list;
    if (st.marked !== m) { if (st.marked) st.marked.classList.remove('drop-target'); m.classList.add('drop-target'); st.marked = m; }
    const before = items(list, st).find(c => { const r = c.getBoundingClientRect(); return st.y < r.top + r.height / 2; });
    if (before) list.insertBefore(st.ph, before); else list.appendChild(st.ph);
  }
  function scroll(st) {
    if (drag !== st || !st.on) return;
    const edge = 70, v = st.y < edge ? -(edge - st.y) / 4 : st.y > innerHeight - edge ? (st.y - innerHeight + edge) / 4 : 0;
    // 디자인 패널처럼 안쪽에서 스크롤되는 곳이면 그 안을 스크롤
    const sc = st.el.closest('.ds') || null;
    if (v) { if (sc) sc.scrollTop += v; else scrollBy(0, v); move(st); }
    requestAnimationFrame(() => scroll(st));
  }

  addEventListener('pointermove', e => {
    const st = drag; if (!st || e.pointerId !== st.id) return;
    st.x = e.clientX; st.y = e.clientY;
    if (!st.on) {
      const far = Math.hypot(st.x - st.x0, st.y - st.y0);
      if (st.type === 'mouse' && far > 5) lift(st);
      else if (st.type !== 'mouse' && far > 10) { clearTimeout(st.timer); drag = null; } // 그냥 스크롤
      return;
    }
    move(st);
  });
  // 끄는 동안 화면이 같이 스크롤되지 않게
  addEventListener('touchmove', e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });

  function end(e, cancel) {
    const st = drag; if (!st || (e && e.pointerId !== st.id)) return;
    clearTimeout(st.timer); drag = null;
    if (!st.on) return;
    document.body.classList.remove('dragging-item');
    if (st.marked) st.marked.classList.remove('drop-target');
    st.ghost.remove(); st.el.classList.remove('dragging');
    let next = st.ph.nextElementSibling;
    while (next && (next === st.el || next.classList.contains('ghost') || !next.matches(st.o.item))) next = next.nextElementSibling;
    const list = st.ph.parentElement;
    st.ph.remove();
    st.o.drop({ el: st.el, list, next, cancel });
  }
  addEventListener('pointerup', e => end(e, false));
  addEventListener('pointercancel', e => end(e, true));

  root.JTPSortable = sortable;
})(typeof window !== 'undefined' ? window : globalThis);
