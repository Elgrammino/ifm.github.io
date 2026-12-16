/* IFM 2027 · обычный deferred script. Навигация, splash и хранилище программы не вызываются. */
(() => {
  'use strict';
  if (window.IFMGuide) return;
  const assetBase = new URL('./', document.currentScript.src).href;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const key = 'ifm2027:' + new URL('../../', assetBase).pathname + ':mur-onboarding:v1';
  const query = url => ['pushNews', 'pushEvent', 'preview'].some(name => url.searchParams.has(name));
  // IFM может убрать push-параметры через replaceState до выполнения defer.
  const deepLink = query(new URL(location.href)) ||
    query(new URL(performance.getEntriesByType?.('navigation')[0]?.name || location.href));
  const controls = 'button,a,input,select,textarea,summary,[contenteditable],[role="button"],[data-no-guide-swipe]';
  let active, seen, watchdog;
  try { seen = ['done', 'skip'].includes(localStorage.getItem(key)); } catch {}
  const ready = () => document.body.matches('.app-ready:not(.loading,.install-view,.sheet-open,.sheet-leaving,.is-refreshing,.tab-moving,.tab-dragging)')
    && !document.hidden && !document.querySelector('#splash, #install-welcome:not([hidden]), dialog[open]');
  const names = ['Неожиданный гость', 'Сейчас', 'Спикеры', 'Секреты лекций', 'Заметки',
    'Моё расписание', 'Магия времени', 'Новости', 'Дилерская зона', 'Финальный фокус'];

  function canShow() {
    return typeof window.HTMLDialogElement?.prototype.showModal === 'function' &&
      typeof window.IFMOnboardingScenes?.mount === 'function';
  }
  function stopAuto() {
    watchdog?.disconnect(); watchdog = null;
    document.removeEventListener('visibilitychange', auto);
  }
  function auto() {
    if (active || seen || !ready() || document.querySelector('#app-update:not([hidden]), #resume-offer:not([hidden])')) return;
    if (!document.querySelector('#nv [data-view="home"][aria-current="page"]') ||
        !document.querySelector('#v .forum-links') || document.querySelector('#v .forum-links[open]')) return;
    open();
  }
  function open() {
    if (active || !canShow()) return false;
    stopAuto();
    const modal = document.createElement('dialog');
    modal.id = 'ifm-guide';
    modal.setAttribute('aria-label', 'Знакомство с МФИ 2027. Мур Атаев');
    modal.setAttribute('aria-modal','true');
    modal.dataset.noTabSwipe = '';
    modal.innerHTML = `
      <div class="ig-head">
        <span class="ifm-mark" aria-hidden="true"><img width="48" height="48" alt=""></span>
        <span class="ig-step" aria-hidden="true"></span>
        <button type="button" class="ig-control ig-skip">Пропустить</button>
      </div>
      <div id="ifm-guide-stage" role="group" tabindex="-1" autofocus></div>
      <div class="ig-bar">
        <button type="button" class="ig-control ig-back" disabled>
          <svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3L5 9l6 6"/></svg>Назад
        </button>
        <button type="button" class="ig-control ig-next" disabled>Свайпни вниз
          <svg width="18" height="20" viewBox="0 0 18 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2v15M3 11l6 6 6-6"/></svg>
        </button>
      </div>
      <span class="ig-tip" role="status" aria-atomic="true"></span>`;
    const get = s => modal.querySelector(s);
    const stage = get('#ifm-guide-stage'), back = get('.ig-back'), next = get('.ig-next');
    const tip = get('.ig-tip'), counter = get('.ig-step');
    get('img').src = new URL('../install/ifm-logo.svg', assetBase);
    const origin = document.activeElement;
    const viewport = window.visualViewport;
    let scene, controller, index = -1, locked = true, pointer = null, disposed = false;
    active = { close };
    function fit() {
      if (!viewport || viewport.scale !== 1) return;
      modal.style.height = viewport.height + 'px';
      modal.style.top = viewport.offsetTop + 'px';
    }
    function close(result) {
      if (disposed) return;
      disposed = true;
      pointer = null;
      controller?.abort();
      try { scene?.destroy(); } catch (error) { console.error('IFM guide cleanup', error); }
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
      reduced.removeEventListener?.('change', motionChanged);
      window.removeEventListener('pagehide', leave);
      if (modal.open) modal.close();
      modal.remove();
      document.body.classList.remove('ifm-guide-running');
      active = null;
      if (result === 'done' || result === 'skip') {
        seen = true;

      }
      if (result === 'done') document.getElementById('v')?.focus({preventScroll:true});
      else if (origin?.isConnected && origin !== document.body) origin.focus({preventScroll:true});
    }
    function leave() { close(); }
    function failed(error) {
      close();
      console.error('IFM onboarding stopped', error);
      window.toast?.('Обучение недоступно. Его можно повторить в «О форуме».');
    }
    async function play(i) {
      if (disposed || i < 0 || i >= names.length) return;
      locked = true;
      index = i;
      pointer = null;
      back.disabled = next.disabled = true;
      controller?.abort();
      controller = new AbortController();
      const {signal} = controller;
      // Для появления настоящего «Сейчас» в финале, даже при повторе из низа страницы.
      if (i === names.length - 1) document.getElementById('app-scroll').scrollTop = 0;
      modal.dataset.scene = String(i + 1);
      modal.dataset.state = 'playing';
      counter.textContent = (i + 1) + ' / ' + names.length;
      const title = 'Сцена ' + (i + 1) + ' из ' + names.length + '. ' + names[i];
      tip.textContent = title;
      stage.setAttribute('aria-label', title);
      stage.focus({preventScroll:true});
      try {
        await scene.play(i, {signal, reducedMotion:reduced.matches});
        // Аборт не гарантирует прекращения чужого promise. Старый кадр не разблокирует новый.
        if (disposed || signal.aborted) return;
        if (i === names.length - 1) { close('done'); return; }
        locked = false;
        back.disabled = i === 0;
        next.disabled = false;
        modal.dataset.state = 'idle';
        tip.textContent = 'Свайпни вниз или нажми кнопку, чтобы продолжить.';
      } catch (error) { if (!disposed && !signal.aborted) failed(error); }
    }
    function step(delta) { if (!locked && !disposed) play(index + delta); }
    function motionChanged() { if (index >= 0) play(index); }
    function skip() { close('skip'); }
    get('.ig-skip').onclick = skip;
    back.onclick = () => step(-1);
    next.onclick = () => step(1);
    modal.oncancel = e => { e.preventDefault(); skip(); };
    modal.onclose = leave;
    modal.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.target.closest('input,textarea,select,[contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return;
      const delta = ({ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1})[e.key];
      if (!delta) return;
      e.preventDefault();
      if (!e.repeat) step(delta);
    });
    // Только жест, НАЧАТЫЙ в idle. Не сохраняем очередь; движение в поле или скроллере — не свайп.
    stage.addEventListener('pointerdown', e => {
      pointer = null;
      if (locked || !e.isPrimary || e.button !== 0) return;
      // У портретов собственный горизонтальный жест. Вертикальный всё равно
      // меняет сцену, но не отбираем захват указателя у карусели.
      const carousel = e.target.closest('.mur-deck');
      if (!carousel && e.target.closest(controls)) return;
      for (let n = e.target; n && n !== stage; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight + 1 && /^(auto|scroll)$/.test(getComputedStyle(n).overflowY)) return;
      }
      pointer = {id:e.pointerId, x:e.clientX, y:e.clientY};
      if (!carousel) { try { stage.setPointerCapture(e.pointerId); } catch {} }
    });
    stage.addEventListener('pointerup', e => {
      const start = pointer;
      pointer = null;
      if (!start || locked || e.pointerId !== start.id) return;
      const dy = e.clientY - start.y;
      if (Math.abs(dy) >= 48 && Math.abs(dy) > Math.abs(e.clientX - start.x) * 1.4) step(Math.sign(dy));
    });
    for (const type of ['pointercancel','lostpointercapture']) {
      stage.addEventListener(type, () => { pointer = null; });
    }
    for (const type of ['click','pointerdown','pointermove','pointerup','input','change','submit']) {
      modal.addEventListener(type, e => {
        if (type === 'submit') e.preventDefault();
        e.stopPropagation();
      });
    }
    try {
      document.body.append(modal);
      document.body.classList.add('ifm-guide-running');
      modal.showModal();
      fit();
      viewport?.addEventListener('resize', fit);
      viewport?.addEventListener('scroll', fit);
      reduced.addEventListener?.('change', motionChanged);
      window.addEventListener('pagehide', leave);
      scene = window.IFMOnboardingScenes.mount(stage, {reducedMotion:reduced.matches, assetBase});
      play(0);
      return true;
    } catch (error) { failed(error); return false; }
  }

  window.IFMGuide = Object.freeze({ replay:open, get running(){ return !!active; } });
})();
