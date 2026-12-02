(() => {
  const startAngle = -2 * Math.PI / 3;
  const phase = (time, start, end) => Math.max(0, Math.min(1, (time - start) / (end - start)));
  const mix = (from, to, t) => from + (to - from) * t;
  const easeOutCubic = t => 1 - (1 - t) ** 3;
  const glide = t => (1 - Math.cos(Math.PI * t)) / 2;
  // Standard cubic-bezier(.4, 0, .2, 1): a soft start and a longer finish.
  function settleEase(t) {
    if (t <= 0 || t >= 1) return t;
    let low = 0, high = 1;
    for (let i = 0; i < 13; i++) {
      const u = (low + high) / 2;
      const x = 1.2 * (1 - u) ** 2 * u + .6 * (1 - u) * u ** 2 + u ** 3;
      if (x < t) low = u;
      else high = u;
    }
    const u = (low + high) / 2;
    return u * u * (3 - 2 * u);
  }
  const sealDuration = 230, loadingDecay = 385;
  const emergeEnd = 520, travelStart = 620, floorArrival = 1530;
  const scanEnd = 2700, portalGone = 3150, homeArrival = 3900;
  window.IFMLaunch = (splash, reveal) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const particles = window.IFMParticles;
    const current = document.getElementById('tab-current');
    const nav = document.getElementById('nv');
    if (!splash || !particles?.launchStage || !current?.animate || reduce.matches || document.hidden) return;
    const logo = splash.querySelector('.launch-logo');
    const status = splash.querySelector('.launch-status');
    const skip = splash.querySelector('.launch-skip');
    const background = splash.querySelector('.launch-background');
    const scene = splash.querySelector('.launch-window');
    const viewport = document.querySelector('.tab-viewport');
    const scroller = document.getElementById('app-scroll');
    const origin = current.parentElement;
    const started = performance.now();
    const home = scene.querySelector('.launch-card');

    let frame = 0, mediaTimeout = 0, ending = false;
    let bounds, radius, dock, live, sealStart, sealFrom, staged = false;
    let focusSkip = false, appReady = false;
    const anchorObserver = new ResizeObserver(() => {
      if (live && !ending) followAnchor();
    });

    function fit() {
      bounds = splash.getBoundingClientRect();
      radius = Math.min(bounds.width * .345, bounds.height * .30, 183);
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
        logo.style.removeProperty('width');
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
      particles.launchStage(null);
      anchorObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      window.removeEventListener('pagehide', finish);
      document.removeEventListener('visibilitychange', visibility);
      reduce.removeEventListener('change', finish);
      if (!appReady) {
        splash.classList.remove('launch-active');
        logo.style.opacity = '';
        logo.style.transform = '';
        logo.style.removeProperty('width');
        return;
      }
      reveal();
      if (focusSkip) document.getElementById('v').focus({ preventScroll: true });
    }

    function resize() {
      fit();
      particles.launchStage(splash);
      if (sealStart === undefined) return;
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
      if (document.hidden && appReady) finish();
    }

    function positionLogo(x, y, size) {
      // Draw the SVG at its displayed size to avoid upscaling a 52px texture on iOS.
      logo.style.width = size + 'px';
      logo.style.transform = 'translate(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px)';
    }

    function revealHome(t, edge, distant) {
      if (!staged) {
        if (!measureLive()) { finish(); return; }
        home.append(current);
        staged = true;
        scene.style.visibility = 'visible';
      }
      const settle = settleEase(phase(t, portalGone, homeArrival));
      home.style.transform = 'translate3d(' + mix(distant.x, live.x, settle) + 'px,' +
        mix(distant.y, live.y, settle) + 'px,0) scale(' + mix(distant.scale, 1, settle) + ')';
      scene.style.clipPath = t < scanEnd ? 'inset(' + Math.max(0, edge) + 'px 0 0)' : 'none';
      if (t >= portalGone) {
        if (!document.body.classList.contains('launch-reveal')) document.body.classList.add('launch-reveal');
        const reveal = glide(phase(t, portalGone, homeArrival));
        background.style.opacity = 1 - reveal;
        nav.style.opacity = glide(phase(t, portalGone + 210, homeArrival));
        skip.style.opacity = 1 - easeOutCubic(phase(t, portalGone, portalGone + 320));
      }
    }

    function loadingArc(now) {
      // Loading is indeterminate; leave a visible gap until the app can be shown.
      const elapsed = Math.max(0, now - started);
      return .94 * (1 - Math.exp(-elapsed / loadingDecay));
    }

    function tick(now) {
      const seal = sealStart === undefined ? 0 : phase(now, sealStart, sealStart + sealDuration);
      const elapsed = seal === 1 ? now - sealStart - sealDuration : 0;
      const t = Math.min(elapsed, homeArrival);
      const cx = bounds.width / 2;
      const cy = bounds.height / 2;
      const emerge = phase(t, 0, emergeEnd);
      const centerSize = radius * 1.72;
      // The mark leaves its original center only once, straight to the live header.
      const travel = glide(phase(t, travelStart, floorArrival));
      logo.style.opacity = Math.sin(emerge * Math.PI / 2);
      positionLogo(mix(cx, dock ? dock.x - bounds.left : cx, travel),
        mix(cy, dock ? dock.y - bounds.top : cy, travel),
        mix(mix(centerSize * .9, centerSize, easeOutCubic(emerge)), dock?.size ?? 52, travel));
      status.style.opacity = 1 - easeOutCubic(seal);

      const scanRadius = Math.min(bounds.width * .38, bounds.height * .34, 214);
      const scanRim = scanRadius * .22;
      const rimEdge = scanRim * .56;
      const scale = live ? Math.min(.64, bounds.width * .61 / live.width) : 0;
      const distant = live && {
        scale, x:(bounds.width - live.width * scale) / 2,
        y:(bounds.height - live.height * scale) * .49
      };
      const bottom = bounds.height - Math.max(36, scanRim * 1.8);
      const floor = distant ? Math.max(bottom, distant.y + live.height * scale - rimEdge + 4) : bottom;
      const ceiling = distant ? Math.min(bounds.height * .18, distant.y - rimEdge - 4)
        : bounds.height * .18;
      const tilt = glide(phase(t, travelStart, 1240));
      const descent = glide(phase(t, 820, floorArrival));
      const scan = glide(phase(t, floorArrival, scanEnd));
      const ringY = mix(mix(cy, floor, descent), ceiling, scan);
      const rx = mix(radius, scanRadius, tilt);
      const ry = mix(radius, scanRim, tilt);
      // Match the loading arc's speed at the seam, then bring it to rest at closure.
      const sealVelocity = (.94 - sealFrom) * sealDuration / loadingDecay;
      const opening = seal > 0
        ? mix(sealFrom, 1, seal * seal * (3 - 2 * seal)) + sealVelocity * seal * (1 - seal) ** 2
        : loadingArc(now);
      const closing = glide(phase(t, scanEnd, portalGone));
      const progress = opening * (1 - closing);
      const fade = 1 - glide(phase(t, scanEnd + 90, portalGone));
      const small = glide(phase(t, portalGone, homeArrival));

      if (distant && t >= floorArrival) revealHome(t, ringY + rimEdge, distant);
      if (ending) return;
      if (small > 0) particles.launchDock(logo, small);
      particles.portal(progress > 0 ? {
        cx, cy:ringY, r:rx, aspect:ry / rx, progress, startAngle, arcs:2,
        opacity:Math.min(1, opening * 5) * fade, density:.68
      } : null, now);
      if (elapsed >= homeArrival) { finish(); return; }
      frame = requestAnimationFrame(tick);
    }

    async function ready() {
      if (appReady) return;
      appReady = true;
      if (ending) { reveal(); return; }
      mediaTimeout = setTimeout(finish, 6000);
      const images = [logo.querySelector('img'), ...current.querySelectorAll('img')];
      const media = images.map(image => {
        image.loading = 'eager';
        return image.decode?.();
      });
      await Promise.allSettled([document.fonts?.ready, ...media]);
      clearTimeout(mediaTimeout);
      if (ending) return;
      if (document.hidden || reduce.matches || !measureLive()) { finish(); return; }
      anchorObserver.observe(scroller);
      anchorObserver.observe(document.getElementById('program-status'));
      sealStart = Math.max(started + 650, performance.now());
      sealFrom = loadingArc(sealStart);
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
    particles.launchStage(splash);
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
