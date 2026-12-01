(() => {
  window.IFMTabGestures = ({ tabs, getTab, preview, fit, go }) => {
    const scroller = document.querySelector('#app-scroll');
    const stage = document.querySelector('#tab-frame');
    const current = document.querySelector('#tab-current');
    const view = document.querySelector('#v');
    const overlay = document.querySelector('#tab-preview');
    const adjacent = document.querySelector('#tab-preview-page');
    const body = document.body;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const ignored = 'input,textarea,select,[contenteditable],[data-no-tab-swipe]';
    const busy = () => ['loading', 'install-view', 'sheet-open', 'is-refreshing'].some(name => body.classList.contains(name));
    let hand, spring, trackFrame = 0, shown, suppressClickUntil = 0;

    function show(target) {
      if (target === shown) return;
      shown = target;
      overlay.hidden = !target;
      adjacent.innerHTML = target ? preview(target) : '';
      if (!target) return;
      const viewport = scroller.getBoundingClientRect();
      const top = Math.max(viewport.top, stage.getBoundingClientRect().top);
      Object.assign(overlay.style, {
        top: top + 'px',
        left: viewport.left + 'px',
        width: scroller.clientWidth + 'px',
        height: Math.max(0, viewport.bottom - top) + 'px'
      });
      fit(adjacent);
    }

    function paint(offset, width, direction, target) {
      current.style.transform = `translate3d(${offset}px,0,0)`;
      show(target);
      if (target) adjacent.style.transform = `translate3d(${offset + direction * width}px,0,0)`;
    }

    function reset() {
      cancelAnimationFrame(trackFrame);
      trackFrame = 0;
      if (spring) cancelAnimationFrame(spring.frame);
      const pointer = hand?.id;
      hand = spring = undefined;
      if (pointer !== undefined && scroller.hasPointerCapture(pointer)) scroller.releasePointerCapture(pointer);
      current.style.removeProperty('transform');
      adjacent.style.removeProperty('transform');
      show(undefined);
    }

    function track(state, raw) {
      const direction = raw <= 0 ? 1 : -1;
      const target = tabs[state.index + direction];
      const constrained = target ? Math.min(state.width, Math.abs(raw)) : Math.min(34, Math.abs(raw) * .18);
      state.offset = Math.sign(raw) * constrained;
      state.target = target;
      state.direction = direction;
      if (!trackFrame) trackFrame = requestAnimationFrame(() => {
        trackFrame = 0;
        if (hand !== state) return;
        paint(state.offset, state.width, state.direction, state.target);
      });
    }

    function settle(state, velocity, change) {
      const { width, direction, target } = state;
      const end = change ? -direction * width : 0;
      const finish = () => {
        reset();
        if (change) {
          view.dataset.fromTabSwipe = 'true';
          go(target);
        }
      };
      if (reduce.matches || Math.abs(state.offset - end) < .5) {
        finish();
        return;
      }
      const release = { ...state, change, velocity, frame: 0 };
      spring = release;
      const omega = 19;
      const initial = state.offset - end;
      const slope = velocity + omega * initial;
      let started;
      function tick(now) {
        started ??= now;
        const elapsed = (now - started) / 1000;
        const decay = Math.exp(-omega * elapsed);
        const remaining = (initial + slope * elapsed) * decay;
        release.velocity = (slope - omega * (initial + slope * elapsed)) * decay;
        const limit = change ? width : Math.abs(state.offset) + 32;
        release.offset = Math.max(-limit, Math.min(limit, end + remaining));
        paint(release.offset, width, direction, target);
        if ((change && Math.sign(remaining) !== direction) ||
            (Math.abs(remaining) < .6 && Math.abs(release.velocity) < 14)) finish();
        else release.frame = requestAnimationFrame(tick);
      }
      release.frame = requestAnimationFrame(tick);
    }

    scroller.addEventListener('pointerdown', event => {
      suppressClickUntil = 0;
      if (!event.isPrimary) { if (hand) reset(); return; }
      if (event.pointerType === 'mouse' || busy() || event.target.closest?.(ignored)) return;
      const bounds = scroller.getBoundingClientRect();
      if (event.clientX < bounds.left + 24 || event.clientX > bounds.right - 24) return;
      const interrupted = spring;
      hand = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        index: tabs.indexOf(getTab()), width: scroller.clientWidth,
        offset: interrupted?.offset || 0, active: Boolean(interrupted),
        samples: [{ x: event.clientX, time: event.timeStamp }], interrupted
      };
      hand.start = interrupted && !interrupted.target ? interrupted.offset / .18 : hand.offset;
      if (interrupted) {
        cancelAnimationFrame(interrupted.frame);
        spring = undefined;
        hand.target = interrupted.target;
        hand.direction = interrupted.direction;
        scroller.setPointerCapture(event.pointerId);
      }
    });

    scroller.addEventListener('pointermove', event => {
      if (event.pointerId !== hand?.id) return;
      const dx = event.clientX - hand.x;
      const dy = event.clientY - hand.y;
      if (!hand.active) {
        if (Math.hypot(dx, dy) < 9) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.45 || busy()) { hand = undefined; return; }
        hand.active = true;
        scroller.setPointerCapture(event.pointerId);
      }
      hand.samples = hand.samples.filter(sample => event.timeStamp - sample.time <= 100).slice(-5);
      hand.samples.push({ x: event.clientX, time: event.timeStamp });
      track(hand, hand.start + dx);
    });

    function release(event) {
      if (event.pointerId !== hand?.id) return;
      // A touch starts captured by its hit target before the scroller takes capture.
      if (event.type === 'lostpointercapture' && event.target !== scroller) return;
      const state = hand;
      hand = undefined;
      cancelAnimationFrame(trackFrame);
      trackFrame = 0;
      if (!state.active) return;
      const released = event.type === 'pointerup';
      if (released) suppressClickUntil = performance.now() + 400;
      if (released && state.interrupted && state.samples.length === 1) {
        settle(state, state.interrupted.velocity, state.interrupted.change);
        return;
      }
      const first = state.samples[0], last = state.samples.at(-1);
      const fresh = event.timeStamp - last.time < 90 && last.time > first.time;
      const speed = released && fresh ? (last.x - first.x) * 1000 / (last.time - first.time) : 0;
      const velocity = Math.max(-1800, Math.min(1800, speed));
      const flick = velocity * -state.direction >= 560 && Math.abs(state.offset) >= 25;
      const change = Boolean(released && state.target && (Math.abs(state.offset) >= state.width * .24 || flick));
      paint(state.offset, state.width, state.direction, state.target);
      settle(state, velocity, change);
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) scroller.addEventListener(type, release);
    scroller.addEventListener('click', event => {
      if (event.detail === 0 || performance.now() >= suppressClickUntil) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.addEventListener('resize', reset, { passive: true });
    window.addEventListener('pagehide', reset);
    reduce.addEventListener?.('change', reset);
    return { reset };
  };
})();
