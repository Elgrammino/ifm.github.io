(() => {
  const startAngle = -2 * Math.PI / 3;
  const phase = (time, start, end) => Math.max(0, Math.min(1, (time - start) / (end - start)));
  const smooth = t => t * t * (3 - 2 * t);
  const mix = (from, to, t) => from + (to - from) * t;
  // Rear faces are painted first. The front and the two side faces cover their lower edges.
  const arrangement = [
    { view:'notes', from:-178, to:-106, back:true, exit:-1 },
    { view:'prog', from:106, to:178, back:true, exit:1 },
    { view:'news', from:-90, to:-32, exit:-1 },
    { view:'sp', from:32, to:90, exit:1 },
    { view:'home', from:-30, to:30, exit:0 }
  ];

  window.IFMLaunch = (splash, reveal, preview, fitNames) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const particles = window.IFMParticles;
    const current = document.getElementById('tab-current');
    const nav = document.getElementById('nv');
    if (!splash || !particles || !current?.animate || reduce.matches || document.hidden) return;
    const logo = splash.querySelector('.launch-logo');
    const status = splash.querySelector('.launch-status');
    const skip = splash.querySelector('.launch-skip');
    const background = splash.querySelector('.launch-background');
    const back = splash.querySelector('.launch-portal-back');
    const scene = splash.querySelector('.launch-window');
    const viewport = document.querySelector('.tab-viewport');
    const scroller = document.getElementById('app-scroll');
    const origin = current.parentElement;
    const started = performance.now();
    const minimum = 840;
    const sequence = 4860;
    const cards = arrangement.map(layout => {
      const card = document.createElement('div');
      card.className = 'launch-card';
      card.dataset.view = layout.view;
      scene.append(card);
      const arc = Array.from({ length:25 }, (_, index) => {
        const angle = mix(layout.from, layout.to, index / 24) * Math.PI / 180;
        return { horizontal:Math.sin(angle), depth:Math.cos(angle) };
      }).sort((a, b) => a.horizontal - b.horizontal);
      return { ...layout, card, arc };
    });
    const home = cards.at(-1).card;

    let frame = 0, mediaTimeout = 0, ending = false;
    let bounds, radius, dock, live, readyAt, staged = false;
    let focusSkip = false, appReady = false;

    function fit() {
      bounds = splash.getBoundingClientRect();
      radius = Math.min(bounds.width * .345, bounds.height * .30, 183);
      particles.backdrop(back);
    }

    function measureLive() {
      const mark = current.querySelector('.hero .ifm-mark')?.getBoundingClientRect();
      if (!mark?.width) return false;
      const rect = current.getBoundingClientRect();
      dock = { dx:mark.left + mark.width / 2 - rect.left, dy:mark.top + mark.height / 2 - rect.top, size:mark.width };
      const visible = scroller.getBoundingClientRect();
      live = { width:rect.width, bottom:visible.bottom };
      scene.style.setProperty('--launch-view-width', live.width + 'px');
      followAnchor();
      return live.width > 0 && live.height > 0;
    }

    function followAnchor() {
      const rect = origin.getBoundingClientRect();
      dock.x = rect.left + dock.dx;
      dock.y = rect.top + dock.dy;
      live.x = rect.left - bounds.left;
      live.y = rect.top - bounds.top;
      const height = live.bottom - rect.top;
      if (height !== live.height) {
        live.height = height;
        scene.style.setProperty('--launch-view-height', height + 'px');
      }
    }

    function finish() {
      if (ending) return;
      ending = true;
      cancelAnimationFrame(frame);
      clearTimeout(mediaTimeout);
      if (staged) origin.append(current);
      const mark = appReady && current.querySelector('.hero .ifm-mark');
      if (mark && logo.querySelector('.live-portal')) {
        logo.style.removeProperty('opacity');
        logo.style.removeProperty('transform');
        logo.classList.remove('launch-logo');
        mark.replaceWith(logo);
        particles.dock(logo, true);
      } else {
        particles.launchDock(null);
      }
      document.body.classList.remove('launch-reveal');
      nav.style.removeProperty('opacity');
      viewport.inert = nav.inert = false;
      particles.portal(null);
      particles.backdrop(null);
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      window.removeEventListener('pagehide', finish);
      document.removeEventListener('visibilitychange', visibility);
      reduce.removeEventListener('change', finish);
      if (!appReady) {
        splash.classList.remove('launch-active');
        logo.style.opacity = '';
        logo.style.transform = '';
        return;
      }
      reveal();
      if (focusSkip) document.getElementById('v').focus({ preventScroll: true });
    }

    function resize() {
      fit();
      if (readyAt === undefined) return;
      if (!staged) { measureLive(); return; }
      live.width = origin.clientWidth;
      live.bottom = scroller.getBoundingClientRect().bottom;
      scene.style.setProperty('--launch-view-width', live.width + 'px');
      const mark = current.querySelector('.hero .ifm-mark')?.getBoundingClientRect();
      const content = current.getBoundingClientRect();
      if (mark?.width && content.width && content.height) {
        const scaleX = content.width / live.width;
        const scaleY = content.height / current.offsetHeight;
        dock.dx = (mark.left + mark.width / 2 - content.left) / scaleX;
        dock.dy = (mark.top + mark.height / 2 - content.top) / scaleY;
      }
      followAnchor();
    }

    function visibility() {
      if (document.hidden && readyAt !== undefined) finish();
    }

    function positionLogo(x, y, size) {
      logo.style.transform = 'translate3d(' + (x - bounds.left - 26) + 'px,' +
        (y - bounds.top - 26) + 'px,0) scale(' + size / 52 + ')';
    }

    // Every card edge is sampled from the same two projected cylinder rims.
    function projectFace(face, axis, floor) {
      const points = face.arc.map(({ horizontal, depth }) => {
        return { x:axis.x + axis.radius * horizontal, top:axis.top + axis.rim * depth,
          cut:floor + axis.scanRim * depth };
      });
      const left = points[0].x;
      const width = points.at(-1).x - left;
      const top = Math.min(...points.map(point => point.top));
      const height = Math.max(...points.map(point => point.top)) - top + axis.wall;
      return { points, left, width, top, height };
    }

    function clipFace(card, face, wall, flatten, scanning) {
      const topEdge = [], bottomEdge = [];
      for (const point of face.points) {
        const x = (point.x - face.left) / face.width;
        const upper = (point.top - face.top) / face.height;
        const lower = (point.top - face.top + wall) / face.height;
        const seam = (point.cut - face.top) / face.height;
        const shown = scanning ? Math.min(lower, Math.max(upper, seam)) : mix(upper, 0, flatten);
        topEdge.push((x * 100).toFixed(2) + '% ' + (shown * 100).toFixed(2) + '%');
        bottomEdge.unshift((x * 100).toFixed(2) + '% ' + (mix(lower, 1, flatten) * 100).toFixed(2) + '%');
      }
      card.style.clipPath = 'polygon(' + topEdge.concat(bottomEdge).join(',') + ')';
    }

    function stageCards(t, axis, y) {
      if (!staged) {
        if (!measureLive()) { finish(); return; }
        home.append(current);
        staged = true;
        scene.style.visibility = 'visible';
      }
      const exit = smooth(phase(t, 3650, sequence));
      const scanning = t < 3330;
      for (const face of cards) {
        const projected = projectFace(face, axis, y);
        const { left, top, width, height } = projected;
        const isHome = face.view === 'home';
        const toX = isHome ? live.x : left + face.exit * bounds.width * .45;
        const toY = isHome ? live.y : top - bounds.height * .06;
        const scale = axis.radius / live.width;
        const panelWidth = isHome ? live.width : width / scale;
        const panelHeight = mix(height / scale, live.height, isHome ? exit : 0);
        const headroom = (height - axis.wall) / scale;
        if (face.panelWidth !== panelWidth) {
          face.card.style.width = panelWidth + 'px';
          face.panelWidth = panelWidth;
        }
        if (face.panelHeight !== panelHeight) {
          face.card.style.height = panelHeight + 'px';
          face.panelHeight = panelHeight;
        }
        if (!isHome && face.headroom !== headroom) {
          face.card.style.setProperty('--launch-headroom', headroom + 'px');
          face.headroom = headroom;
        }
        face.card.style.transform = 'translate3d(' + mix(left, toX, exit) + 'px,' +
          mix(top, toY, exit) + 'px,0) scale(' + mix(scale, isHome ? 1 : scale, exit) + ')';
        clipFace(face.card, projected, axis.wall, isHome ? exit : 0, scanning);
        if (!isHome) face.card.style.opacity = (face.back ? .83 : 1) * (1 - smooth(phase(exit, .12, .9)));
      }
      if (!scanning) scene.style.clipPath = 'none';
      if (t >= 3650) {
        if (!scene.classList.contains('launch-landing')) {
          scene.classList.add('launch-landing');
          document.body.classList.add('launch-reveal');
        }
        background.style.opacity = 1 - exit;
        nav.style.opacity = smooth(phase(exit, .38, 1));
        skip.style.opacity = 1 - exit;
      }
    }

    function tick(now) {
      const t = readyAt === undefined ? 0 : Math.max(0, now - readyAt);
      if (t >= sequence) { finish(); return; }
      if (live) followAnchor();
      const cx = bounds.left + bounds.width / 2;
      const cy = bounds.top + bounds.height / 2;
      const cylinderRadius = Math.min(bounds.width * .408, bounds.height * .28, 210);
      const scanRadius = cylinderRadius * 1.08;
      const scanRim = scanRadius * .25;
      const wall = live ? live.height * cylinderRadius / live.width : bounds.height * .38;
      const axis = { x:bounds.width / 2, top:bounds.height * .518 - wall / 2, radius:cylinderRadius,
        wall, rim:scanRim * .63, scanRim };
      const floor = axis.top + axis.wall + axis.rim + 18;
      const drop = smooth(phase(t, 820, 1550));
      const rise = phase(t, 1550, 3330);
      const y = mix(mix(bounds.height / 2, floor, drop), axis.top - axis.rim - scanRim - 16, rise);
      const rx = mix(radius, scanRadius, drop);
      const ry = mix(radius, scanRim, drop);
      const progress = mix(.93 * smooth(phase(now - started, 0, minimum)), 1, phase(t, 0, 120));
      const opacity = Math.min(1, progress * 5) * (1 - smooth(phase(t, 3260, 3590)));
      const depth = smooth(phase(t, 127, 680));
      const move = smooth(phase(t, 730, 1550));
      const corner = smooth(phase(t, 1550, 2390));

      logo.style.opacity = depth;
      positionLogo(mix(cx, dock?.x ?? cx, move), mix(cy, dock?.y ?? cy, move),
        mix(mix(radius * .52, radius * 1.72, depth), dock?.size ?? 52, move));
      status.style.opacity = 1 - phase(t, 0, 150);

      if (t >= 1550) stageCards(t, axis, y);
      if (ending) return;
      if (corner > 0) particles.launchDock(logo, corner);
      particles.portal(opacity > 0 ? {
        cx, cy:bounds.top + y, r:rx, aspect:ry / rx, progress, startAngle, arcs:2,
        opacity, split:staged
      } : null, now);
      frame = requestAnimationFrame(tick);
    }

    async function ready() {
      appReady = true;
      if (ending) { reveal(); return; }
      mediaTimeout = setTimeout(finish, 6000);
      for (const { view, card } of cards.slice(0, -1)) {
        card.innerHTML = preview(view);
        for (const node of card.querySelectorAll('[id],[autofocus]')) {
          node.removeAttribute('id');
          node.removeAttribute('autofocus');
        }
      }
      const images = [logo.querySelector('img'), ...current.querySelectorAll('img'), ...scene.querySelectorAll('img')];
      const media = images.map(image => {
        image.loading = 'eager';
        return image.decode?.();
      });
      await Promise.allSettled([document.fonts?.ready, ...media]);
      clearTimeout(mediaTimeout);
      if (ending) return;
      if (document.hidden || reduce.matches || !measureLive()) { finish(); return; }
      fitNames(scene);
      readyAt = Math.max(started + minimum, performance.now());
      skip.hidden = false;
      skip.addEventListener('click', () => {
        focusSkip = document.activeElement === skip;
        finish();
      }, { once:true });
    }

    fit();
    viewport.inert = nav.inert = true;
    splash.classList.add('launch-active');
    logo.style.opacity = '0';
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize, { passive:true });
    window.addEventListener('pagehide', finish);
    document.addEventListener('visibilitychange', visibility);
    reduce.addEventListener('change', finish);
    frame = requestAnimationFrame(tick);
    return { ready, skip() {
      appReady = true;
      if (ending) reveal();
      else finish();
    } };
  };
})();
