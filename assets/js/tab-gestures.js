(() => {
  // Both the main tabs and the speaker deck use the same drag and release model.
  const swipeSlop = 10;
  function intent(dx, dy) {
    const x = Math.abs(dx), y = Math.abs(dy);
    if (y > 14 && y > x * 1.8) return 'scroll';
    return x >= swipeSlop && x >= y * 1.2 ? 'swipe' : 'wait';
  }
  function rawOffset(state, dx) {
    if (state.interrupted) return state.start + dx;
    const distance = Math.abs(dx);
    const lag = swipeSlop * Math.max(0, 1 - (distance - swipeSlop) / 30);
    return state.start + Math.sign(dx) * Math.max(0, distance - lag);
  }
  function sample(hand, event) {
    const coalesced = event.getCoalescedEvents?.();
    for (const point of coalesced?.length ? coalesced : [event]) {
      hand.samples.push({x:point.clientX,time:point.timeStamp});
    }
    while (hand.samples.length > 2 && event.timeStamp-hand.samples[0].time > 125) hand.samples.shift();
  }
  function releasePlan(state,event) {
    const cancelled = event.type === 'pointercancel';
    const released = event.type === 'pointerup' || cancelled;
    if (released && state.interrupted && state.samples.length === 1) return state.interrupted;
    let last = state.samples.at(-1);
    const pause = event.timeStamp - last.time;
    if (event.type === 'pointerup' && event.clientX !== last.x) last = {x:event.clientX,time:event.timeStamp};
    const first = state.samples.find(point => last.time-point.time <= 90);
    const moving = released && pause < 100 && first && last.time > first.time;
    const speed = moving ? (last.x-first.x)*1000/(last.time-first.time) : 0;
    const velocity = Math.max(-1800,Math.min(1800,speed));
    const distance = Math.abs(state.offset);
    const landing = distance - velocity * state.direction * .199;
    const change = released && distance >= 16 && landing >= state.width * (cancelled ? .32 : .18);
    return {velocity,change};
  }
  function settleOptions(width,delta,velocity) {
    const distance = Math.abs(delta);
    const speed = Math.max(0,velocity*Math.sign(delta));
    const duration = Math.max(125,Math.min(265,145+distance/width*145-speed*.032));
    const slope = Math.min(.78,Math.max(.12,speed*duration*.00018/distance));
    return {duration,fill:'both',easing:'cubic-bezier(.18,'+slope+',.32,1)'};
  }
  // A signed slot offset drives both the portrait carousel and the day lists.
  function deckPose(d, spacing = 93, perspective = 850) {
    const a = Math.min(1,Math.abs(d));
    return {
      transform:'translateX(calc('+d*spacing+'% + '+d*7+'px)) perspective('+perspective+'px) rotateY('+(-23*d)+'deg) scale('+(1-.07*a)+')',
      opacity:1-.27*a
    };
  }
  window.IFMSwipe = {intent,rawOffset,sample,releasePlan,settleOptions,deckPose};

  window.IFMTabGestures = ({ tabs, getTab, preview, fit, commit }) => {
    const scroller = document.querySelector('#app-scroll');
    const stage = document.querySelector('#tab-frame');
    const current = document.querySelector('#tab-current');
    const marker = document.querySelector('.nav-marker');
    const navTabs = [...document.querySelectorAll('#nv [data-view]')];
    const items = navTabs.map(button => button.querySelector('.nav-item'));
    const mist = document.querySelector('body > .ifm-atmosphere');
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
      adjacent.style.paddingTop = top + 'px';
      overlay.style.width = width + 'px';
      adjacent.replaceChildren(shown.content);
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

    // The page edges stay under the finger. Give depth to the two faces, never the sticky dates.
    const lift = fraction => translate(0, -12 * fraction);
    const depthAt = p => Math.sin(Math.PI * p);
    const haze = (direction, p) => translate(-direction * 6 * depthAt(p)) + ' scale(' + (1 + .04 * depthAt(p)) + ')';
    function pagePose(state, p, next) {
      const x = state.direction * state.width * ((next ? 1 : 0) - p);
      const pinned = ['prog','notes'].includes(next ? state.target : tabs[state.index]);
      return translate(x) + (pinned ? '' : ' scale(' + (1 - .015 * depthAt(p)) + ')');
    }

    function paint(state, offset) {
      if (reduce.matches) return;
      const { width, direction, target, top, index } = state;
      show(target, top, width);
      const p = Math.min(1, Math.abs(offset) / width);
      current.style.transformOrigin = (direction > 0 ? '100% ' : '0% ') + state.pivot + 'px';
      adjacent.style.transformOrigin = (direction > 0 ? '0% ' : '100% ') + state.middle + 'px';
      current.style.transform = pagePose(state, p, false);
      adjacent.style.transform = pagePose(state, p, true);
      if (mist) mist.style.transform = haze(direction, p);
      if (marker) marker.style.transform = markerShift(index, direction, p);
      const to = neighbor(index, direction);
      items.forEach((item, i) => {
        if (item) item.style.transform = i === index ? lift(1 - p) : i === to ? lift(p) : '';
      });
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
      current.style.removeProperty('transform-origin');
      adjacent.style.removeProperty('transform-origin');
      if (mist) mist.style.removeProperty('transform');
      for (const item of items) item?.style.removeProperty('transform');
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

    // A touch may be a tap or vertical scroll. Keep its samples when the
    // reveal finishes. On a real swipe let the reveal finish inside the page
    // while the outer layer follows the finger on the horizontal axis.
    function finishTap(swiping=false) {
      if(!playback)return;
      const [entry, exit, flare]=playback;
      playback=undefined;
      exit.cancel();
      flare.cancel();
      if(swiping && entry.playState!=='finished'){
        const layer=entry.effect.target===current?current.querySelector('#v'):entry.effect.target;
        const carry=layer.animate(entry.effect.getKeyframes().map(({transform,opacity})=>({
          transform,opacity,transformOrigin:'50% 0'
        })),{duration:entry.effect.getTiming().duration,easing:settleCurve});
        carry.currentTime=entry.currentTime||0;
      }
      entry.cancel();
      adjacent.replaceChildren();
      overlay.hidden=light.hidden=true;
      body.classList.remove('tab-moving','tab-warping');
      if(!swiping)warm();
    }

    function navigate(target, animate = true) {
      const index = tabs.indexOf(target);
      const direction = Math.sign(index - tabs.indexOf(getTab()));
      if (!direction && playback) return;
      const runningTarget = playback?.[0].effect.target;
      const activeStyle = runningTarget || glide || hand?.active ? getComputedStyle(runningTarget || current) : null;
      const oldOrigin = activeStyle?.transformOrigin;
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
      if (runningTarget && runningTarget !== current) {
        const content = outgoing.querySelector('.schedule-content');
        if (content) {
          content.style.transform = oldTransform;
          content.style.opacity = oldOpacity;
        }
      } else if (oldOrigin) outgoing.style.transformOrigin = oldOrigin;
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
      const separateContent = runningTarget && runningTarget !== current;
      const oldPose = translate(0, top) + (!separateContent && oldTransform && oldTransform !== 'none' ? ' ' + oldTransform : '');
      const options = { easing: settleCurve, fill: 'both' };
      const animations = [
        (target === 'prog' ? current.querySelector('.schedule-content') : current).animate([
          { transform: 'translate3d(0,12px,0) scale(.978)', opacity: .42 },
          { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }
        ], { ...options, duration: 240 }),
        outgoing.animate([
          { transform: oldPose, opacity: separateContent ? 1 : oldOpacity },
          { transform: translate(0, top - 4), opacity: 0 }
        ], { ...options, duration: 120 }),
        light.animate([
          { opacity: 0, easing: settleCurve },
          { opacity: 1, offset: .34 },
          { opacity: 0 }
        ], { duration: 240, fill: 'both' })
      ];
      playback = animations;
      Promise.all(animations.map(animation => animation.finished)).then(() => {
        if (playback === animations) finishTap();
      }, () => {});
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
      const options = settleOptions(width,end-offset,velocity);
      const startProgress = Math.abs(offset) / width;
      const endProgress = change ? 1 : 0;
      // Sample the same arc during the inertial part, including a catch or cancellation.
      const move = (element, pose) => element.animate(Array.from({length: 9}, (_, i) => ({
        transform: pose(startProgress + (endProgress - startProgress) * i / 8)
      })), options);
      const animations = [
        move(current, p => pagePose(state, p, false)),
        move(adjacent, p => pagePose(state, p, true))
      ];
      if (mist) animations.push(move(mist, p => haze(direction, p)));
      if (items[index]) animations.push(move(items[index], p => lift(1 - p)));
      const incomingItem = items[neighbor(index, direction)];
      if (incomingItem) animations.push(move(incomingItem, lift));
      if (marker) {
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

      const interrupted = glide;
      const offset = interrupted ? new DOMMatrix(getComputedStyle(current).transform).m41 : 0;
      hand = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        index: tabs.indexOf(getTab()), width: scroller.clientWidth,
        middle: bounds.height / 2, pivot: scroller.scrollTop + bounds.height / 2,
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
        const axis = intent(dx,dy);
        if (busy() || axis === 'scroll') {hand=undefined;return}
        if (axis !== 'swipe') return;
        finishTap(true);
        hand.active = true;
        if (!reduce.matches) body.classList.add('tab-moving', 'tab-dragging');
        scroller.setPointerCapture(event.pointerId);
      }
      sample(hand,event);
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
      suppressClickUntil = performance.now() + 400;
      if (event.type === 'pointerup' && event.clientX !== state.samples.at(-1).x && !(state.interrupted && state.samples.length===1)) {
        track(state, rawOffset(state, event.clientX - state.x));
        cancelAnimationFrame(frame);
        frame = 0;
      }
      const {velocity, change} = releasePlan(state,event);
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
