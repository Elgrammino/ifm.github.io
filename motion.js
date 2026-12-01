/* МФИ 2027 — слой движения. Подключается после основного скрипта.
   Ничего не меняет в логике приложения: наблюдает за DOM и добавляет анимации.
   При prefers-reduced-motion оставляет статическую обратную связь. */
(() => {
  'use strict';
  const body = document.body;
  const view = document.getElementById('v');
  const sheet = document.getElementById('sh');
  if (!view || !view.animate) return;

  const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const EASE = 'cubic-bezier(.16,1,.3,1)';
  const navButtons = Array.from(document.querySelectorAll('#nv [data-view]'));
  const navIndex = () => navButtons.findIndex(b => b.getAttribute('aria-current') === 'page');
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  /* ── 1. Выход экрана: каскад карточек + направление по вкладкам ─────── */
  let lastKey = '', lastIdx = -1, raf = 0, pendingFirst = false;

  const stateKey = () => {
    const on = Array.from(view.querySelectorAll('.chip[aria-pressed="true"], .subview .btn[aria-pressed="true"]'));
    return navIndex() + '|' + on.map(n => n.textContent.trim()).join(',');
  };

  function cascade(dir, sameTab, first) {
    const items = sameTab
      ? Array.from(view.querySelectorAll(':scope > .cd'))
      : Array.from(view.children);
    items.slice(0, 12).forEach((el, i) => {
      const dx = sameTab || first ? 0 : dir * 18;
      const dy = sameTab ? 10 : 20;
      el.animate(
        [{ opacity: 0, transform: `translate(${dx}px,${dy}px)` }, { opacity: 1, transform: 'none' }],
        { duration: sameTab ? 340 : 560, delay: (first ? 140 : 0) + i * (sameTab ? 26 : 42), easing: EASE, fill: 'backwards' }
      );
    });
  }

  function onView() {
    raf = 0;
    if (reduce.matches) { snapshotChips(); return; }
    if (body.classList.contains('loading')) { pendingFirst = true; return; }
    const idx = navIndex();
    const key = stateKey();
    flipChips();
    if (key !== lastKey) {
      const first = lastKey === '';
      cascade(Math.sign(idx - lastIdx) || 1, !first && idx === lastIdx, first);
      lastKey = key;
      lastIdx = idx;
    }
    snapshotChips();
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(onView); };
  new MutationObserver(schedule).observe(view, { childList: true });

  // первая отрисовка идёт под заставкой — ждём, пока она уйдёт
  new MutationObserver(() => {
    if (pendingFirst && !body.classList.contains('loading')) { pendingFirst = false; schedule(); }
  }).observe(body, { attributes: true, attributeFilter: ['class'] });

  /* ── 2. Золотая «таблетка» фильтра перетекает на новую кнопку ───────── */
  let chipRects = {};
  const groupOf = chip => (chip.closest('[role="group"]') || chip.parentElement);
  const groupKey = chip => navIndex() + ':' + (groupOf(chip).getAttribute('aria-label') || chip.parentElement.className);

  function snapshotChips() {
    chipRects = {};
    view.querySelectorAll('.chip[aria-pressed="true"]').forEach(chip => {
      chipRects[groupKey(chip)] = { l: chip.offsetLeft, t: chip.offsetTop, w: chip.offsetWidth, h: chip.offsetHeight };
    });
  }

  function flipChips() {
    if (reduce.matches) return;
    view.querySelectorAll('.chip[aria-pressed="true"]').forEach(chip => {
      const from = chipRects[groupKey(chip)];
      if (!from) return;
      const to = { l: chip.offsetLeft, t: chip.offsetTop, w: chip.offsetWidth, h: chip.offsetHeight };
      if (from.l === to.l && from.t === to.t && from.w === to.w) return;
      const host = chip.offsetParent || chip.parentElement;
      const ghost = document.createElement('span');
      ghost.className = 'flip-ghost';
      host.appendChild(ghost);
      chip.classList.add('flip-wait');
      if (!to.w || !to.h) { ghost.remove(); chip.classList.remove('flip-wait'); return; }
      Object.assign(ghost.style,{left:to.l+'px',top:to.t+'px',width:to.w+'px',height:to.h+'px'});
      const done = () => { ghost.remove(); chip.classList.remove('flip-wait'); };
      const a = ghost.animate([
        {transform:`translate(${from.l-to.l}px,${from.t-to.t}px) scale(${from.w/to.w},${from.h/to.h})`},
        {transform:'none'}
      ], { duration: 380, easing: 'cubic-bezier(.3,1.25,.5,1)', fill: 'both' });
      const ink = getComputedStyle(chip).color;
      chip.animate([{ color: '#f7f2fb' }, { color: '#f7f2fb', offset: .38 }, { color: ink, offset: .52 }], { duration: 380 });
      a.onfinish = done; a.oncancel = done;
    });
  }

  /* ── 3. Свет под пальцем на карточках ───────────────────────────────── */
  const GLOW = '.cd, .next-event, .ann > .event-ticket';
  let glowEl = null, glowPointer = null, glowTimer = 0;
  const place = (el, e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  };
  const unglow = () => {
    clearTimeout(glowTimer);
    if (glowEl) glowEl.classList.remove('glow');
    glowEl = null;
    glowPointer = null;
  };
  document.addEventListener('pointerdown', e => {
    if (reduce.matches) return;
    const el = e.target.closest && e.target.closest(GLOW);
    if (!el) return;
    unglow(); glowEl = el; glowPointer = e.pointerId; place(el, e); el.classList.add('glow');
  }, { passive: true });
  document.addEventListener('pointermove', e => {
    if (reduce.matches) return;
    if (e.pointerType === 'mouse') {
      const el = e.target.closest && e.target.closest(GLOW);
      if (el !== glowEl) { unglow(); if (el) { glowEl = el; el.classList.add('glow'); } }
      if (glowEl) place(glowEl, e);
    } else if (e.pointerId === glowPointer && glowEl?.isConnected) {
      place(glowEl, e);
    }
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => {
    if (e.pointerType !== 'mouse' && glowPointer === e.pointerId) glowTimer = setTimeout(unglow, 140);
  }, { passive: true }));
  window.addEventListener('blur', unglow);
  reduce.addEventListener?.('change', unglow);

  /* ── 4. Навигация: отскок вкладки и лёгкая вибрация ─────────────────── */
  navButtons.forEach(btn => btn.addEventListener('click', () => {
    if (reduce.matches) return;
    buzz(8);
    btn.classList.remove('pop');
    void btn.offsetWidth;
    btn.classList.add('pop');
    btn.addEventListener('animationend', () => btn.classList.remove('pop'), { once: true });
  }));

  /* ── 5. Искры при добавлении в избранное ────────────────────────────── */
  const COLORS = ['#f7dcb1', '#d5ff72', '#a35cff', '#fff2d9'];
  function burst(button) {
    if (reduce.matches || !button || !button.getBoundingClientRect) return;
    const r = button.getBoundingClientRect();
    if (!r.width) return;
    const x = r.width > 90 ? r.left + 26 : r.left + r.width / 2;
    const y = r.top + r.height / 2;
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.className = 'spark';
      s.style.background = COLORS[i % COLORS.length];
      document.body.appendChild(s);
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * .5;
      const dist = 26 + Math.random() * 26;
      s.animate(
        [{ transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
         { transform: `translate(${x + Math.cos(ang) * dist}px,${y + Math.sin(ang) * dist}px) scale(0)`, opacity: 0 }],
        { duration: 560 + Math.random() * 160, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }
      ).finished.then(() => s.remove(), () => s.remove());
    }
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

  /* ── 6. Лист деталей: содержимое въезжает каскадом ──────────────────── */
  if (sheet) {
    let played = false;
    const playSheet = () => {
      if (!body.classList.contains('sheet-open')) { played = false; return; }
      if (played || reduce.matches || !sheet.children.length) return;
      played = true;
      Array.from(sheet.children).filter(el => !el.matches('.back')).slice(0, 9).forEach((el, i) => el.animate(
        [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
        { duration: 480, delay: 90 + i * 45, easing: EASE, fill: 'backwards' }
      ));
    };
    new MutationObserver(playSheet).observe(sheet, { childList: true });
    new MutationObserver(playSheet).observe(body, { attributes: true, attributeFilter: ['class'] });
  }


  /* ── 7. Скелетоны на заставке ───────────────────────────────────────── */
  const splash = document.getElementById('splash');
  if (splash && !splash.querySelector('.sk-stack')) {
    const sk = document.createElement('div');
    sk.className = 'sk-stack';
    sk.setAttribute('aria-hidden', 'true');
    sk.innerHTML = '<i></i><i></i><i></i>';
    splash.appendChild(sk);
  }

  /* ── 8. Заметка: галочка «сохранено», только если запись удалась ────── */
  let savedTimer = 0, savedEl = null;
  function showSaved(area) {
    if (!area || !area.isConnected) return;
    const host = area.closest('.event-note') || area.parentElement;
    if (savedEl) savedEl.remove();
    clearTimeout(savedTimer);
    savedEl = document.createElement('div');
    savedEl.className = 'note-saved';
    savedEl.setAttribute('role', 'status');
    savedEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Заметка сохранена на этом устройстве</span>';
    host.appendChild(savedEl);
    if (!reduce.matches) {
      area.animate([{ boxShadow: '0 0 0 0 rgb(213 255 114 / .5)' }, { boxShadow: '0 0 0 5px rgb(213 255 114 / 0)' }], { duration: 650, easing: 'ease-out' });
      savedEl.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
    }
    const el = savedEl;
    savedTimer = setTimeout(() => {
      const remove = () => { el.remove(); if (savedEl === el) savedEl = null; };
      if (reduce.matches) remove();
      else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(remove, remove);
    }, 2400);
  }
  let idleTimer = 0;
  const baseSave = window.saveNote;
  if (typeof baseSave === 'function') {
    window.saveNote = function (id, value) {
      const out = baseSave.apply(this, arguments);
      const area = document.activeElement && document.activeElement.tagName === 'TEXTAREA' ? document.activeElement : null;
      clearTimeout(idleTimer);
      if (savedEl) { savedEl.remove(); savedEl = null; clearTimeout(savedTimer); }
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
  let timeSnap = {}, newsFirst = '';
  const timeKey = (el, i) => {
    const ev = el.closest('[data-open-event]') || el.querySelector && el.querySelector('[data-open-event]');
    return ev ? 'e' + ev.getAttribute('data-open-event') : el.className + i;
  };
  const timeNodes = () => Array.from(view.querySelectorAll('.tm, .event-cue time, .next-event time'));
  function snapTimes() {
    timeSnap = {};
    timeNodes().forEach((el, i) => { timeSnap[timeKey(el, i)] = el.textContent.trim(); });
    const c = view.querySelector('.cd');
    newsFirst = navButtons[navIndex()] && navButtons[navIndex()].dataset.view === 'news' && c ? c.textContent : '';
  }
  function highlightChanges() {
    if (reduce.matches) return;
    timeNodes().forEach((el, i) => {
      const k = timeKey(el, i), was = timeSnap[k];
      if (was === undefined || was === el.textContent.trim()) return;
      el.animate([{ transform: 'translateY(70%)', opacity: 0, color: '#f7dcb1' }, { transform: 'none', opacity: 1 }], { duration: 620, easing: EASE });
      const card = el.closest('.cd, .event-ticket');
      if (card) card.animate([{ boxShadow: '0 0 0 0 rgb(247 220 177 / .55)' }, { boxShadow: '0 0 0 6px rgb(247 220 177 / 0)' }], { duration: 900, easing: 'ease-out' });
    });
    const c = view.querySelector('.cd');
    if (newsFirst && c && c.textContent !== newsFirst) {
      c.animate([{ opacity: 0, transform: 'translateY(-18px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.3,1.3,.5,1)' });
      c.animate([{ boxShadow: '0 0 0 0 rgb(213 255 114 / .5)' }, { boxShadow: '0 0 0 7px rgb(213 255 114 / 0)' }], { duration: 1000, easing: 'ease-out' });
    }
  }
  // подключаемся к жизненному циклу экрана: сравнение до и после перерисовки
  new MutationObserver(() => {
    if (body.classList.contains('loading') || !lastKey) return;
    if (stateKey() === lastKey) highlightChanges();
    snapTimes();
  }).observe(view, { childList: true });
  setTimeout(snapTimes, 0);

  /* ── 10. Потяни вниз, чтобы обновить программу ──────────────────────── */
  const scroller = document.getElementById('app-scroll');
  const bar = document.createElement('div');
  bar.className = 'ptr-bar'; bar.setAttribute('aria-hidden', 'true');
  const ptr = document.createElement('div');
  ptr.className = 'ptr'; ptr.setAttribute('aria-hidden', 'true');
  ptr.innerHTML = '<svg viewBox="0 0 26 26"><circle class="ring" cx="13" cy="13" r="10"/></svg><span></span>';
  document.body.append(bar, ptr);
  const ptrText = ptr.querySelector('span'), ring = ptr.querySelector('.ring');
  const THRESHOLD = 74;
  let startY = 0, startX = 0, pull = 0, active = false, busy = false, decided = false;

  const setPull = d => {
    const eased = Math.min(110, d * .55);
    const p = Math.min(1, eased / (THRESHOLD * .55));
    view.style.transform = `translateY(${eased}px)`;
    ptr.style.opacity = String(Math.min(1, p * 1.2));
    ptr.style.transform = `translate(-50%, ${Math.min(eased, 70) - 50}px) scale(${.85 + .15 * p})`;
    ring.style.strokeDashoffset = String(62.8 * (1 - p));
    ptrText.textContent = d >= THRESHOLD ? 'Отпустите' : 'Потяните';
  };
  const settle = (ms = 480) => {
    view.style.transition = `transform ${ms}ms cubic-bezier(.34,1.3,.5,1)`;
    view.style.transform = '';
    setTimeout(() => { view.style.transition = ''; }, ms);
  };
  const hidePtr = () => {
    ptr.style.transition = 'opacity 240ms ease, transform 320ms ease';
    ptr.style.opacity = '0';
    ptr.style.transform = 'translate(-50%, -60px)';
    setTimeout(() => { ptr.style.transition = ''; ptr.className = 'ptr'; ring.style.strokeDashoffset = ''; }, 340);
  };
  const canStart = e => !busy && !reduce.matches && scroller?.contains(e.target) &&
    scroller.scrollTop <= 0 && !body.classList.contains('loading') && !body.classList.contains('sheet-open') &&
    !body.classList.contains('install-view') && !(e.target.closest && e.target.closest('.tabs, textarea, input, #sh'));

  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || !canStart(e)) {
      if (active && pull) { settle(); hidePtr(); pull = 0; }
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
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || scroller.scrollTop > 0) { active = false; return; }
      view.style.transition = ''; ptr.style.transition = '';
    }
    pull = Math.max(0, dy - 8);
    setPull(pull);
  }, { passive: true });
  const endPull = async event => {
    if (!active) return;
    active = false;
    if (!pull) return;
    if (event.type === 'touchcancel' || pull < THRESHOLD || reduce.matches) { settle(); hidePtr(); pull = 0; return; }
    pull = 0; busy = true;
    buzz(12);
    ptr.className = 'ptr spin'; ptrText.textContent = 'Проверяем';
    ptr.style.opacity = '1'; ptr.style.transform = 'translate(-50%, 4px)';
    view.style.transition = 'transform 320ms cubic-bezier(.34,1.3,.5,1)'; view.style.transform = 'translateY(46px)';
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
    settle(520);
    await new Promise(r => setTimeout(r, 1100));
    hidePtr(); busy = false;
  };
  document.addEventListener('touchend', endPull, { passive: true });
  document.addEventListener('touchcancel', endPull, { passive: true });

  /* Экран установки: подсказки после завершения портала. */
  const install = document.getElementById('install');
  if (install && !install.hidden) initInstallGuide(install);

  function initInstallGuide(screen) {
    const svg = screen.querySelector('#install-portal');
    const core = svg?.querySelector('.portal-core');
    const tip = svg?.querySelector('.portal-point');
    const steps = [...screen.querySelectorAll('.install-instructions:not([hidden]) li')];
    if (!core || !tip || steps.length < 2) return;

    const ready = () => screen.classList.contains('install-aimed') && !screen.classList.contains('install-acting');
    const visible = () => ready() && !document.hidden && !screen.hidden && !reduce.matches;
    let step = 0, stepTimer = 0, cometTimer = 0, frame = 0;
    let dots = [];

    function select(index) {
      step = index;
      steps.forEach((el, i) => el.classList.toggle('step-on', i === step));
    }
    function scheduleStep(delay) {
      clearTimeout(stepTimer);
      stepTimer = setTimeout(() => {
        if (!visible()) return;
        select((step + 1) % steps.length);
        scheduleStep(2700);
      }, delay);
    }
    function clearComet() {
      clearTimeout(cometTimer);
      cancelAnimationFrame(frame);
      cometTimer = frame = 0;
      dots.forEach(dot => { dot.style.opacity = '0'; });
    }
    function points() {
      const ns = 'http://www.w3.org/2000/svg';
      return Array.from({ length: 8 }, (_, i) => {
        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('r', String(3.1 - i * .32));
        dot.setAttribute('fill', i ? '#fce3a2' : '#fff');
        dot.setAttribute('class', 'comet');
        dot.style.opacity = '0';
        svg.appendChild(dot);
        return dot;
      });
    }
    function startComet() {
      if (!visible() || tip.style.opacity === '0' || !svg.getClientRects().length) return;
      if (!dots.length) dots = points();
      const span = 2400;
      let start, previousPath = '', length = 0;
      function tick(now) {
        if (!visible() || tip.style.opacity === '0') { clearComet(); return; }
        start ??= now;
        const p = Math.min(1, (now - start) / span);
        const path = core.getAttribute('d');
        if (path !== previousPath) {
          previousPath = path;
          length = core.getTotalLength();
        }
        for (const [i, dot] of dots.entries()) {
          const offset = 1 - (1 - p)**2.2 - i * .016;
          const opacity = offset < 0 || !length || p >= 1 ? 0 : (1 - i / dots.length) * Math.sin(Math.PI * p);
          if (opacity) {
            const q = core.getPointAtLength(length * offset);
            dot.setAttribute('cx', q.x.toFixed(1));
            dot.setAttribute('cy', q.y.toFixed(1));
          }
          dot.style.opacity = String(opacity);
        }
        if (p < 1) frame = requestAnimationFrame(tick);
        else { frame = 0; cometTimer = setTimeout(startComet, 2800); }
      }
      frame = requestAnimationFrame(tick);
    }
    function syncGuide() {
      clearTimeout(stepTimer);
      clearComet();
      const running = visible();
      screen.classList.toggle('install-guided', running);
      if (!running) return;
      select(step);
      scheduleStep(2700);
      cometTimer = setTimeout(startComet, 250);
    }

    steps.forEach((el, i) => el.addEventListener('pointerdown', () => {
      if (!visible()) return;
      select(i);
      scheduleStep(5400);
    }, { passive: true }));
    if (ready()) syncGuide();
    else {
      const observer = new MutationObserver(() => {
        if (!ready()) return;
        observer.disconnect();
        syncGuide();
      });
      observer.observe(screen, { attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('visibilitychange', syncGuide);
    window.addEventListener('pagehide', () => {
      clearTimeout(stepTimer);
      clearComet();
      screen.classList.remove('install-guided');
    });
    window.addEventListener('pageshow', syncGuide);
    window.addEventListener('orientationchange', syncGuide);
    reduce.addEventListener?.('change', syncGuide);
  }

  schedule();
})();
