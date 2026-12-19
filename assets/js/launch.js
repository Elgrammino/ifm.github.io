(() => {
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
  // "Time reversed". A stationary field pops into view before it has a destination.
  // Read the same SVG used by the live header once, at a resolution independent of DPR.
  function makeDust(splash, image) {
    const field = document.createElement('canvas');
    const ctx = field.getContext('2d');
    if (!ctx) return;
    field.className = 'launch-dust';
    field.setAttribute('aria-hidden','true');
    splash.insertBefore(field, splash.querySelector('.launch-logo'));
    let seed = 2027;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    // Match density to visible area; a small phone need not draw the full desktop field.
    const count=Math.max(700,Math.min(2200,Math.round(splash.clientWidth*splash.clientHeight/310)));
    const grains = Array.from({length:count}, (_,i) => {
      const angle = random() * Math.PI * 2;
      const depth = random();
      return {
        x:random(), y:random(), dx:Math.cos(angle), dy:Math.sin(angle),
        size:.65 + depth * depth * 1.65, light:.32 + .65 * random(),
        delay:random() * 145, start:random() * .23, span:.5 + random() * .095,
        color:i%17===0?'#d9ff7d':i%19===0?'#cc97ff':i%3?'#ffc35c':'#fff1c5',
        glint:i%59===0, phase:random()*6.28, tx:0, ty:0
      };
    });
    function sample() {
      if (!image.naturalWidth) return;
      const mask = document.createElement('canvas');
      const n = mask.width = mask.height = 256;
      const g = mask.getContext('2d');
      if (!g) return;
      g.drawImage(image,0,0,n,n);
      const pixels = g.getImageData(0,0,n,n).data;
      const points = [];
      for(let i=0;i<n*n;i++) if(pixels[4*i+3]>128) points.push(i);
      if(!points.length)return;
      for(const grain of grains) {
        const point = points[Math.floor(random()*points.length)];
        grain.tx = (point%n+.5)/n-.5;
        grain.ty = (Math.floor(point/n)+.5)/n-.5;
      }
    }
    if(image.complete) sample();
    else image.addEventListener('load',sample,{once:true});
    function resize(width,height) {
      const scale = Math.min(devicePixelRatio||1,2,Math.sqrt(840000/(width*height)));
      field.width = Math.round(width*scale);
      field.height = Math.round(height*scale);
      ctx.setTransform(scale,0,0,scale,0,0);
    }
    // Atlas 04: slight overshoot, short counter-movement and rest.
    const pop = Array.from({length:631},(_,ms)=>{
      const p=ms/630;
      return p<.62 ? mix(.48,1.16,glide(p/.62)) :
        p<.83 ? mix(1.16,.97,glide((p-.62)/.21)) : mix(.97,1,glide((p-.83)/.17));
    });
    function draw(ms, gather, geometry) {
      const {cx,cy,markSize} = geometry;
      const fade = 1-glide(phase(gather,.855,1));
      ctx.clearRect(0,0,cx*2,cy*2);
      ctx.globalCompositeOperation='lighter';
      const bend = Math.min(cx,cy)*.52;
      for(const g of grains) {
        const age = ms-g.delay;
        if(age<=0)continue;
        const p = phase(gather,g.start,g.start+g.span);
        const u = p*p*p*(10+p*(6*p-15));
        const arc = 4*u*(1-u)*bend;
        const x = mix(g.x*cx*2,cx+g.tx*markSize,u)+arc*g.dx;
        const y = mix(g.y*cy*2,cy+g.ty*markSize,u)+arc*g.dy;
        const r = pop[Math.min(630,Math.floor(age))]*mix(g.size,1.85,u);
        ctx.fillStyle = g.color;
        ctx.globalAlpha = fade*phase(age,0,290)*g.light*(.83+.17*Math.sin(ms*.006+g.phase));
        ctx.fillRect(x-r/2,y-r/2,r,r);
        if(!g.glint && g.size>1.72 && u<.96) {
          ctx.globalAlpha *= .12*(1-u);
          ctx.fillRect(x-1.5*r,y-1.5*r,3*r,3*r);
        }
        if(g.glint && u<.95) {
          ctx.globalAlpha *= (1-u)*.55;
          ctx.fillRect(x-r*3,y-.4,6*r,.8);
          ctx.fillRect(x-.4,y-r*3,.8,6*r);
          ctx.globalAlpha *= .23;
          ctx.beginPath();ctx.arc(x,y,r*2.7,0,Math.PI*2);ctx.fill();
        }
      }
    }
    return {resize,draw,remove:()=>field.remove()};
  }
  const sealDuration = 1500, loadingDecay = 435;
  const travelStart = 270, floorArrival = 1170;
  const scanEnd = 2290, portalGone = 2680, homeArrival = 3380;
  const navStart = 2940, end = navStart + 920;
  window.IFMLaunch = (splash, reveal, guestFrame) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const particles = window.IFMParticles;
    const current = document.getElementById('tab-current');
    const nav = document.getElementById('nv');
    if (!splash || !particles?.introGeometry || !current?.animate || reduce.matches || document.hidden) return;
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
    let dust = makeDust(splash, logo.querySelector('img'));
    let navStarted = false, secondary = [];

    let frame = 0, resizeFrame = 0, mediaTimeout = 0, ending = false;
    let bounds, openingGeometry, dock, live, sealStart, sealFrom, staged = false;
    let focusSkip = false, appReady = false;
    const anchorObserver = new ResizeObserver(() => {
      if (live && !ending) followAnchor();
    });

    function fit() {
      const previous=bounds;
      bounds = splash.getBoundingClientRect();
      if(previous && previous.width===bounds.width && previous.height===bounds.height)return;
      openingGeometry = particles.introGeometry(bounds.width, bounds.height);
      dust?.resize(bounds.width,bounds.height);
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
      cancelAnimationFrame(resizeFrame);
      skip.removeEventListener('click',skipNow);
      clearTimeout(mediaTimeout);
      dust?.remove();
      window.IFMNotice?.stop(nav);
      for (const node of secondary) node.style.removeProperty('opacity');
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
      if(!ending && !resizeFrame)resizeFrame=requestAnimationFrame(resizeScene);
    }

    function resizeScene() {
      resizeFrame=0;
      if(ending)return;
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
      if (document.hidden) finish();
    }

    function revealHome(t, edge, distant) {
      if (!staged) {
        if (!measureLive()) { finish(); return; }
        home.append(current);
        secondary = current.querySelectorAll('.home-view > :not(.ann)');
        staged = true;
        scene.style.visibility = 'visible';
      }
      const settle = settleEase(phase(t, portalGone, homeArrival));
      home.style.transform = 'translate3d(' + mix(distant.x, live.x, settle) + 'px,' +
        mix(distant.y, live.y, settle) + 'px,0) scale(' + mix(distant.scale, 1, settle) + ')';
      scene.style.clipPath = t < scanEnd ? 'inset(' + Math.max(0, edge) + 'px 0 0)' : 'none';
      if (t >= portalGone) {
        // Only the event ticket passes through the main portal. The header and
        // secondary content settle into their actual positions afterwards.
        const opacity = glide(phase(t,portalGone+120,homeArrival));
        for (const node of secondary) node.style.opacity = opacity;
        if (!navStarted && t >= navStart) {
          navStarted = true;
          document.body.classList.add('launch-reveal');
          window.IFMNotice?.show(nav,false,true);
        }
        const reveal = glide(phase(t, portalGone, homeArrival));
        background.style.opacity = 1 - reveal;
        // Keep the skip affordance visible and reachable until reveal() actually releases the UI.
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
      const t = Math.min(elapsed, end);
      const {cx, cy, r:radius, markSize:centerSize} = openingGeometry;
      if (dust && seal < 1) dust.draw(Math.max(0,now-started),seal,openingGeometry);
      else if (dust) {dust.remove();dust=null}
      const emerge = glide(phase(seal,.845,.995));
      // The mark leaves its original center only once, straight to the live header.
      const travel = glide(phase(t, travelStart, floorArrival));
      logo.style.opacity = emerge;
      particles.positionMark(logo, mix(cx, dock ? dock.x - bounds.left : cx, travel),
        mix(cy, dock ? dock.y - bounds.top : cy, travel),
        mix(centerSize, dock?.size ?? 52, travel), centerSize);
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
      const tilt = glide(phase(t, travelStart, 910));
      const descent = glide(phase(t, 455, floorArrival));
      const scan = glide(phase(t, floorArrival, scanEnd));
      const ringY = mix(mix(cy, floor, descent), ceiling, scan);
      const rx = mix(radius, scanRadius, tilt);
      const ry = mix(radius, scanRim, tilt);
      // Match the loading arc's speed at the seam, then bring it to rest at closure.
      const sealVelocity = Math.min(2*(1-sealFrom),(.94 - sealFrom) * sealDuration / loadingDecay);
      const opening = seal > 0
        ? mix(sealFrom, 1, seal * seal * (3 - 2 * seal)) + sealVelocity * seal * (1 - seal) ** 2
        : loadingArc(now);
      const closing = glide(phase(t, scanEnd, portalGone));
      const progress = opening * (1 - closing);
      const fade = 1 - glide(phase(t, scanEnd + 90, portalGone));
      const small = glide(phase(t, floorArrival, floorArrival+580));

      if (!guestFrame && distant && t >= floorArrival) revealHome(t, ringY + rimEdge, distant);
      if (ending) return;
      if (small > 0) particles.launchDock(logo, small);
      particles.portal(progress > 0 ? {
        ...openingGeometry, cy:ringY, r:rx, aspect:ry / rx, progress,
        opacity:Math.min(1, opening * 5) * fade
      } : null, now);
      guestFrame?.(t,{cy:ringY,rx,ry});
      if (elapsed >= (guestFrame ? portalGone : end)) { finish(); return; }
      frame = requestAnimationFrame(tick);
    }

    function skipNow() {
      focusSkip = document.activeElement === skip;
      finish();
    }

    async function ready() {
      if (appReady) return;
      appReady = true;
      if (ending) { reveal(); return; }
      // App data is ready: skipping must not wait for fonts or image decoding.
      skip.hidden = false;
      skip.addEventListener('click',skipNow);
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
      // On a warm launch the grains can finish appearing as they begin to gather.
      sealStart = Math.max(started + 360, performance.now());
      sealFrom = loadingArc(sealStart);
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
