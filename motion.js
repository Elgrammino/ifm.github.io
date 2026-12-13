/* МФИ 2027 — слой движения. Подключается после основного скрипта.
   Ничего не меняет в логике приложения: наблюдает за DOM и добавляет анимации.
   При prefers-reduced-motion оставляет статическую обратную связь. */
(() => {
  'use strict';
  const body = document.body;
  const view = document.getElementById('v');
  if (!view || !view.animate) return;

  const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const EASE = 'cubic-bezier(.16,1,.3,1)';
  const navButtons = Array.from(document.querySelectorAll('#nv [data-view]'));
  const scroller = document.getElementById('app-scroll');
  const navIndex = () => navButtons.findIndex(b => b.getAttribute('aria-current') === 'page');
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  /* ── 3. Свет под пальцем на карточках ───────────────────────────────── */
  const GLOW = '.cd, .next-event, .ann > .event-ticket';
  let glow, glowPointer, glowTimer, glowFrame, pointer;
  const place = () => {
    glowFrame = undefined;
    if (!glow || !glow.isConnected) return;
    const r = glow.getBoundingClientRect();
    glow.firstElementChild.style.transform = `translate3d(${pointer.x-r.left-240}px,${pointer.y-r.top-240}px,0)`;
  };
  const unglow = () => {
    clearTimeout(glowTimer);
    if (glowFrame !== undefined) cancelAnimationFrame(glowFrame);
    glowFrame = glowPointer = undefined;
    if (!glow) return;
    const layer = glow;
    glow = undefined;
    layer.classList.remove('on');
    setTimeout(()=>layer.remove(),260);
  };
  const lightAt = (card, event) => {
    pointer = {x:event.clientX,y:event.clientY};
    if (card !== glow?.parentElement) {
      unglow();
      if (!card) return;
      glow = document.createElement('span');
      glow.className = 'card-touch-light';
      glow.setAttribute('aria-hidden','true');
      glow.append(document.createElement('span'));
      card.append(glow);
      place();
      glow.classList.add('on');
    } else if (glowFrame === undefined) {
      glowFrame = requestAnimationFrame(place);
    }
  };
  document.addEventListener('pointerdown', e => {
    if (reduce.matches || !e.isPrimary || body.classList.contains('tab-moving')) return;
    const el = e.target.closest?.(GLOW);
    if (!el) return;
    clearTimeout(glowTimer);
    lightAt(el,e);
    glowPointer = e.pointerId;
  }, { passive: true });
  document.addEventListener('pointermove', e => {
    if (reduce.matches) return;
    if (body.classList.contains('tab-moving')) { unglow(); return; }
    if (e.pointerType === 'mouse') lightAt(e.target.closest?.(GLOW),e);
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => {
    if (e.pointerType !== 'mouse' && glowPointer === e.pointerId) glowTimer = setTimeout(unglow, 140);
  }, { passive: true }));
  window.addEventListener('blur', unglow);
  reduce.addEventListener?.('change', unglow);

  function pulseOutline(host, color, duration) {
    const outline = document.createElement('span');
    outline.className = 'motion-outline';
    outline.setAttribute('aria-hidden','true');
    outline.style.color = color;
    host.append(outline);
    const remove = () => outline.remove();
    outline.animate([
      { transform:'scale(1)', opacity:.55 },
      { transform:'scale(1.025)', opacity:0 }
    ], { duration, easing:'ease-out' }).finished.then(remove,remove);
  }

  /* ── 5. Искры при добавлении в избранное ────────────────────────────── */
  function burst(button) {
    if (reduce.matches || !button || !button.getBoundingClientRect) return;
    const r = button.getBoundingClientRect();
    if (!r.width) return;
    const x = r.width > 90 ? r.left + 26 : r.left + r.width / 2;
    const y = r.top + r.height / 2;
    window.IFMParticles?.burst(x, y);
    buzz(14);
  }
  const baseAck = window.acknowledgeFavourite;
  if (typeof baseAck === 'function') {
    window.acknowledgeFavourite = function (button, selected) {
      const out = baseAck.apply(this, arguments);
      if (selected) burst(button);
      return out;
    };
  }

  /* ── 8. Заметка: галочка «сохранено», только если запись удалась ────── */
  let savedTimer = 0, savedHint;
  function setSaved(hint, saved) {
    hint.classList.toggle('is-saved',saved);
    hint.firstElementChild.setAttribute('aria-hidden',String(saved));
    hint.lastElementChild.setAttribute('aria-hidden',String(!saved));
  }
  function clearSaved() {
    clearTimeout(savedTimer);
    if (savedHint) setSaved(savedHint,false);
    savedHint = undefined;
  }
  function showSaved(area) {
    if (!area?.isConnected) return;
    const hint = area.closest('.event-note')?.querySelector('.note-hint');
    if (!hint) return;
    clearSaved();
    savedHint = hint;
    setSaved(hint,true);
    savedTimer = setTimeout(clearSaved,2400);
  }
  let idleTimer = 0;
  const baseSave = window.saveNote;
  if (typeof baseSave === 'function') {
    window.saveNote = function (id, value) {
      const out = baseSave.apply(this, arguments);
      const area = document.activeElement && document.activeElement.tagName === 'TEXTAREA' ? document.activeElement : null;
      clearTimeout(idleTimer);
      clearSaved();
      if (area && value.trim()) idleTimer = setTimeout(() => {
        try {
          const prefix = 'ifm2027:' + storageScope + ':';
          const saved = JSON.parse(backend.getItem(prefix+'notes') || '{}');
          const savedMeta = JSON.parse(backend.getItem(prefix+'notemeta') || '{}');
          if (saved[id] === value && JSON.stringify(savedMeta[id]) === JSON.stringify(notemeta[id])) showSaved(area);
        } catch {}
      }, 650);
      return out;
    };
  }

  /* ── 9. Сдвиг расписания и новые новости: меняется — подсвечиваем ───── */
  let timeSnap = {}, timeContext;
  const currentContext = () => navIndex() + '|' + Array.from(view.querySelectorAll('[data-filter-key][aria-pressed="true"]'), el => el.dataset.filterKey).join(',');
  const timeKey = (el, i) => {
    const ev = el.closest('[data-open-event]') || el.querySelector && el.querySelector('[data-open-event]');
    return ev ? 'e' + ev.getAttribute('data-open-event') : el.className + i;
  };
  const timeNodes = () => Array.from(view.querySelectorAll('.schedule-time, .tm, .event-cue time, .next-event time'));
  const portraitObserver = typeof IntersectionObserver === 'function' && new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) target.classList.toggle('is-outside',!isIntersecting);
  }, {root:scroller,rootMargin:'80px 0px'});
  function observePortraits() {
    if (!portraitObserver) return;
    portraitObserver.disconnect();
    for (const portrait of view.querySelectorAll('.portrait-shine')) portraitObserver.observe(portrait);
  }
  function snapTimes() {
    timeContext = currentContext();
    timeSnap = {};
    timeNodes().forEach((el, i) => { timeSnap[timeKey(el, i)] = el.textContent.trim(); });
  }
  function highlightChanges() {
    if (reduce.matches) return;
    timeNodes().forEach((el, i) => {
      const k = timeKey(el, i), was = timeSnap[k];
      if (was === undefined || was === el.textContent.trim()) return;
      if (el.classList.contains('schedule-time')) {
        el.animate([{ opacity: .48 }, { opacity: 1 }], { duration: 200, easing: EASE });
        return;
      }
      el.animate([{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: EASE });
      const card = el.closest('.cd, .event-ticket');
      if (card && !card.querySelector('.motion-outline')) pulseOutline(card,'var(--gold)',900);
    });
  }
  // Capture before the synchronous render. Publication timestamps survive edits.
  const newsRows = () => [...view.querySelectorAll('.news-list [data-news-ts]')];
  const jumpButton = () => view.querySelector('.news-jump');
  const stopJump = () => jumpButton()?.remove();
  scroller.addEventListener('scroll',()=>{
    if (scroller.scrollTop <= 1) stopJump();
  },{passive:true});
  function offerNews(ts) {
    const button = document.createElement('button');
    button.className = 'btn news-jump';
    button.type = 'button';
    button.dataset.target = ts;
    button.textContent = '↑ Новая новость';
    button.addEventListener('click',()=>{
      stopJump();
      scroller.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
      view.focus({preventScroll:true});
    });
    view.querySelector('.news-view').append(button);
    // Do not cover the first lines indefinitely or remove a focused control.
    const hide = () => {
      if (!button.isConnected || button.matches(':focus')) return;
      button.animate([{opacity:1},{opacity:0}],{duration:110,fill:'forwards'}).finished.then(()=>{
        if (button.matches(':focus')) button.getAnimations().forEach(a=>a.cancel());
        else button.remove();
      },()=>{});
    };
    setTimeout(hide,4000);
    button.addEventListener('blur',hide);
    window.IFMNotice?.show(button,true);
  }
  window.IFMNewsMotion = () => {
    if (!view.querySelector('.news-view')) return;
    const before = newsRows();
    const previous = new Map(before.map(el=>[el.dataset.newsTs,el.getBoundingClientRect()]));
    const pending = jumpButton()?.dataset.target;
    const bounds = scroller.getBoundingClientRect();
    const reading = scroller.scrollTop > 1;
    return () => {
      const after = newsRows();
      const latest = after[0]?.dataset.newsTs;
      if (!latest) return;
      const fresh = !previous.has(latest) && (!before.length || +latest > +before[0].dataset.newsTs);
      if (reading) {
        const byId = new Map(after.map(el=>[el.dataset.newsTs,el]));
        for (const [ts, rect] of previous) {
          if (rect.bottom <= bounds.top || !byId.has(ts)) continue;
          scroller.scrollTop += byId.get(ts).getBoundingClientRect().top - rect.top;
          break;
        }
        if (scroller.scrollTop > 1 && (fresh || pending === latest)) offerNews(latest);
        return;
      }
      if (!fresh || body.matches('.loading,.tab-moving,.sheet-open') || document.hidden) return;
      const easing = 'cubic-bezier(.23,1,.32,1)';
      const visible = [];
      for (const el of after) {
        const rect = el.getBoundingClientRect();
        if (rect.top >= bounds.bottom) break;
        visible.push([el,rect.top,previous.get(el.dataset.newsTs)]);
      }
      for (const [el,top,old] of visible) {
        if (!old) {
          el.animate([{opacity:0},{opacity:1}],{duration:reduce.matches?100:180,delay:reduce.matches?0:80,easing,fill:'backwards'});
        } else if (!reduce.matches && old.top !== top) {
          el.animate([{transform:'translateY('+(old.top-top)+'px)'},{transform:'none'}],{duration:220,easing});
        }
      }
      if (!reduce.matches) after[0].classList.add('news-arrival');
    };
  };

  function refreshTimes() {
    if (!body.classList.contains('loading') && !body.classList.contains('tab-moving') && currentContext() === timeContext) highlightChanges();
    snapTimes();
  }
  // подключаемся к жизненному циклу экрана: сравнение до и после перерисовки
  new MutationObserver(() => {
    refreshTimes();
    observePortraits();
  }).observe(view, { childList: true });
  view.addEventListener('ifm:schedule-refresh', refreshTimes);
  view.addEventListener('ifm:day-change', snapTimes);
  setTimeout(snapTimes, 0);
  observePortraits();

  /* ── 10. Потяни вниз, чтобы обновить программу ──────────────────────── */
  const bar = document.createElement('div');
  bar.className = 'ptr-bar'; bar.setAttribute('aria-hidden', 'true');
  const ptr = document.createElement('div');
  ptr.className = 'ptr'; ptr.setAttribute('aria-hidden', 'true');
  ptr.innerHTML = '<svg viewBox="0 0 26 26"><circle class="ring" cx="13" cy="13" r="10"/></svg><span></span>';
  document.body.append(bar, ptr);
  const ptrText = ptr.querySelector('span'), ring = ptr.querySelector('.ring');
  const THRESHOLD = 74;
  let startY = 0, startX = 0, pull = 0, active = false, busy = false, decided = false;
  let pullFrame, hideTimer;

  const setPull = d => {
    const eased = Math.min(110, d * .55);
    const p = Math.min(1, eased / (THRESHOLD * .55));
    ptr.style.opacity = String(Math.min(1, p * 1.2));
    ptr.style.transform = `translate(-50%, ${Math.min(eased, 70) - 50}px) scale(${.85 + .15 * p})`;
    ring.style.strokeDashoffset = String(62.8 * (1 - p));
    const label = d >= THRESHOLD ? 'Отпустите' : 'Потяните';
    if (ptrText.textContent !== label) ptrText.textContent = label;
  };
  const cancelPullPaint = () => {
    if (pullFrame !== undefined) cancelAnimationFrame(pullFrame);
    pullFrame = undefined;
  };
  const hidePtr = () => {
    cancelPullPaint();
    clearTimeout(hideTimer);
    ptr.style.transition = 'opacity 240ms ease, transform 320ms ease';
    ptr.style.opacity = '0';
    ptr.style.transform = 'translate(-50%, -60px)';
    hideTimer = setTimeout(() => { ptr.style.transition = ''; ptr.className = 'ptr'; ring.style.strokeDashoffset = ''; }, 340);
  };
  const canStart = e => !e.defaultPrevented && !busy && !reduce.matches && scroller?.contains(e.target) &&
    scroller.scrollTop <= 0 && !body.classList.contains('loading') && !body.classList.contains('sheet-open') &&
    !body.classList.contains('install-view') && !(e.target.closest && e.target.closest('.tabs, textarea, input, #sh'));

  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || !canStart(e)) {
      if (active && pull) { hidePtr(); pull = 0; }
      active = false; return;
    }
    startY = e.touches[0].clientY; startX = e.touches[0].clientX; pull = 0; active = true; decided = false;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!active || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
    if (!decided) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      decided = true;
      if (dy <= 0 || Math.abs(dx) * 1.15 > dy || scroller.scrollTop > 0 || body.classList.contains('tab-dragging')) { active = false; return; }
      clearTimeout(hideTimer);
      ptr.className = 'ptr';
      ptr.style.transition = '';
    }
    pull = Math.max(0, dy - 8);
    if (pullFrame === undefined) {
      pullFrame = requestAnimationFrame(() => {
        pullFrame = undefined;
        setPull(pull);
      });
    }
  }, { passive: true });
  const endPull = async event => {
    if (!active) return;
    active = false;
    cancelPullPaint();
    if (!pull) return;
    if (event.type === 'touchcancel' || pull < THRESHOLD || reduce.matches) { hidePtr(); pull = 0; return; }
    pull = 0; busy = true;
    buzz(12);
    ptr.className = 'ptr spin'; ptrText.textContent = 'Проверяем';
    ptr.style.opacity = '1'; ptr.style.transform = 'translate(-50%, 4px)';
    body.classList.add('is-refreshing');
    const t0 = performance.now();
    try { if (typeof window.retryProgram === 'function') await window.retryProgram(); } catch (e) {}
    const st = document.getElementById('program-status');
    const ok = !(st && !st.hidden);
    await new Promise(r => setTimeout(r, Math.max(0, 700 - (performance.now() - t0))));
    body.classList.remove('is-refreshing');
    ptr.className = 'ptr ' + (ok ? 'ok' : 'bad');
    ptrText.textContent = ok ? 'Программа актуальна' : 'Нет связи';
    buzz(ok ? 10 : [10, 40, 10]);
    await new Promise(r => setTimeout(r, 1100));
    hidePtr(); busy = false;
  };
  document.addEventListener('touchend', endPull, { passive: true });
  document.addEventListener('touchcancel', endPull, { passive: true });
})();
