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
    const mask = splash.querySelector('.launch-window');
    const cylinder = splash.querySelector('.launch-cylinder');
    const viewport = document.querySelector('.tab-viewport');
    const started = performance.now();
    const minimum = 780;
    const sequence = 3220;
    const cards = [...nav.querySelectorAll('[data-view]')].map(button => {
      const card = document.createElement('div');
      card.className = 'launch-card';
      card.append(...[...button.querySelector('.nav-item').children].map(node => node.cloneNode(true)));
      cylinder.append(card);
      return card;
    });

    let frame = 0, mediaTimeout = 0, ending = false, handoff;
    let width, height, radius, cardHeight, centerY, cylinderRadius;
    let readyAt, dock, dockRing, focusSkip = false, appReady = false;
    const loadingLayers = [viewport, nav];

    function fit() {
      width = splash.clientWidth;
      height = splash.clientHeight;
      radius = Math.min(width * .35, height * .29, 183);
      centerY = height * .486;
      cardHeight = Math.min(height * .264, 228);
      cylinderRadius = Math.min(width * .31, height * .28, 150);
      const cardWidth = 2 * cylinderRadius * Math.tan(Math.PI / cards.length);
      cylinder.style.left = width / 2 + 'px';
      cylinder.style.top = centerY + 'px';
      cylinder.style.setProperty('--launch-face-width', cardWidth + 'px');
      cylinder.style.setProperty('--launch-face-height', cardHeight + 'px');
      cards.forEach((card, index) => {
        card.style.transform = 'translate(-50%,-50%) rotateY(' + (360 * index / cards.length) +
          'deg) translateZ(' + cylinderRadius + 'px)';
      });
    }

    function finish() {
      if (ending) return;
      ending = true;
      cancelAnimationFrame(frame);
      particles.portal(null);
      clearTimeout(mediaTimeout);
      handoff?.cancel();
      loadingLayers.forEach(element => { element.inert = false; });
      document.body.classList.remove('launch-reveal');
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

    function startHandoff() {
      const face = cards[0].getBoundingClientRect();
      const live = current.getBoundingClientRect();
      const zoom = face.width / live.width;
      const lift = face.top - live.top;
      document.body.classList.add('launch-reveal');
      handoff = current.animate([
        { transform: 'translateY(' + lift + 'px) scale(' + zoom + ')', opacity: 0, offset: 0 },
        { opacity: .6, offset: .3 },
        { transform: 'none', opacity: 1, offset: 1 }
      ], { duration: 690, easing: 'cubic-bezier(.22,.72,.23,1)', fill: 'both' });
      handoff.pause();
    }

    function tick(now) {
      const waiting = readyAt === undefined || now < readyAt;
      const t = waiting ? 0 : now - readyAt;
      if (t >= sequence) { finish(); return; }
      const drop = smooth(phase(t, 630, 1330));
      const scan = smooth(phase(t, 1330, 2220));
      const dockMove = smooth(phase(t, 670, 1320));
      const logoDepth = smooth(phase(t, 120, 650));
      const close = phase(t, 0, 110);
      const build = .93 * smooth(phase(now - started, 0, minimum));
      const centerX = width / 2;
      const floor = height * .84;
      const scanY = mix(mix(centerY, floor, drop), height * .265, scan);
      const ringY = mix(radius, radius * .22, drop);
      const passing = 1 - smooth(phase(t, 2020, 2280));
      const end = phase(t, 2530, sequence);

      const progress = mix(build, 1, close);
      logo.style.opacity = logoDepth;
      const size = mix(mix(radius * .58, radius * 1.72, logoDepth), dock?.width || 52, dockMove);
      const x = mix(centerX, dock?.x || centerX, dockMove);
      const y = mix(centerY, dock?.y || centerY, dockMove);
      logo.style.transform = 'translate3d(' + (x - 100) + 'px,' + (y - 100) + 'px,0) scale(' + size / 200 + ')';
      const corner = smooth(phase(t, 1300, 1750));
      particles.portal(passing > 0 ? {
        cx: centerX, cy: scanY, r: radius, aspect: ringY / radius, progress,
        startAngle, arcs: 2, opacity: Math.min(1, progress * 5) * passing
      } : null, dock && corner ? {
        cx: dock.x, cy: dock.y, r: dockRing, progress: corner, startAngle, arcs: 2,
        opacity: 1 - smooth(phase(end, .35, 1))
      } : null);
      status.style.opacity = 1 - phase(t, 0, 150);

      if (t >= 1330) {
        cylinder.style.visibility = 'visible';
        const rotate = 34 * (1 - smooth(phase(t, 1880, 2530)));
        cylinder.style.transform = 'rotateY(' + rotate + 'deg)';
        const crop = Math.max(0, scanY - ringY * .18);
        mask.style.clipPath = 'inset(' + (scan < .999 ? crop : 0) + 'px 0 0)';
      }
      if (t >= 2530) {
        if (!handoff) startHandoff();
        handoff.currentTime = end * 690;
        mask.style.opacity = 1 - smooth(phase(end, .04, .76));
        background.style.opacity = 1 - smooth(end);
        skip.style.opacity = 1 - end;
      }
      frame = requestAnimationFrame(tick);
    }

    async function ready() {
      appReady = true;
      if (ending) { reveal(); return; }
      mediaTimeout = setTimeout(finish, 5000);
      const images = [logo, ...current.querySelectorAll('.hero img,.ann img')];
      await Promise.allSettled([document.fonts?.ready, ...images.map(image => image.decode?.())]);
      clearTimeout(mediaTimeout);
      if (ending) return;
      if (document.hidden || reduce.matches) { finish(); return; }
      const mark = current.querySelector('.hero .ifm-mark')?.getBoundingClientRect();
      if (!mark?.width) { finish(); return; }
      dock = { x: mark.left + mark.width / 2, y: mark.top + mark.height / 2, width: mark.width };
      dockRing = mark.width * .41;
      readyAt = Math.max(started + minimum, performance.now());
      skip.hidden = false;
      skip.addEventListener('click', () => {
        focusSkip = document.activeElement === skip;
        finish();
      }, { once: true });
    }

    fit();
    loadingLayers.forEach(element => { element.inert = true; });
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
