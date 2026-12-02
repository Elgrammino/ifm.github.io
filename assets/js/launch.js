(() => {
  const startAngle = -2 * Math.PI / 3;
  const phase = (time, start, end) => Math.max(0, Math.min(1, (time - start) / (end - start)));
  const smooth = t => t * t * (3 - 2 * t);
  const mix = (from, to, t) => from + (to - from) * t;
  const arrangement = [
    { view:'notes', x:.335, top:.18, scale:.236, angle:-12, away:-.34 },
    { view:'prog', x:.665, top:.18, scale:.236, angle:12, away:.34 },
    { view:'news', x:.21, top:.285, scale:.348, angle:18, away:-.45 },
    { view:'sp', x:.79, top:.285, scale:.348, angle:-18, away:.45 },
    { view:'home', x:.5, top:.358, scale:.428, angle:0, away:0 }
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
    const sequence = 4800;
    const cards = arrangement.map(layout => {
      const card = document.createElement('div');
      card.className = 'launch-card';
      card.dataset.view = layout.view;
      scene.append(card);
      return { ...layout, card };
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
      dock = { x:mark.left + mark.width / 2, y:mark.top + mark.height / 2, size:mark.width };
      const rect = current.getBoundingClientRect();
      const visible = scroller.getBoundingClientRect();
      live = { x:rect.left - bounds.left, y:rect.top - bounds.top,
        width:rect.width, height:visible.bottom - rect.top };
      scene.style.setProperty('--launch-view-width', live.width + 'px');
      scene.style.setProperty('--launch-view-height', live.height + 'px');
      return live.width > 0 && live.height > 0;
    }

    function finish() {
      if (ending) return;
      ending = true;
      cancelAnimationFrame(frame);
      clearTimeout(mediaTimeout);
      if (staged) origin.append(current);
      document.body.classList.remove('launch-reveal');
      nav.style.removeProperty('opacity');
      viewport.inert = nav.inert = false;
      particles.portal(null);
      particles.backdrop(null);
      window.removeEventListener('resize', resize);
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
      if (readyAt !== undefined) finish();
      else fit();
    }

    function visibility() {
      if (document.hidden && readyAt !== undefined) finish();
    }

    function positionLogo(x, y, size) {
      logo.style.transform = 'translate3d(' + (x - bounds.left - 100) + 'px,' +
        (y - bounds.top - 100) + 'px,0) scale(' + size / 200 + ')';
    }

    // The surface closest to the viewer is also the lower edge of the aperture.
    function cutAtPortal(x, y, rx, ry) {
      const edge = [];
      for (let i = 0; i <= 12; i++) {
        const dx = 1 - i / 6;
        edge.push((x + dx * rx) + 'px ' + (y + ry * Math.sqrt(1 - dx * dx)) + 'px');
      }
      scene.style.clipPath = 'polygon(0 0,100% 0,100% ' + y + 'px,' +
        edge.join(',') + ',0 ' + y + 'px)';
    }

    function stageCards(t, centerX, floor, y, rx, ry) {
      if (!staged) {
        if (!measureLive()) { finish(); return; }
        home.append(current);
        staged = true;
        scene.style.visibility = 'visible';
      }
      const exit = smooth(phase(t, 3650, sequence));
      for (const [index, { view, x, top, scale, angle, away, card }] of cards.entries()) {
        const emerge = smooth(phase(t, 1500 + index * 115, 3010 + index * 90));
        const left = (x * bounds.width - live.width * scale / 2);
        const lower = floor + 18;
        const initialTop = mix(lower, top * bounds.height, emerge);
        const homeFace = view === 'home';
        const toX = homeFace ? live.x : left + away * bounds.width;
        const toY = homeFace ? live.y : initialTop - bounds.height * .10;
        const transform = 'translate3d(' + mix(left, toX, exit) + 'px,' +
          mix(initialTop, toY, exit) + 'px,0) rotateY(' + angle * (1 - exit) + 'deg) scale(' +
          mix(scale, homeFace ? 1 : scale * .86, exit) + ')';
        card.style.transform = transform;
        if (!homeFace) card.style.opacity = 1 - smooth(phase(exit, .20, .92));
      }
      if (t < 3430) cutAtPortal(centerX, y, rx, ry);
      else scene.style.clipPath = 'none';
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
      const cx = bounds.left + bounds.width / 2;
      const cy = bounds.top + bounds.height / 2;
      const floor = bounds.height * .845;
      const drop = smooth(phase(t, 650, 1550));
      const rise = smooth(phase(t, 1560, 3120));
      const y = mix(mix(bounds.height / 2, floor, drop), bounds.height * .738, rise);
      const rx = mix(radius, Math.min(bounds.width * .47, radius * 1.32), drop);
      const ry = mix(radius, Math.min(bounds.height * .061, rx * .28), drop);
      const progress = mix(.93 * smooth(phase(now - started, 0, minimum)), 1, phase(t, 0, 120));
      const opacity = Math.min(1, progress * 5) * (1 - smooth(phase(t, 3070, 3560)));
      const depth = smooth(phase(t, 127, 680));
      const move = smooth(phase(t, 730, 1550));
      const corner = smooth(phase(t, 1460, 2330));

      logo.style.opacity = depth;
      positionLogo(mix(cx, dock?.x ?? cx, move), mix(cy, dock?.y ?? cy, move),
        mix(mix(radius * .52, radius * 1.72, depth), dock?.size ?? 52, move));
      status.style.opacity = 1 - phase(t, 0, 150);

      if (t >= 1550) stageCards(t, bounds.width / 2, floor, y, rx, ry);
      if (ending) return;
      particles.portal(opacity > 0 ? {
        cx, cy:bounds.top + y, r:rx, aspect:ry / rx, progress, startAngle, arcs:2,
        opacity, split:staged
      } : null, dock && corner > 0 ? {
        cx:dock.x, cy:dock.y, r:dock.size * .41, progress:corner, startAngle, arcs:2
      } : null);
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
      const images = [logo, ...current.querySelectorAll('img'), ...scene.querySelectorAll('img')];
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
