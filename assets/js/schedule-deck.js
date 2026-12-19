// The date strip owns day swipes. The list still belongs to the main tabs.
(() => {
  const swipe = window.IFMSwipe;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  window.IFMScheduleDeck = ({view, scroller, count, current, markup, select,
    strip = '.schedule-view .schedule-days', contentSelector = '.schedule-content'}) => {
    let pair, hand, suppressClick = 0;

    function finish(index = current()) {
      if (!pair) return;
      const {content, marker, pages, animations} = pair;
      pair = null;
      animations?.forEach(a => a.cancel());
      const page = pages.find(p => p.index === index);
      const top = page?.el.scrollTop || 0;
      marker.style.removeProperty('transform');
      content.classList.remove('schedule-turning');
      content.style.removeProperty('height');
      // Keep the arriving page and its text on the same compositing layer.
      for (const other of pages) if (other !== page) other.el.remove();
      if (page) {
        page.el.classList.remove('schedule-turn-page');
        page.el.removeAttribute('style');
        page.el.removeAttribute('data-scrolled');
        page.el.inert = false;
      } else {
        const live = document.createElement('div');
        live.className = 'day-page';
        live.innerHTML = markup(index);
        content.append(live);
      }
      if (content.isConnected) scroller.scrollTop = top;
    }

    function prepare(from, to, html) {
      if (pair?.pages.some(page => page.index === to)) return;
      finish(from);
      const content = view.querySelector(contentSelector);
      const marker = view.querySelector(strip+' .schedule-day-marker');
      const scroll = scroller.scrollTop;
      scroller.scrollTop = 0;
      const rect = content.getBoundingClientRect();
      const height = Math.max(1, scroller.getBoundingClientRect().bottom - rect.top);
      const pages = [from, to].map(index => {
        const el = index === from ? content.querySelector('.day-page') : document.createElement('div');
        el.className = 'day-page schedule-turn-page';
        el.inert = true;
        if (index !== from) el.innerHTML = html;
        return {el, index};
      });
      content.style.height = height + 'px';
      content.classList.add('schedule-turning');
      content.append(pages[1].el);
      if (scroll) {
        pages[0].el.setAttribute('data-scrolled','');
        pages[0].el.scrollTop = scroll;
      }
      pair = {content, marker, pages, from, to, sign:Math.sign(to-from),
        width:rect.width, distance:Math.max(850,rect.width*2.3), at:0};
    }

    // One full list per slot, with a gutter so the two columns of times
    // and favourite buttons stay separate even halfway through the glide.
    function frames(p, at) {
      const poses = p.pages.map((page,i) =>
        [page.el, swipe.deckPose((i-at)*p.sign, 100, p.distance)]);
      const day = p.from + (p.to-p.from)*at;
      poses.push([p.marker,{transform:'translateX(calc('+day*100+'% + '+day+' * var(--space-1)))'}]);
      return poses;
    }

    function draw(at) {
      pair.at = at;
      for (const [el, pose] of frames(pair, at)) Object.assign(el.style, pose);
    }

    function pause(p) {
      const progress = p.animations[0].effect.getComputedTiming().progress ?? 0;
      p.at += (p.end-p.at)*progress;
      p.animations.forEach(a => a.cancel());
      p.animations = null;
    }

    function settle(index, velocity = 0) {
      const p = pair;
      if (p.animations) pause(p);
      p.end = index === p.to ? 1 : 0;
      const delta = (p.at-p.end)*p.sign*p.width;
      if (Math.abs(delta)<.5 || reduced.matches) return finish(index);
      const options = velocity ? swipe.settleOptions(p.width, delta, velocity) :
        {duration:Math.max(150,340*Math.abs(p.at-p.end)),easing:'cubic-bezier(.36,0,.24,1)',fill:'both'};
      const end = frames(p,p.end);
      const animations = p.animations = frames(p,p.at).map(([el,pose],i) =>
        el.animate([pose,end[i][1]],options));
      animations[0].finished.then(() => {
        if (pair !== p || p.animations !== animations) return;
        const queued = p.queued;
        finish(index);
        if (queued) show(index,queued.to,queued.html);
      },()=>{});
    }

    function show(from, to, html, event, velocity) {
      if (event?.detail === 0 || reduced.matches || !view.animate) {
        finish(from);
        view.querySelector(contentSelector+' .day-page').innerHTML = html;
        scroller.scrollTop = 0;
        return;
      }
      if (pair?.animations) {
        pair.queued = null;
        if (!pair.pages.some(p => p.index === to)) {
          // Let the visible step settle at its current speed before continuing.
          pair.queued = {to,html};
          return;
        }
      }
      prepare(from,to,html);
      settle(to,velocity);
    }

    view.addEventListener('pointerdown', e => {
      const target = e.target.closest(strip);
      if (!target || !e.isPrimary || e.button !== 0) return;
      suppressClick = 0;
      hand = {target,id:e.pointerId,x:e.clientX,y:e.clientY,start:0,
        width:target.clientWidth,from:current(),samples:[{x:e.clientX,time:e.timeStamp}]};
    });
    view.addEventListener('pointermove', e => {
      const h = hand;
      if (!h || h.id !== e.pointerId) return;
      const dx = e.clientX-h.x;
      if (!h.active) {
        const axis = swipe.intent(dx,e.clientY-h.y);
        if (axis === 'scroll') {hand = null;return;}
        if (axis !== 'swipe') return;
        // Catch a moving list at its current position, including on reversal.
        if (pair?.animations && !pair.queued) {
          pause(pair);
          h.start = (pair.from===h.from ? -pair.at : 1-pair.at)*pair.sign*h.width;
          h.interrupted = true;
        } else finish();
        h.active = true;
        h.target.setPointerCapture(h.id);
      }
      swipe.sample(h,e);
      h.offset = swipe.rawOffset(h,dx);
      h.direction = h.offset < 0 ? 1 : -1;
      const to = h.from + h.direction;
      if (h.to !== to) {
        if (pair && !pair.pages.some(p => p.index===to)) finish(h.from);
        h.to = to;
        h.valid = to >= 0 && to < count;
        if (h.valid && !pair && !reduced.matches) prepare(h.from,to,markup(to));
      }
      if (pair) {
        const at = Math.min(1,Math.abs(h.offset)/h.width);
        draw(pair.from===h.from ? at : 1-at);
      }
    });
    function release(e) {
      const h = hand;
      if (!h || h.id !== e.pointerId || (e.type==='lostpointercapture' && e.target!==h.target)) return;
      hand = null;
      if (!h.active) return;
      suppressClick = performance.now()+350;
      const plan = swipe.releasePlan(h,e);
      if (h.valid && e.type==='pointerup' && plan.change) select(h.to,undefined,plan.velocity);
      else if (pair) settle(h.from,plan.velocity);
    }
    for (const name of ['pointerup','pointercancel','lostpointercapture']) view.addEventListener(name,release);
    view.addEventListener('click', e => {
      if (e.detail && performance.now()<suppressClick && e.target.closest(strip)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },true);
    function reset() {hand=null;finish();}
    reduced.addEventListener('change',reset);
    window.addEventListener('resize',reset);
    window.addEventListener('pagehide',reset);
    return {show,reset};
  };
})();
