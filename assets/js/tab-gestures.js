(() => {
  window.IFMTabGestures = ({ tabs, getTab, preview, fit, commit }) => {
    const scroller = document.querySelector('#app-scroll');
    const stage = document.querySelector('#tab-frame');
    const current = document.querySelector('#tab-current');
    const footer = document.querySelector('#demo-notice');
    const marker = document.querySelector('.nav-marker');
    const tabItems = [...document.querySelectorAll('#nv .nav-item')];
    const overlay = document.querySelector('#tab-preview');
    const adjacent = document.querySelector('#tab-preview-page');
    const body = document.body;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const ignored = 'input,textarea,select,[contenteditable],[data-no-tab-swipe]';
    const busy = () => ['loading', 'install-view', 'sheet-open', 'is-refreshing'].some(name => body.classList.contains(name));
    let hand, spring, playback, trackFrame = 0, shown, suppressClickUntil = 0;

    function place() {
      const viewport = scroller.getBoundingClientRect();
      const top = stage.getBoundingClientRect().top - viewport.top;
      Object.assign(overlay.style, {
        top: viewport.top + 'px',
        left: viewport.left + 'px',
        width: scroller.clientWidth + 'px',
        height: viewport.height + 'px'
      });
      return top;
    }

    function stripIds(root) {
      for (const node of root.querySelectorAll('[id]')) node.removeAttribute('id');
    }

    function show(target) {
      if (target === shown) return;
      shown = target;
      overlay.hidden = !target;
      adjacent.innerHTML = '';
      if (!target) return;
      adjacent.style.paddingTop = Math.max(0, place() + scroller.scrollTop) + 'px';
      const content = document.createElement('div');
      content.innerHTML = preview(target);
      stripIds(content);
      const notice = footer.cloneNode(true);
      notice.removeAttribute('id');
      adjacent.append(content, notice);
      fit(adjacent);
    }

    function paint(offset, width, direction, target) {
      current.style.transform = `translate3d(${offset}px,0,0)`;
      show(target);
      if (target) adjacent.style.transform = `translate3d(${offset + direction * width}px,0,0)`;
      if (reduce.matches || !marker) return;
      const source = tabs.indexOf(getTab());
      const progress = target ? Math.min(1, Math.abs(offset) / width) : 0;
      body.classList.add('tab-dragging');
      marker.style.transform = `translateX(${(source + direction * progress) * 100}%)`;
      tabItems.forEach((item, i) => {
        const lift = i === source ? 1 - progress : i === source + direction ? progress : 0;
        item.style.transform = lift ? `translateY(${lift * -12}px)` : 'none';
      });
    }

    function reset() {
      cancelAnimationFrame(trackFrame);
      trackFrame = 0;
      if (spring) cancelAnimationFrame(spring.frame);
      if (playback) playback.forEach(animation => animation.cancel());
      playback = undefined;
      const pointer = hand?.id;
      hand = spring = undefined;
      if (pointer !== undefined && scroller.hasPointerCapture(pointer)) scroller.releasePointerCapture(pointer);
      current.style.removeProperty('transform');
      adjacent.style.removeProperty('transform');
      show(undefined);
      overlay.hidden = true;
      adjacent.replaceChildren();
      if (body.classList.contains('tab-dragging')) {
        marker.style.transform = `translateX(${tabs.indexOf(getTab()) * 100}%)`;
        tabItems.forEach(item => item.style.removeProperty('transform'));
      }
      body.classList.remove('tab-moving', 'tab-dragging');
    }

    function navigate(target) {
      reset();
      const direction = Math.sign(tabs.indexOf(target) - tabs.indexOf(getTab()));
      if (!direction || busy() || reduce.matches || !current.animate) { commit(target); return; }
      const top = place();
      const width = scroller.clientWidth;
      const outgoing = current.cloneNode(true);
      outgoing.removeAttribute('id');
      stripIds(outgoing);
      adjacent.style.paddingTop = '0px';
      adjacent.replaceChildren(outgoing);
      overlay.hidden = false;
      body.classList.add('tab-moving');
      commit(target);
      const duration = 230;
      const options = { duration, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'both' };
      const translate = (x, y = 0) => ({ transform: `translate3d(${x}px,${y}px,0)` });
      const animations = [
        current.animate([{ ...translate(direction * Math.min(64, width * .16)), opacity: .15 }, { ...translate(0), opacity: 1 }], options),
        outgoing.animate([{ ...translate(0, top), opacity: 1 }, { ...translate(-direction * Math.min(64, width * .16), top), opacity: 0 }], options)
      ];
      playback = animations;
      Promise.all(animations.map(animation => animation.finished)).then(() => {
        if (playback === animations) reset();
      }, () => {});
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
        if (change) commit(target);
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
        const limit = change ? width : Math.abs(state.offset) + 24;
        release.offset = Math.max(-limit, Math.min(limit, end + remaining));
        paint(release.offset, width, direction, target);
        if ((change && Math.sign(remaining) !== direction) ||
            (Math.abs(remaining) < .6 && Math.abs(release.velocity) < 14) || elapsed >= .29) finish();
        else release.frame = requestAnimationFrame(tick);
      }
      release.frame = requestAnimationFrame(tick);
    }

    scroller.addEventListener('pointerdown', event => {
      suppressClickUntil = 0;
      if (!event.isPrimary) { if (hand) reset(); return; }
      if (event.pointerType === 'mouse' || busy() || event.target.closest?.(ignored)) return;
      const bounds = scroller.getBoundingClientRect();
      if (event.clientX < bounds.left + 18 || event.clientX > bounds.right - 18) return;
      if (playback) reset();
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
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.22 || busy()) { hand = undefined; return; }
        hand.active = true;
        body.classList.add('tab-moving');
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
      const flick = velocity * -state.direction >= 490 && Math.abs(state.offset) >= 24;
      const change = Boolean(released && state.target && (Math.abs(state.offset) >= state.width * .20 || flick));
      paint(state.offset, state.width, state.direction, state.target);
      settle(state, velocity, change);
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) scroller.addEventListener(type, release);
    scroller.addEventListener('click', event => {
      if (event.detail === 0 || performance.now() >= suppressClickUntil) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    let width = scroller.clientWidth;
    const resize = () => {
      if (scroller.clientWidth !== width) reset();
      else if (!overlay.hidden) place();
      width = scroller.clientWidth;
    };
    window.addEventListener('resize', resize, { passive: true });
    if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(scroller);
    window.addEventListener('pagehide', reset);
    reduce.addEventListener?.('change', reset);
    return { reset, navigate };
  };
})();
