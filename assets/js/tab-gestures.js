(() => {
  window.IFMTabGestures = ({ tabs, getTab, preview, fit, commit }) => {
    const scroller = document.querySelector('#app-scroll');
    const stage = document.querySelector('#tab-frame');
    const current = document.querySelector('#tab-current');
    const footer = document.querySelector('#demo-notice');
    const marker = document.querySelector('.nav-marker');
    const navTabs = [...document.querySelectorAll('#nv [data-view]')];
    const overlay = document.querySelector('#tab-preview');
    const adjacent = document.querySelector('#tab-preview-page');
    const light = document.querySelector('#tab-warp-light');
    const body = document.body;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const ignored = 'input,textarea,select,[contenteditable],[data-no-tab-swipe]';
    const edgeControls = ignored + ',button,a,summary,[role="button"]';
    const busy = () => body.matches('.loading,.install-view,.sheet-open,.is-refreshing');
    const settleCurve = 'cubic-bezier(.22,.8,.3,1)';
    const prepared = new Map();
    const neighbor = (index, direction) => (index + direction + tabs.length) % tabs.length;
    const translate = (x, y = 0) => `translate3d(${x}px,${y}px,0)`;
    let hand, glide, playback, shown, frame = 0, warmPending = false, suppressClickUntil = 0;

    function buildPage(target, markup) {
      const content = document.createElement('div');
      // Preview and live view must share layout before the DOM handoff.
      content.className = 'app-view';
      content.innerHTML = markup;
      fit(content);
      return { target, markup, content };
    }

    function warm() {
      if (warmPending) return;
      warmPending = true;
      const prepare = () => {
        warmPending = false;
        if (hand || glide || playback || busy() || document.hidden) return;
        const index = tabs.indexOf(getTab());
        const wanted = new Set();
        for (const direction of [-1, 1]) {
          const target = tabs[neighbor(index, direction)];
          wanted.add(target);
          const markup = preview(target);
          if (prepared.get(target)?.markup !== markup) prepared.set(target, buildPage(target, markup));
        }
        for (const target of prepared.keys()) if (!wanted.has(target)) prepared.delete(target);
      };
      if (window.requestIdleCallback) window.requestIdleCallback(prepare);
      else setTimeout(prepare, 90);
    }

    function show(target, top, width) {
      if (target === shown?.target) return;
      if (shown) prepared.set(shown.target, shown);
      shown = undefined;
      overlay.hidden = !target;
      if (!target) { adjacent.replaceChildren(); return; }
      const markup = preview(target);
      const ready = prepared.get(target);
      shown = ready?.markup === markup ? ready : buildPage(target, markup);
      prepared.delete(target);
      const notice = footer.cloneNode(true);
      notice.removeAttribute('id');
      adjacent.style.paddingTop = top + 'px';
      overlay.style.width = width + 'px';
      adjacent.replaceChildren(shown.content, notice);
    }

    function wraps(index, direction) {
      return index + direction !== neighbor(index, direction);
    }

    function syncMarker(index = tabs.indexOf(getTab())) {
      if (!marker || body.classList.contains('tab-dragging')) return;
      marker.style.transform = markerShift(index, 0, 0);
    }

    function markerShift(index, direction, progress, arriving = progress >= .5) {
      // The marker itself is exactly one of the five equal navigation columns.
      const to = neighbor(index, direction);
      let position = index + (to - index) * progress;
      if (wraps(index, direction)) {
        // Move the crest fully outside the bar before re-entering at the other end.
        const overhang = direction * 2.6;
        position = arriving ? to - overhang * (1 - progress) : index + overhang * progress;
      }
      return `translate3d(${position * 100}%,0,0)`;
    }

    function paint(state, offset) {
      if (reduce.matches) return;
      const { width, direction, target, top, index } = state;
      show(target, top, width);
      current.style.transform = translate(offset);
      if (target) adjacent.style.transform = translate(offset + direction * width);
      if (!marker) return;
      const progress = target ? Math.min(1, Math.abs(offset) / width) : 0;
      marker.style.transform = markerShift(index, direction, progress);
    }

    function cancelAnimations(animations) {
      animations?.forEach(animation => animation.cancel());
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      const markerWasDragging = marker && body.classList.contains('tab-dragging');
      if (markerWasDragging) {
        // Store the final position under the filled animation before cancelling it.
        marker.style.transform = markerShift(tabs.indexOf(getTab()), 0, 0);
      }
      cancelAnimations(glide?.animations);
      cancelAnimations(playback);
      playback = glide = undefined;
      const pointer = hand?.id;
      if (hand?.active) suppressClickUntil = performance.now() + 400;
      hand = undefined;
      if (pointer !== undefined && scroller.hasPointerCapture(pointer)) scroller.releasePointerCapture(pointer);
      current.style.removeProperty('transform');
      adjacent.style.removeProperty('transform');
      show(undefined);
      overlay.hidden = true;
      adjacent.replaceChildren();
      // WebKit can otherwise start a CSS transition from the old drag style
      // when the filled animation is cancelled and transitions are enabled in the same frame.
      if (markerWasDragging) void getComputedStyle(marker).transform;
      if (light) light.hidden = true;
      body.classList.remove('tab-moving', 'tab-dragging', 'tab-warping');
      warm();
    }

    function navigate(target, animate = true) {
      const index = tabs.indexOf(target);
      const direction = Math.sign(index - tabs.indexOf(getTab()));
      if (!direction && playback) return;
      const activeStyle = playback || glide || hand?.active ? getComputedStyle(current) : null;
      const oldTransform = activeStyle?.transform;
      const oldOpacity = Number(activeStyle?.opacity ?? 1);
      reset();
      if (!direction || !animate || busy() || reduce.matches || !light || !current.animate) { commit(target); return; }
      const bounds = scroller.getBoundingClientRect();
      const top = stage.getBoundingClientRect().top - bounds.top;
      const button = navTabs[index].getBoundingClientRect();
      const lightAnchor = (button.left + button.width / 2 - bounds.left) / bounds.width;
      light.style.setProperty('--tab-light-x', `${lightAnchor * 100}%`);
      light.hidden = false;
      const outgoing = current.cloneNode(true);
      outgoing.removeAttribute('id');
      for (const node of outgoing.querySelectorAll('[id]')) node.removeAttribute('id');
      const ring = current.querySelector('.live-portal');
      if (ring) outgoing.querySelector('.live-portal')?.getContext('2d')?.drawImage(ring, 0, 0);
      adjacent.style.paddingTop = '0px';
      overlay.style.width = scroller.clientWidth + 'px';
      adjacent.replaceChildren(outgoing);
      overlay.hidden = false;
      body.classList.add('tab-moving', 'tab-warping');
      const ready = prepared.get(target);
      prepared.delete(target);
      commit(target, ready);
      const rise = Math.min(44, bounds.height * .067);
      const depth = (y, tilt, skew, xScale, yScale) =>
        `perspective(1000px) ${translate(0, y)} rotateX(${tilt}deg) skewY(${skew}deg) scale(${xScale},${yScale})`;
      const oldPose = oldTransform && oldTransform !== 'none' ? `${translate(0, top)} ${oldTransform}` : translate(0, top);
      const options = { easing: settleCurve, fill: 'both' };
      const animations = [
        // Warp Dialog's depth, stretch and soft landing applied to the live tab.
        current.animate([
          { transform: depth(rise, -4, direction * -1.15, .84, 1.14), opacity: .18, easing: 'cubic-bezier(.59,0,.35,1)' },
          { transform: depth(5, -1, 0, .965, 1.025), opacity: 1, offset: .49, easing: settleCurve },
          { transform: depth(-1.5, 0, 0, 1, 1), opacity: 1, offset: .78, easing: settleCurve },
          { transform: depth(0, 0, 0, 1, 1), opacity: 1 }
        ], { duration: 300, fill: 'both' }),
        outgoing.animate([
          { transform: oldPose, opacity: oldOpacity },
          { transform: `${translate(0, top - 8)} scale(.985)`, opacity: 0 }
        ], { ...options, duration: 120 }),
        light.animate([
          { transform: 'translateY(12%) scale(.66)', opacity: 0, easing: settleCurve },
          { transform: 'translateY(0) scale(1)', opacity: 1, offset: .34 },
          { transform: 'translateY(-5%) scale(1.13)', opacity: 0 }
        ], { duration: 300, fill: 'both' })
      ];
      playback = animations;
      Promise.all(animations.map(animation => animation.finished)).then(() => {
        if (playback === animations) reset();
      }, () => {});
    }

    // Жест начинается после небольшого порога. Чтобы контент не «прыгал» на эту величину,
    // сглаживаем разницу: к моменту +30px движения палец и страница снова совпадают.
    const swipeSlop = 10;
    function rawOffset(state, dx) {
      if (state.interrupted) return state.start + dx;
      const distance = Math.abs(dx);
      const lag = swipeSlop * Math.max(0, 1 - (distance - swipeSlop) / 30);
      return state.start + Math.sign(dx) * Math.max(0, distance - lag);
    }

    function track(state, raw) {
      state.direction = raw <= 0 ? 1 : -1;
      state.target = tabs[neighbor(state.index, state.direction)];
      const distance = Math.min(state.width, Math.abs(raw));
      state.offset = Math.sign(raw) * distance;
      if (reduce.matches || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (hand === state) paint(state, state.offset);
      });
    }

    function settle(state, velocity, change) {
      const { width, direction, target, offset, index } = state;
      const end = change ? -direction * width : 0;
      const finish = () => {
        const incoming = change ? shown : undefined;
        if (change) {
          shown = undefined;
          commit(target, incoming);
        }
        reset();
      };
      const distance = Math.abs(end - offset);
      if (reduce.matches || distance < .5 || !current.animate) { finish(); return; }
      const speed = Math.max(0, velocity * Math.sign(end - offset));
      const duration = Math.max(125, Math.min(265, 145 + distance / width * 145 - speed * .032));
      const releaseSpeed = Math.min(.78, Math.max(.12, speed * duration * .00018 / distance));
      const options = { duration, fill: 'both', easing: `cubic-bezier(.18,${releaseSpeed},.32,1)` };
      const move = (element, from, to) => element.animate([{ transform: from }, { transform: to }], options);
      const animations = [move(current, translate(offset), translate(end))];
      if (target) animations.push(move(adjacent, translate(offset + direction * width), translate(end + direction * width)));
      if (marker) {
        const startProgress = Math.abs(offset) / width;
        const endProgress = change ? 1 : 0;
        const markerFrames = [{ transform: markerShift(index, direction, startProgress) }];
        const alreadyArriving = startProgress >= .5;
        if (wraps(index, direction) && alreadyArriving !== change) {
          const halfway = (.5 - startProgress) / (endProgress - startProgress);
          markerFrames.push(
            { transform: markerShift(index, direction, .5, alreadyArriving), offset: halfway },
            { transform: markerShift(index, direction, .5, change), offset: halfway }
          );
        }
        markerFrames.push({ transform: markerShift(index, direction, endProgress) });
        animations.push(marker.animate(markerFrames, options));
      }
      const motion = { animations, velocity, change, target, direction };
      glide = motion;
      Promise.all(animations.map(animation => animation.finished)).then(() => {
        if (glide === motion) finish();
      }, () => {});
    }

    // WebKit can reserve an edge touch for history before the first horizontal move.
    scroller.addEventListener('touchstart', event => {
      if (!event.cancelable || event.touches.length !== 1 || busy() || event.target.closest?.(edgeControls)) return;
      const { clientX } = event.touches[0];
      if (clientX < 20 || clientX > document.documentElement.clientWidth - 20) {
        event.preventDefault();
      }
    }, { passive: false });

    // Когда горизонтальный жест уже распознан, не даём браузеру начать вертикальную прокрутку.
    scroller.addEventListener('touchmove', event => {
      if (hand?.active && event.cancelable) event.preventDefault();
    }, { passive: false });

    scroller.addEventListener('pointerdown', event => {
      if (!event.isPrimary) {
        if (hand?.active) reset();
        return;
      }
      suppressClickUntil = 0;
      if (event.pointerType === 'mouse' || busy() || event.target.closest?.(ignored)) return;
      const bounds = scroller.getBoundingClientRect();
      if (playback) reset();
      const interrupted = glide;
      const offset = interrupted ? new DOMMatrix(getComputedStyle(current).transform).m41 : 0;
      hand = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        index: tabs.indexOf(getTab()), width: scroller.clientWidth,
        top: Math.max(0, stage.getBoundingClientRect().top - bounds.top + scroller.scrollTop),
        offset, active: Boolean(interrupted),
        samples: [{ x: event.clientX, time: event.timeStamp }], interrupted
      };
      hand.start = offset;
      if (interrupted) {
        glide = undefined;
        cancelAnimations(interrupted.animations);
        hand.target = interrupted.target;
        hand.direction = interrupted.direction;
        paint(hand, offset);
        scroller.setPointerCapture(event.pointerId);
      }
    });

    scroller.addEventListener('pointermove', event => {
      if (event.pointerId !== hand?.id) return;
      const dx = event.clientX - hand.x;
      const dy = event.clientY - hand.y;
      if (!hand.active) {
        const x = Math.abs(dx), y = Math.abs(dy);
        if (busy()) { hand = undefined; return; }
        if (Math.max(x, y) < swipeSlop) return;
        // Явно вертикальный жест отдаём браузеру. Лёгкий дрейф пальца вверх или вниз
        // в первые пиксели жест не отменяет: ждём, пока горизонталь станет заметнее.
        if (y > 14 && y > x * 1.8) { hand = undefined; return; }
        if (x < swipeSlop || x < y * 1.2) return;
        hand.active = true;
        if (!reduce.matches) body.classList.add('tab-moving', 'tab-dragging');
        scroller.setPointerCapture(event.pointerId);
      }
      const coalesced = event.getCoalescedEvents?.();
      const samples = coalesced?.length ? coalesced : [event];
      for (const sample of samples) hand.samples.push({ x: sample.clientX, time: sample.timeStamp });
      while (hand.samples.length > 2 && event.timeStamp - hand.samples[0].time > 125) hand.samples.shift();
      track(hand, rawOffset(hand, dx));
    }, { capture: true, passive: true });

    function release(event) {
      if (event.pointerId !== hand?.id) return;
      // The hit target can lose implicit capture when the scroller takes over.
      if (event.type === 'lostpointercapture' && event.target !== scroller) return;
      const state = hand;
      hand = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      if (!state.active) return;
      const cancelled = event.type === 'pointercancel';
      // Браузер мог перехватить касание (например, на диагонали). Страница уже в пути,
      // поэтому завершаем жест по пройденному расстоянию и скорости, а не откатываем.
      const released = event.type === 'pointerup' || cancelled;
      suppressClickUntil = performance.now() + 400;
      if (released && state.interrupted && state.samples.length === 1) {
        settle(state, state.interrupted.velocity, state.interrupted.change);
        return;
      }
      let last = state.samples.at(-1);
      const pause = event.timeStamp - last.time;
      if (event.type === 'pointerup' && event.clientX !== last.x) {
        track(state, rawOffset(state, event.clientX - state.x));
        cancelAnimationFrame(frame);
        frame = 0;
        last = { x: event.clientX, time: event.timeStamp };
      }
      const first = state.samples.find(sample => last.time - sample.time <= 90);
      const moving = released && pause < 100 && first && last.time > first.time;
      const speed = moving ? (last.x - first.x) * 1000 / (last.time - first.time) : 0;
      const velocity = Math.max(-1800, Math.min(1800, speed));
      const distance = Math.abs(state.offset);
      const toward = velocity * -state.direction;
      // Project ~0.2s of travel with exponential deceleration (rate 0.995).
      const landing = distance + toward * .199;
      const need = cancelled ? .32 : .18;
      const change = Boolean(released && state.target && distance >= 16 && landing >= state.width * need);
      paint(state, state.offset);
      settle(state, velocity, change);
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) scroller.addEventListener(type, release);
    scroller.addEventListener('click', event => {
      if (event.detail === 0 || performance.now() >= suppressClickUntil) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    let width = scroller.clientWidth;
    window.addEventListener('resize', () => {
      if (scroller.clientWidth === width) return;
      width = scroller.clientWidth;
      reset();
      syncMarker();
    }, { passive: true });
    window.addEventListener('pagehide', reset);
    reduce.addEventListener?.('change', reset);
    return { reset, navigate, warm, syncMarker };
  };
})();
