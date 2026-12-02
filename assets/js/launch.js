(() => {
  const startAngle = -2 * Math.PI / 3;
  const phase = (time, start, end) => Math.max(0, Math.min(1, (time - start) / (end - start)));
  const smooth = t => t * t * (3 - 2 * t);
  const mix = (from, to, t) => from + (to - from) * t;
  window.IFMLaunch = (splash, reveal) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const particles = window.IFMParticles;
    const current = document.getElementById('tab-current');
    const nav = document.getElementById('nv');
    if (!splash || !particles || !current?.animate || reduce.matches || document.hidden) return;
    const logo = splash.querySelector('.launch-logo');
    const status = splash.querySelector('.launch-status');
    const skip = splash.querySelector('.launch-skip');
    const background = splash.querySelector('.launch-background');
    const scene = splash.querySelector('.launch-window');
    const viewport = document.querySelector('.tab-viewport');
    const scroller = document.getElementById('app-scroll');
    const origin = current.parentElement;
    const started = performance.now();
    const minimum = 840;
    const sequence = 4610;
    const home = scene.querySelector('.launch-card');

    let frame = 0, mediaTimeout = 0, ending = false;
    let bounds, radius, dock, live, readyAt, staged = false;
    let focusSkip = false, appReady = false;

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
      // Draw the SVG at its displayed size to avoid upscaling a 52px texture on iOS.
      logo.style.width = size + 'px';
      logo.style.transform = 'translate(' + (x - bounds.left - size / 2) + 'px,' +
        (y - bounds.top - size / 2) + 'px)';
    }

    function revealHome(t, edge) {
      if (!staged) {
        if (!measureLive()) { finish(); return; }
        home.append(current);
        staged = true;
        scene.style.visibility = 'visible';
      }
      const depthScale = Math.min(.64, bounds.width * .61 / live.width);
      const lift = smooth(phase(t, 3580, 4480));
      const distantX = (bounds.width - live.width * depthScale) / 2;
      const distantY = (bounds.height - live.height * depthScale) * .49;
      home.style.transform = 'translate3d(' + mix(distantX, live.x, lift) + 'px,' +
        mix(distantY, live.y, lift) + 'px,0) scale(' + mix(depthScale, 1, lift) + ')';
      scene.style.clipPath = t < 3160 ? 'inset(' + Math.max(0, edge) + 'px 0 0)' : 'none';
      if (t >= 3060) {
        if (!document.body.classList.contains('launch-reveal')) document.body.classList.add('launch-reveal');
        const settle = smooth(phase(t, 3060, 4480));
        background.style.opacity = 1 - settle;
        nav.style.opacity = smooth(phase(settle, .38, 1));
        skip.style.opacity = 1 - settle;
      }
    }

    function tick(now) {
      const t = readyAt === undefined ? 0 : Math.max(0, now - readyAt);
      if (t >= sequence) { finish(); return; }
      if (live) followAnchor();
      const cx = bounds.left + bounds.width / 2;
      const cy = bounds.top + bounds.height / 2;
      const scanRadius = Math.min(bounds.width * .38, bounds.height * .34, 214);
      const scanRim = scanRadius * .22;
      const floor = bounds.height * .81;
      const ceiling = bounds.height * .18;
      // The upright portal and the emerging mark share one fixed center.
      // Tilt first, then lower the flat portal; never move the upright ring away from the mark.
      const tilt = smooth(phase(t, 920, 1370));
      const descent = smooth(phase(t, 1370, 1750));
      const scan = phase(t, 1750, 3160);
      const ringY = mix(mix(bounds.height / 2, floor, descent), ceiling, scan);
      const rx = mix(radius, scanRadius, tilt);
      const ry = mix(radius, scanRim, tilt);
      const opening = mix(.93 * smooth(phase(now - started, 0, minimum)), 1, phase(t, 0, 120));
      const closing = smooth(phase(t, 3190, 3680));
      const progress = opening * (1 - closing);
      const depth = smooth(phase(t, 127, 680));
      const move = smooth(phase(t, 1750, 2560));
      const small = smooth(phase(t, 3730, 4480));

      logo.style.opacity = depth;
      positionLogo(mix(cx, dock?.x ?? cx, move), mix(bounds.top + ringY, dock?.y ?? cy, move),
        mix(mix(radius * .52, radius * 1.72, depth), dock?.size ?? 52, move));
      status.style.opacity = 1 - phase(t, 0, 150);

      if (t >= 1750) revealHome(t, ringY + scanRim * .56);
      if (ending) return;
      if (small > 0) particles.launchDock(logo, small);
      particles.portal(progress > 0 ? {
        cx, cy:bounds.top + ringY, r:rx, aspect:ry / rx, progress, startAngle, arcs:2,
        opacity:Math.min(1, progress * 5)
      } : null, now);
      frame = requestAnimationFrame(tick);
    }

    async function ready() {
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
