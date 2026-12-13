(() => {
  const canvas = document.querySelector('#ifm-particles');
  const foreground = canvas?.getContext('2d');
  if (!foreground) return;
  let ctx = foreground;
  const { parentNode: canvasParent, nextSibling: canvasNext } = canvas;
  let launchStage = null;

  const colors = ['#d5ff82', '#ffe6aa', '#d293ff'];
  const tau = 2 * Math.PI;
  const ignition = { startAngle:-2 * Math.PI / 3, arcs:2, density:.68 };
  const rimStops = [[0,'#a6fa49'],[.23,'#dcff8a'],[.46,'#fff1a6'],[.60,'#fff0d3'],[.79,'#e2b4ff'],[1,'#b575ff']];
  const coreStops = [[0,'#e9ffae'],[.48,'#fff2c2'],[.56,'#fff5e2'],[1,'#f4dcff']];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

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
  const portalSeeds = makeSeeds(680);
  const guideSeeds = makeSeeds(38);
  const alphaBands = 6;
  const batchCount = colors.length * alphaBands;
  let portal, guide, bursts = [];
  let dockMark, dockLayer, dockVisible = false, dockActive = false;
  let launchLayer, launchProgress = 0;
  let foregroundDirty = true;
  let frame = 0, lastDraw = 0, width = 1, height = 1;
  let canvasLeft = 0, canvasTop = 0;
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

  function angleAt(u, start, progress, arcs) {
    const arc = Math.min(arcs - 1, Math.floor(u * arcs));
    return start + (arc + (u * arcs - arc) * progress) * tau / arcs;
  }

  function introGeometry(width, height) {
    const r = Math.min(width * .345, height * .30, 183);
    return { ...ignition, cx:width / 2, cy:height / 2, r, markSize:r * 1.72 };
  }

  function positionMark(mark, x, y, size, baseSize) {
    // Rasterize at the largest displayed size so the animation only scales down.
    const width = Math.round(baseSize * 100) / 100;
    if (parseFloat(mark.style.width) !== width) mark.style.width = width + 'px';
    mark.style.transform = `translate3d(${x - size / 2}px,${y - size / 2}px,0) scale(${size / width})`;
  }

  function guideColors(light, core) {
    [light, core].forEach((gradient, i) => {
      if (!gradient) return;
      const stops = i ? coreStops : rimStops;
      gradient.replaceChildren(...stops.map(([offset, color]) => {
        const stop = document.createElementNS(gradient.namespaceURI, 'stop');
        stop.setAttribute('offset', offset);
        stop.setAttribute('stop-color', color);
        return stop;
      }));
    });
  }

  function drawRim(x, y, radius, progress, opacity, start, trace, morph, aspect, arcs) {
    const from = trace?.[0], to = trace?.at(-1);
    const drift = morph * morph;
    function wash(stops, tilt) {
      const gradient = ctx.createLinearGradient(
        mix(x - radius, from?.[0] ?? x, drift), mix(y + radius * tilt, from?.[1] ?? y, drift),
        mix(x + radius, to?.[0] ?? x, drift), mix(y - radius * tilt, to?.[1] ?? y, drift));
      for (const [offset,color] of stops) gradient.addColorStop(offset,color);
      return gradient;
    }
    ctx.strokeStyle = wash(rimStops, .22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (trace) {
      ctx.moveTo(...from);
      for (let i = 1; i < trace.length; i++) ctx.lineTo(...trace[i]);
    } else {
      for (let arc = 0; arc < arcs; arc++) {
        const from = start + arc * tau / arcs;
        ctx.moveTo(x + Math.cos(from) * radius, y + Math.sin(from) * radius * aspect);
        ctx.ellipse(x, y, radius, radius * aspect, 0, from, from + progress * tau / arcs);
      }
    }
    const scale = Math.min(1.3, Math.max(.52, radius / 76));
    for (const [weight, alpha] of [[19, .065], [11, .15], [5, .31]]) {
      ctx.lineWidth = weight * scale * (1 - .45 * morph);
      ctx.globalAlpha = opacity * alpha;
      ctx.stroke();
    }
    ctx.strokeStyle = wash(coreStops, 0);
    ctx.lineWidth = 1.95 * scale * (1 - .45 * morph);
    ctx.globalAlpha = opacity;
    ctx.stroke();
  }

  function drawWisps(x, y, radius, progress, opacity, time, start, seeds, aspect, arcs) {
    const strands = Math.max(14, Math.min(45, Math.round(radius * .36)));
    const spreadY = Math.sqrt(aspect);
    ctx.lineWidth = Math.min(1.55, .43 + radius * .007);
    const threads = Array.from({length:colors.length * 3}, () => new Path2D());
    for (let i = 0; i < strands; i++) {
      const seed = seeds[i];
      const angle = angleAt(seed.angle, start, progress, arcs);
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
        const sx = x + Math.cos(bearing) * distance;
        const sy = y + Math.sin(bearing) * (radius * aspect + (distance - radius) * spreadY);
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

  function drawHalo({cx: x, cy: y, r: radius, progress = 1, opacity = 1, startAngle = -.9, trace, morph = 0, aspect = 1, arcs = 1}, seeds, count, time) {
    if (opacity < .003 || progress <= 0) return;
    drawRim(x, y, radius, progress, opacity, startAngle, trace, morph, aspect, arcs);
    if (morph < .28) drawWisps(x, y, radius, progress, opacity * (1 - morph / .28), time, startAngle, seeds, aspect, arcs);
    const spreadY = Math.sqrt(aspect);
    const density = Math.ceil(count * (.12 + progress * .88));
    const scale = Math.min(1.42, Math.max(.72, radius / 42));
    const head = {}, trail = {};
    for (let i = 0; i < density; i++) {
      const particle = seeds[i];
      const age = (particle.phase + time / particle.life) % 1;
      const angle = angleAt(particle.angle, startAngle, progress, arcs) + age * .34 * progress;
      const nx = Math.cos(angle), ny = Math.sin(angle);
      const current = turbulence(nx * 2.4 + particle.phase, ny * 2.4, time * .63);
      const drift = radius * ((particle.reach - .4) * .083 + current * .057 + age * age * particle.reach * .31);
      const tailAngle = angle - (.02 + .17 * particle.reach * age) * progress;
      const distance = radius + drift;
      const tail = distance - Math.max(0, drift) * .46;
      const color = nx < -.28 ? 0 : nx > .28 ? 2 : 1;
      const glow = Math.sin(Math.PI * age) * opacity * (.71 + particle.reach * .29);
      if (trace) {
        const position = Math.min(1, particle.angle + age * .035);
        pointOnTrace(trace, position, head);
        pointOnTrace(trace, Math.max(0, position - (.016 + .034 * particle.reach)), trail);
        const dx = head.x - trail.x, dy = head.y - trail.y;
        const length = Math.hypot(dx, dy) || 1;
        const normalX = mix(nx, dy / length, morph);
        const normalY = mix(ny, -dx / length, morph);
        const spread = mix(drift, drift * .19, morph);
        drawSpark(head.x + normalX * spread, head.y + normalY * spread, trail.x + normalX * spread * .68,
          trail.y + normalY * spread * .68, particle.size * scale, color, glow);
      } else {
        drawSpark(x + nx * distance, y + ny * (radius * aspect + drift * spreadY),
          x + Math.cos(tailAngle) * tail, y + Math.sin(tailAngle) * (radius * aspect + (tail - radius) * spreadY),
          particle.size * scale, color, glow);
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
      guide.trace = Array.from({length:97}, (_, i) => {
        const {x, y} = guide.path.getPointAtLength(guide.length * i / 96);
        return [x, y];
      });
    }
    if (!guide.length) return;
    const head = {}, tail = {};
    for (const [i, particle] of guideSeeds.entries()) {
      const position = 1 - (1 - progress) ** 2.2 - i * .011;
      if (position < 0) break;
      const age = (particle.phase + progress * 2 / particle.life) % 1;
      pointOnTrace(guide.trace, position, head);
      pointOnTrace(guide.trace, Math.max(0, position - (3 + particle.reach * 8) / guide.length), tail);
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
  function activeDock() {
    return dockVisible && dockMark?.isConnected && !reduced.matches &&
      (dockMark.id === 'install-badge' || document.body.matches('.app-ready:not(.tab-moving,.sheet-open,.install-view)'));
  }
  function syncDock() {
    if (dockActive !== Boolean(activeDock())) {
      dockActive = Boolean(activeDock());
    }
    dockMark?.classList.toggle('has-live-portal', Boolean(dockLayer) && !reduced.matches);
    if (dockLayer) dockLayer.canvas.hidden = reduced.matches;
    wake();
  }
  const observeDock = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    const observation = entries.find(entry => entry.target === dockMark);
    if (!observation) return;
    dockVisible = observation.isIntersecting;
    syncDock();
  }) : null;
  new MutationObserver(syncDock).observe(document.body, { attributes:true, attributeFilter:['class'] });

  function sizeDockLayer(layer, size) {
    const scale = Math.min(devicePixelRatio || 1, 2);
    if (layer.size === size && layer.scale === scale) return;
    layer.size = size;
    layer.scale = scale;
    layer.edge = size * 1.5;
    const pixels = Math.max(1, Math.round(layer.edge * scale));
    layer.canvas.width = layer.canvas.height = pixels;
    const pixelScale = pixels / layer.edge;
    layer.context.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  }

  function makeDockLayer(element, size) {
    const layer = document.createElement('canvas');
    layer.className = 'live-portal';
    layer.setAttribute('aria-hidden', 'true');
    const context = layer.getContext('2d');
    if (!context) return null;
    const surface = { canvas:layer, context };
    sizeDockLayer(surface, size);
    element.prepend(layer);
    return surface;
  }

  function drawDock(layer, progress, time) {
    if (!layer || progress <= 0) return;
    ctx = layer.context;
    const {edge, size} = layer;
    ctx.clearRect(0, 0, edge, edge);
    batches = Array(batchCount);
    drawHalo({ ...ignition, cx:edge / 2, cy:edge / 2, r:size * .41, progress }, portalSeeds,
      Math.min(360, Math.round(180 * Math.sqrt(size / 52))), time);
    flushSparks();
    ctx = foreground;
  }

  function draw(now, synchronous = false) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    if (!synchronous && lastDraw && now - lastDraw < 30) { wake(); return; }
    lastDraw = now;
    const time = now / 1000;
    const effects = portal || guide || bursts.length;
    if (foregroundDirty || effects) {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      if (!launchStage) ctx.translate(-canvasLeft, -canvasTop);
      batches = Array(batchCount);
      if (portal) drawHalo(portal, portalSeeds, Math.round(portalSeeds.length * (portal.density ?? 1)), time);
      if (guide) drawGuide(now);
      bursts = bursts.filter(source => now - source.started < 730);
      for (const source of bursts) drawBurst(source, now);
      flushSparks();
      ctx.restore();
      foregroundDirty = Boolean(effects);
    }
    drawDock(launchLayer, launchProgress, time);
    if (dockActive) drawDock(dockLayer, 1, time);
    if (!synchronous && (foregroundDirty || dockActive || launchLayer)) wake();
  }
  function measureOffset() {
    if (launchStage) return;
    const rect = canvas.getBoundingClientRect();
    canvasLeft = rect.left;
    canvasTop = rect.top;
  }

  function resize() {
    measureOffset();
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(520000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    syncDock();
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = lastDraw = 0;
    guide = null;
    bursts = [];
    ctx.clearRect(0, 0, width, height);
  }

  window.IFMParticles = {
    // A separate surface lets notices use the launch portal without taking over the logo.
    noticePainter(surface, width, height) {
      const context = surface.getContext('2d');
      if (!context) return;
      const scale = Math.min(2, devicePixelRatio || 1);
      surface.width = Math.ceil(width * scale);
      surface.height = Math.ceil(height * scale);
      context.setTransform(scale,0,0,scale,0,0);
      return (progress, radius, opacity, now, aspect) => {
        const previous = ctx, previousBatches = batches;
        ctx = context;
        batches = Array(batchCount);
        try {
          ctx.clearRect(0,0,width,height);
          ctx.save();
          ctx.translate(width/2,height/2);
          ctx.rotate(Math.PI/2);
          drawHalo({...ignition,cx:0,cy:0,r:radius,aspect,opacity,progress},
            portalSeeds,130,now/1000);
          flushSparks();
        } finally {
          ctx.restore();
          ctx = previous;
          batches = previousBatches;
        }
      };
    },
    introGeometry,
    positionMark,
    guideColors,
    launchStage(element) {
      if (launchStage !== element) {
        launchStage = element;
        if (element) element.append(canvas);
        else canvasParent.insertBefore(canvas, canvasNext);
        canvas.classList.toggle('launch-particles', Boolean(element));
      }
      resize();
    },
    portal(geometry, now) {
      const closed = portal && !geometry;
      portal = geometry;
      if (typeof now !== 'number') { wake(); return; }
      if (!closed && lastDraw && now - lastDraw < 15) return;
      cancelAnimationFrame(frame);
      draw(now, true);
    },
    launchDock(element, progress = 0, size = 52) {
      if (element && !launchLayer) launchLayer = makeDockLayer(element, size);
      else if (element && launchLayer) sizeDockLayer(launchLayer, size);
      if (!element) {
        launchLayer?.canvas.remove();
        launchLayer = null;
      }
      launchProgress = progress;
    },
    dock(element, adopt = false, size = 52) {
      if (dockMark === element) {
        if (dockLayer) sizeDockLayer(dockLayer, size);
        return;
      }
      dockMark?.classList.remove('has-live-portal');
      observeDock?.disconnect();
      dockMark = element;
      dockActive = false;
      dockVisible = Boolean(element);
      dockLayer = null;
      if (element) {
        dockLayer = adopt && launchLayer ? launchLayer : makeDockLayer(element, size);
        if (dockLayer) sizeDockLayer(dockLayer, size);
        observeDock?.observe(element);
      }
      if (adopt) launchLayer = null;
      syncDock();
    },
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
  window.addEventListener('resize', resize, { passive: true });
  window.visualViewport?.addEventListener('scroll', measureOffset, { passive:true });
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else wake(); });
  reduced.addEventListener?.('change', () => { syncDock(); if (reduced.matches) pause(); });
  resize();
})();
