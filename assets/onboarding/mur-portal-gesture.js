(() => {
  'use strict';
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const controls = 'button,a,input,select,textarea,[role="button"],[contenteditable],[data-no-portal-swipe]';
  const MAX_DRAG = .65;
  const EASE = t => t * t * (3 - 2 * t);

  function create(stage, options = {}) {
    const {onFrame, threshold = .55, dragDistance = 220, reduceMotion} = options;
    if (!stage || typeof onFrame !== 'function') throw new TypeError('Expected a portal stage and an onFrame callback');
    const gate = clamp(Number.isFinite(threshold) ? threshold : .55, .25, MAX_DRAG);
    const nominal = Math.max(70, Number.isFinite(dragDistance) ? dragDistance : 220);
    const oldTouchAction = stage.style.touchAction;
    stage.style.touchAction = 'none';
    let phase = 'idle', progress = 0, settle = 0, pointer = null, raf = 0, tweenId = 0, dead = false;
    const getState = () => ({progress, phase, settle});
    const paint = () => onFrame(getState());

    function forget() {
      const current = pointer;
      pointer = null;
      if (!current) return;
      try {
        if (stage.hasPointerCapture(current.id)) stage.releasePointerCapture(current.id);
      } catch {}
    }
    function cancelTween() {
      ++tweenId;
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function animateTo(end) {
      cancelTween();
      const token = tweenId, start = progress;
      const reduced = typeof reduceMotion === 'function' ? reduceMotion() : reduceMotion ??
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const duration = end
        ? clamp(480 + (1 - start) * 650, 540, 1020)
        : Math.min(290, 130 + start * 260);
      const finalPhase = end ? 'ready' : 'idle';
      settle = 0;
      if (reduced || start === end) {
        progress = end; phase = finalPhase; settle = 1; paint();
        return;
      }
      phase = end ? 'finishing' : 'returning';
      // First settling frame is IDENTICAL in progress to the rendered drag frame.
      paint();
      if (dead || token !== tweenId) return;
      const started = performance.now();
      function tick(now) {
        if (dead || token !== tweenId) return;
        settle = clamp((now - started) / duration, 0, 1);
        if (settle === 1) {
          progress = end; phase = finalPhase; raf = 0; paint();
          return;
        }
        progress = start + (end - start) * EASE(settle);
        paint();
        if (!dead && token === tweenId) raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }
    function reset() {
      if (dead) return;
      forget();
      cancelTween();
      progress = 0; phase = 'idle'; settle = 0; paint();
    }
    function advance() {
      if (dead || pointer) return false;
      if (phase === 'idle') animateTo(1);
      else if (phase === 'ready') {
        phase = 'acknowledged'; settle = 1; paint();
      } else return false;
      return true;
    }
    function interrupt() {
      const from = pointer?.from;
      forget();
      if (from === 'idle') animateTo(0);
    }
    function down(e) {
      if (dead || pointer || (phase !== 'idle' && phase !== 'ready') || !e.isPrimary || e.button !== 0 ||
          e.target.closest?.(controls)) return;
      const height = stage.getBoundingClientRect().height;
      pointer = {id:e.pointerId, kind:e.pointerType, from:phase, x:e.clientX, y:e.clientY,
        distance:Math.min(nominal, Math.max(70, height * .47)), raw:0, eligible:false};
      try { stage.setPointerCapture(e.pointerId); } catch {}
      if (phase === 'idle') {
        phase = 'dragging'; settle = 0; paint();
      }
    }
    function move(e) {
      const p = pointer;
      if (!p || e.pointerId !== p.id) return;
      if (p.kind === 'mouse' && !(e.buttons & 1)) { interrupt(); return; }
      const dx = Math.abs(e.clientX - p.x), dy = e.clientY - p.y;
      p.raw = dy / p.distance;
      p.eligible = dy > 0 && dy >= dx * 1.15;
      if (p.from !== 'idle') return;
      const next = clamp(p.raw, 0, MAX_DRAG);
      if (next !== progress) { progress = next; paint(); }
    }
    function up(e) {
      const p = pointer;
      if (!p || e.pointerId !== p.id) return;
      const dy = e.clientY - p.y, dx = Math.abs(e.clientX - p.x);
      const commit = p.eligible && p.raw >= gate && dy / p.distance >= gate && dy >= dx * 1.15;
      forget();
      if (p.from === 'ready') { if (commit) advance(); }
      else animateTo(commit ? 1 : 0);
    }
    function cancel(e) {
      if (pointer?.id === e.pointerId) interrupt();
    }
    function secondTouch(e) {
      if (pointer?.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== pointer.id) interrupt();
    }
    function visibility() { if (document.hidden) interrupt(); }
    const bindings = [
      [stage,'pointerdown',down],
      // Captured pointer events bubble to window; if capture is unavailable the
      // same path still handles release outside the artwork, but cannot start there.
      [window,'pointermove',move], [window,'pointerup',up], [window,'pointercancel',cancel],
      [stage,'lostpointercapture',cancel], [window,'pointerdown',secondTouch,true],
      [window,'blur',interrupt], [window,'resize',interrupt],
      [document,'visibilitychange',visibility]
    ];
    for (const [target,event,fn,capture] of bindings) target.addEventListener(event,fn,capture);
    paint();
    return {getState,advance,reset,destroy() {
      if (dead) return;
      dead = true;
      forget(); cancelTween();
      for (const [target,event,fn,capture] of bindings) target.removeEventListener(event,fn,capture);
      if (stage.style.touchAction === 'none') stage.style.touchAction = oldTouchAction;
    }};
  }
  window.MurPortalGesture = Object.freeze({create});
})();
