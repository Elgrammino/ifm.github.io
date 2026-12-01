(() => {
  const canvas = document.querySelector('#ifm-particles');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const colors = ['#d5ff82', '#ffe6aa', '#d293ff'];
  const tau = 2 * Math.PI;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const body = document.body;
  const splash = document.querySelector('#splash');
  const installMark = document.querySelector('#install-mark');
  const tabPreview = document.querySelector('#tab-preview-page');
  const visitor = document.querySelector('#v');
  const scroller = document.querySelector('#app-scroll');

  // Perlin gradients keep the particles drifting through a continuous field.
  const sequence = Array.from({ length: 256 }, (_, index) => index);
  for (let i = sequence.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
  }
  const permutation = sequence.concat(sequence);
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const mix = (a, b, t) => a + (b - a) * t;
  function gradient(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }
  function turbulence(x, y, z) {
    const left = Math.floor(x), top = Math.floor(y), before = Math.floor(z);
    const X = left & 255, Y = top & 255, Z = before & 255;
    x -= left;
    y -= top;
    z -= before;
    const u = fade(x), v = fade(y), w = fade(z);
    const a = permutation[X] + Y, b = permutation[X + 1] + Y;
    const aa = permutation[a] + Z, ab = permutation[a + 1] + Z;
    const ba = permutation[b] + Z, bb = permutation[b + 1] + Z;
    return mix(
      mix(mix(gradient(permutation[aa], x, y, z), gradient(permutation[ba], x - 1, y, z), u),
          mix(gradient(permutation[ab], x, y - 1, z), gradient(permutation[bb], x - 1, y - 1, z), u), v),
      mix(mix(gradient(permutation[aa + 1], x, y, z - 1), gradient(permutation[ba + 1], x - 1, y, z - 1), u),
          mix(gradient(permutation[ab + 1], x, y - 1, z - 1), gradient(permutation[bb + 1], x - 1, y - 1, z - 1), u), v),
      w
    );
  }

  function makeSeeds(count) {
    return Array.from({ length: count }, (_, i) => ({
      angle: (i * .61803398875 + Math.random() * .013) % 1,
      life: .48 + Math.random() * 1.35,
      phase: Math.random(),
      reach: Math.random(),
      size: .56 + Math.random() * 1.03
    }));
  }
  const markSeeds = makeSeeds(430);
  const portalSeeds = makeSeeds(680);
  const guideSeeds = makeSeeds(38);
  const alphaBands = 6;
  const batchCount = colors.length * alphaBands;
  let mark, portal, guide, markProgress = 1, bursts = [];
  let frame = 0, lastDraw = 0, width = 1, height = 1;
  let batches = [];

  function drawSpark(x, y, tailX, tailY, size, color, opacity) {
    if (opacity < .03) return;
    const index = color * alphaBands + Math.min(alphaBands - 1, Math.floor(opacity * alphaBands));
    const batch = batches[index] ??= { trails: new Path2D(), dots: new Path2D() };
    batch.trails.moveTo(tailX, tailY);
    batch.trails.lineTo(x, y);
    const radius = size * .51;
    batch.dots.moveTo(x + radius, y);
    batch.dots.arc(x, y, radius, 0, tau);
  }

  function flushSparks() {
    for (let i = 0; i < batchCount; i++) {
      const batch = batches[i];
      if (!batch) continue;
      const color = colors[Math.floor(i / alphaBands)];
      const opacity = (i % alphaBands + .5) / alphaBands;
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = .75;
      ctx.globalAlpha = opacity * .49;
      ctx.stroke(batch.trails);
      ctx.globalAlpha = opacity;
      ctx.fill(batch.dots);
    }
  }

  function pointOnTrace(trace, u, result) {
    const index = u * (trace.length - 1);
    const start = Math.floor(index);
    const a = trace[start], b = trace[Math.min(start + 1, trace.length - 1)];
    result.x = mix(a[0], b[0], index - start);
    result.y = mix(a[1], b[1], index - start);
  }

  function drawRim(x, y, radius, progress, opacity, time, start, trace, morph) {
    const steps = Math.max(12, Math.round(radius * 2.8 * progress * (1 - .7 * morph)));
    const light = ctx.createLinearGradient(x - radius, y + radius * .22, x + radius, y - radius * .22);
    light.addColorStop(0, '#a6fa49');
    light.addColorStop(.23, '#dcff8a');
    light.addColorStop(.46, '#fff1a6');
    light.addColorStop(.60, '#fff0d3');
    light.addColorStop(.79, '#e2b4ff');
    light.addColorStop(1, '#b575ff');
    const hot = ctx.createLinearGradient(x - radius, y, x + radius, y);
    hot.addColorStop(0, '#e9ffae');
    hot.addColorStop(.48, '#fff2c2');
    hot.addColorStop(.56, '#fff5e2');
    hot.addColorStop(1, '#f4dcff');
    const a = {}, b = {};
    function point(u, jitter, result) {
      if (trace) {
        pointOnTrace(trace, u, result);
        return;
      }
      const angle = start + u * tau * progress;
      result.x = x + Math.cos(angle) * (radius + jitter);
      result.y = y + Math.sin(angle) * (radius + jitter);
    }
    ctx.strokeStyle = light;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < steps; i++) {
      const pulse = .94 + .05 * Math.sin(i * 2.61 + time * 13);
      const shimmer = Math.sin(i * .51 - time * 9) * Math.min(.42, radius * .01);
      point(i / steps, shimmer, a);
      point((i + pulse) / steps, shimmer, b);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    const scale = Math.min(1.3, Math.max(.52, radius / 76));
    for (const [weight, alpha] of [[19, .065], [11, .15], [5, .31]]) {
      ctx.lineWidth = weight * scale * (1 - .45 * morph);
      ctx.globalAlpha = opacity * alpha;
      ctx.stroke();
    }
    ctx.strokeStyle = hot;
    ctx.lineWidth = 1.95 * scale * (1 - .45 * morph);
    ctx.globalAlpha = opacity;
    ctx.stroke();
  }

  function drawWisps(x, y, radius, progress, opacity, time, start, seeds) {
    const strands = Math.max(14, Math.min(45, Math.round(radius * .36)));
    ctx.lineWidth = Math.min(1.55, .43 + radius * .007);
    const threads = Array.from({length:colors.length * 3}, () => new Path2D());
    for (let i = 0; i < strands; i++) {
      const seed = seeds[i];
      const angle = start + seed.angle * tau * progress;
      const life = (time / (seed.life * 2.1) + seed.phase) % 1;
      const spread = radius * (.12 + seed.reach * .34);
      const hue = Math.cos(angle) < -.28 ? 0 : Math.cos(angle) > .28 ? 2 : 1;
      const alpha = Math.min(2, Math.floor((.42 + seed.reach * .58) * Math.sin(life * Math.PI) * 3));
      const thread = threads[hue * 3 + alpha];
      let previousX, previousY;
      for (let j = 0; j <= 11; j++) {
        const p = j / 11;
        const twist = turbulence(i * .23, p * 2.5, time * .6);
        const bearing = angle + p * (.22 + seed.reach * .72) + twist * .65 * p;
        const distance = radius + spread * p * (.32 + Math.sin(Math.PI * p) * .64 + twist * .72);
        const sx = x + Math.cos(bearing) * distance, sy = y + Math.sin(bearing) * distance;
        if (j) thread.quadraticCurveTo(previousX, previousY, (previousX + sx) * .5, (previousY + sy) * .5);
        else thread.moveTo(sx, sy);
        previousX = sx;
        previousY = sy;
      }
      thread.lineTo(previousX, previousY);
    }
    for (const [i, thread] of threads.entries()) {
      ctx.strokeStyle = colors[Math.floor(i / 3)];
      ctx.globalAlpha = opacity * (.105 + i % 3 * .113);
      ctx.stroke(thread);
    }
  }

  function drawHalo({cx: x, cy: y, r: radius, progress = 1, opacity = 1, startAngle = -.9, trace, morph = 0}, seeds, count, time) {
    if (opacity < .003 || progress <= 0) return;
    drawRim(x, y, radius, progress, opacity, time, startAngle, trace, morph);
    if (morph < .72) drawWisps(x, y, radius, progress, opacity * (1 - morph / .72), time, startAngle, seeds);
    const density = Math.ceil(count * (.12 + progress * .88));
    const head = {}, trail = {};
    for (let i = 0; i < density; i++) {
      const particle = seeds[i];
      const age = (particle.phase + time / particle.life) % 1;
      const angle = startAngle + (particle.angle * tau + age * .34) * progress;
      const nx = Math.cos(angle), ny = Math.sin(angle);
      const current = turbulence(nx * 2.4 + particle.phase, ny * 2.4, time * .63);
      const drift = radius * ((particle.reach - .4) * .083 + current * .057 + age * age * particle.reach * .31);
      const tailAngle = angle - (.02 + .17 * particle.reach * age) * progress;
      const distance = radius + drift;
      const tail = distance - Math.max(0, drift) * .46;
      const color = nx < -.28 ? 0 : nx > .28 ? 2 : 1;
      const glow = Math.sin(Math.PI * age) * opacity * (.71 + particle.reach * .29);
      const scale = Math.min(1.42, Math.max(.72, radius / 42));
      if (trace) {
        const position = Math.min(1, particle.angle + age * .035);
        pointOnTrace(trace, position, head);
        pointOnTrace(trace, Math.max(0, position - (.016 + .034 * particle.reach)), trail);
        const spread = mix(drift, drift * .16, morph);
        drawSpark(head.x + nx * spread, head.y + ny * spread, trail.x + nx * spread * .68,
          trail.y + ny * spread * .68, particle.size * scale, color, glow);
      } else {
        drawSpark(x + nx * distance, y + ny * distance, x + Math.cos(tailAngle) * tail,
          y + Math.sin(tailAngle) * tail, particle.size * scale, color, glow);
      }
    }
  }

  function drawGuide(now) {
    const progress = (now - guide.started) / guide.duration;
    if (progress >= 1) { guide = null; return; }
    const pathData = guide.path.getAttribute('d');
    if (guide.pathData !== pathData) {
      guide.pathData = pathData;
      guide.length = guide.path.getTotalLength();
    }
    if (!guide.length) return;
    for (const [i, particle] of guideSeeds.entries()) {
      const position = 1 - (1 - progress) ** 2.2 - i * .011;
      if (position < 0) break;
      const age = (particle.phase + progress * 2 / particle.life) % 1;
      const head = guide.path.getPointAtLength(position * guide.length);
      const tail = guide.path.getPointAtLength(Math.max(0, position * guide.length - 3 - particle.reach * 8));
      const drift = turbulence(position * 5, i * .13, progress * 3) * (4 + 14 * age);
      const glow = Math.sin(Math.PI * progress) * Math.sin(Math.PI * age);
      drawSpark(head.x + drift, head.y, tail.x + drift * .72, tail.y, particle.size + .5, i % 3, glow);
    }
  }

  function drawBurst(source, now) {
    for (const [i, particle] of source.points.entries()) {
      const age = (now - source.started) / (570 + particle.reach * 160);
      if (age >= 1) continue;
      const angle = i * tau / source.points.length + particle.phase * .48;
      const nx = Math.cos(angle), ny = Math.sin(angle);
      const drift = turbulence(nx * 2, ny * 2, age * 2.4) * age * 10;
      const distance = (1 - (1 - age) ** 2) * (24 + particle.reach * 33);
      const trail = Math.max(0, distance - 3 - particle.reach * 9);
      drawSpark(source.x + nx * distance - ny * drift, source.y + ny * distance + nx * drift,
        source.x + nx * trail - ny * drift, source.y + ny * trail + nx * drift,
        .65 + particle.size, i % 3, (1 - age) * Math.min(1, age * 9));
    }
  }

  function wake() {
    if (!frame && !document.hidden && !reduced.matches) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    if (lastDraw && now - lastDraw < 30) { wake(); return; }
    lastDraw = now;
    ctx.clearRect(0, 0, width, height);
    const canvasRect = canvas.getBoundingClientRect();
    ctx.save();
    ctx.translate(-canvasRect.left, -canvasRect.top);
    batches = Array(batchCount);
    const time = now / 1000;
    const rect = mark?.getBoundingClientRect();
    const bounds = mark?.closest('#app-scroll,#tab-preview')?.getBoundingClientRect() || canvasRect;
    const visibleMark = rect && rect.width && rect.bottom > bounds.top && rect.top < bounds.bottom
      && rect.right > bounds.left && rect.left < bounds.right;
    if (portal) drawHalo(portal, portalSeeds, portalSeeds.length, time);
    if (visibleMark) {
      const radius = Math.min(rect.width, rect.height) * .418;
      const progress = mark === installMark ? markProgress : 1;
      drawHalo({
        cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, r: radius, progress,
        opacity: Number(mark.style.opacity || 1) * Math.min(1, progress * 3)
      }, markSeeds, Math.min(markSeeds.length, Math.round(radius * 5.2)), time);
    }
    if (guide) drawGuide(now);
    bursts = bursts.filter(source => now - source.started < 730);
    for (const source of bursts) drawBurst(source, now);
    flushSparks();
    ctx.restore();
    if (visibleMark || portal || guide || bursts.length) wake();
  }

  function selectMark() {
    mark = body.classList.contains('install-view') ? installMark
      : body.classList.contains('sheet-open') ? null
      : body.classList.contains('loading') && !body.classList.contains('installed') ? splash.querySelector('img')
      : visitor.querySelector('.hero img') || tabPreview?.querySelector('.hero img');
    wake();
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(520000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    wake();
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = lastDraw = 0;
    guide = null;
    bursts = [];
    ctx.clearRect(0, 0, width, height);
  }

  window.IFMParticles = {
    portal(geometry, corner = 1) { portal = geometry; markProgress = corner; wake(); },
    guide(path, duration) {
      guide = path && { path, duration, started: performance.now() };
      wake();
    },
    burst(x, y) {
      if (reduced.matches || document.hidden) return;
      bursts = [...bursts.slice(-2), { x, y, points: makeSeeds(12), started: performance.now() }];
      wake();
    }
  };
  const observer = new MutationObserver(selectMark);
  observer.observe(body, { attributes: true, attributeFilter: ['class'] });
  observer.observe(visitor, { childList: true });
  if(tabPreview)observer.observe(tabPreview, { childList: true });
  scroller.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', selectMark);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else selectMark(); });
  reduced.addEventListener?.('change', () => { if (reduced.matches) pause(); else selectMark(); });
  resize();
  selectMark();
})();
