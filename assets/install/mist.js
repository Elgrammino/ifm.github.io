(() => {
  const canvas = document.querySelector('#ifm-mist');
  if (!canvas) return;

  const layer = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const install = document.querySelector('#install:not([hidden])');
  const vertexSource = `#version 300 es
    const vec2 corners[3] = vec2[3](vec2(-1.,-1.), vec2(3.,-1.), vec2(-1.,3.));
    void main() { gl_Position=vec4(corners[gl_VertexID],0.,1.); }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    uniform vec2 resolution;
    uniform float seconds;
    uniform float focus;
    uniform float spread;
    uniform vec2 origin;
    out vec4 pixel;

    float hash(vec2 p) {
      p=fract(p*vec2(.3183099,.3678794))*23.7;
      return fract(p.x*p.y*(p.x+p.y));
    }
    float noise(vec2 p) {
      vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
    }
    float cloud(vec2 p) {
      float sum=0., weight=.53;
      for(int i=0; i<4; i++) {
        sum+=weight*noise(p);
        p=mat2(1.62,1.16,-1.16,1.62)*p+1.7;
        weight*=.49;
      }
      return sum;
    }
    float plume(vec2 uv, vec2 center, float direction, float t) {
      vec2 delta=uv-center;
      float mask=1.-smoothstep(.13,1.,length(delta*vec2(1.38,1.57)));
      vec2 flow=delta*vec2(4.1,4.7);
      float curl=cloud(flow*.71+vec2(direction*t*.075,t*.09));
      flow+=vec2(direction*curl*1.7, curl*1.25);
      float fold=cloud(flow-vec2(direction*t*.12,t*.14));
      float detail=cloud(flow*1.42+vec2(fold*1.9,fold*1.3-t*.11));
      return mask*smoothstep(.29,.77,mix(fold,detail,.53));
    }
    #ifdef PORTRAIT
    uniform sampler2D artwork;
    void main() {
      vec2 uv=gl_FragCoord.xy/resolution;
      float t=seconds;
      vec2 p=uv*3.4;
      float curl=cloud(p+vec2(.11*t,-.17*t));
      float eddy=cloud(p.yx+vec2(.19*t,-.09*t)+curl*1.35);
      vec2 flow=vec2(curl,eddy)-.5;
      vec2 drift=vec2(.014*sin(t*.71),.012*cos(t*.54));
      // Deform the whole IFM artwork, leaving the foreground type and photo untouched.
      vec2 st=(uv-.5)*.928+.5+flow*.108+drift;
      vec3 ink=texture(artwork,st).rgb;
      float vapor=cloud(p*1.45+flow*2.35-vec2(0.,t*.27));
      vec3 tint=mix(vec3(.32,.68,.14),vec3(.50,.19,.82),smoothstep(.26,.74,uv.x+flow.x*.32));
      vec3 lit=ink*(.87+.34*eddy)+tint*smoothstep(.35,.8,vapor)*.22;
      vec4 veil=mix(vec4(.094,.047,.165,.66),vec4(.067,.043,.094,.43),uv.y);
      pixel=vec4(mix(lit,veil.rgb,veil.a),1.);
    }
    #else
    void main() {
      vec2 surface=gl_FragCoord.xy/resolution;
      vec2 uv=surface;
      float t=seconds;
      vec2 limeCenter=vec2(.035+sin(t*.16)*.077,.45);
      vec2 violetCenter=vec2(.965+sin(t*.19+1.)*.083,.32);
      uv=mix(uv,mix(origin,uv,.68),focus);
      limeCenter=mix(limeCenter,origin+vec2(-.18+sin(t*.16)*.077,.10),focus);
      violetCenter=mix(violetCenter,origin+vec2(.18+sin(t*.19+1.)*.083,-.08),focus);
      float lime=plume(uv,limeCenter,1.,t+3.)*.57;
      float violet=plume(uv,violetCenter,-1.,t+28.)*.66;
      float total=lime+violet;
      vec3 color=(lime*vec3(.40,.72,.15)+violet*vec3(.53,.22,.85))/max(total,.001);
      float shade=mix(1.,.46,smoothstep(.55,.94,uv.y));
      float density=max(0.,total*shade);
      float opacity=density/(1.+1.3*density);
      // Bake the dark base into the pixel so the GPU canvas never supplies a bright transparent color.
      const vec3 base=vec3(5.,4.,7.)/255.;
      const vec3 ceiling=vec3(44.,55.,71.)/255.;
      vec3 ambient=min(mix(base,color,opacity),ceiling);
      if(spread < 0.) {
        pixel=vec4(ambient,1.);
        return;
      }

      // The soft front moves through the same dark fog as the resting backdrop.
      // A low-frequency fold breaks up the edge without a separate glow pass.
      vec3 resting=mix(vec3(8.,6.,12.)/255.,ambient,.64);
      if(spread >= 1.) {
        pixel=vec4(resting,1.);
        return;
      }
      vec2 aspect=resolution/max(resolution.x,resolution.y);
      float reach=length(max(origin,1.-origin)*aspect);
      float distance=length((surface-origin)*aspect)/max(reach,.001);
      float curl=noise(surface*vec2(6.,8.)+vec2(t*.35,-t*.27));
      float fold=(curl-.5)*.18;
      float edge=distance+fold-mix(.035,1.24,spread);
      float coverage=1.-smoothstep(-.10,.085,edge);
      float front=smoothstep(-.26,-.12,edge)*(1.-smoothstep(-.06,.08,edge));
      vec3 tint=mix(vec3(.060,.049,.093),color,.32);
      vec3 vapor=min(mix(resting,tint,front*(.55+.33*curl)),ceiling);
      float alpha=coverage*smoothstep(0.,.11,spread)*mix(.79,1.,smoothstep(.60,1.,spread));
      pixel=vec4(vapor,alpha);
    }
    #endif
    `;

  function makeRenderer(target, detail = false, art = null) {
    const gl = target.getContext('webgl2', {
      alpha: detail, premultipliedAlpha: false, antialias: false,
      depth: false, stencil: false, powerPreference: 'low-power'
    });
    if (!gl) return null;

    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
      gl.deleteShader(shader);
      return null;
    }

    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, art ?
      fragmentSource.replace('#version 300 es','#version 300 es\n#define PORTRAIT') : fragmentSource);
    const program = gl.createProgram();
    if (program && vertex && fragment) {
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
    }
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (program) gl.deleteProgram(program);
      return null;
    }

    const resolution = gl.getUniformLocation(program, 'resolution');
    const seconds = gl.getUniformLocation(program, 'seconds');
    const origin = gl.getUniformLocation(program, 'origin');
    const focus = gl.getUniformLocation(program, 'focus');
    const spread = gl.getUniformLocation(program, 'spread');
    gl.useProgram(program);
    if(art) {
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    return {
      resize() {
        const width = Math.max(1, target.clientWidth);
        const height = Math.max(1, target.clientHeight);
        // Broad gradients need fewer pixels than the text and SVG above them.
        const scale = Math.min(.62, Math.sqrt((detail ? 78000 : 105000) / (width * height)));
        const drawWidth = Math.max(1, Math.round(width * scale));
        const drawHeight = Math.max(1, Math.round(height * scale));
        if (target.width !== drawWidth) target.width = drawWidth;
        if (target.height !== drawHeight) target.height = drawHeight;
        gl.viewport(0, 0, target.width, target.height);
        gl.uniform2f(resolution, target.width, target.height);
      },
      draw(time, x = .5, y = .5, focusAmount = 0, spreadAmount = -1, size = 0) {
        if(size) {
          gl.viewport(0,0,size,size);
          gl.uniform2f(resolution,size,size);
        }
        gl.uniform1f(seconds, time);
        gl.uniform2f(origin, x, y);
        gl.uniform1f(focus, focusAmount);
        gl.uniform1f(spread, spreadAmount);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  let renderer, unavailable = false, frame = 0, last = 0, elapsed = 0;
  let transition, transitionLayer, transitionField, transitionCanvas, transitionRenderer, transitionFrame = 0;
  let triedTransitionRenderer = false, warmPending = false;
  let detailScrollUntil = 0;
  document.getElementById('sh')?.addEventListener('scroll', () => {
    detailScrollUntil = performance.now() + 150;
  }, {passive:true});
  // Share the shader output with the moving copy. No second WebGL pass.
  const mirrors=new WeakMap();
  function followPortrait(detail,copy,origin,returning) {
    const target=detail.querySelector('canvas.portrait-haze');
    const mirror=copy.querySelector('canvas.portrait-haze');
    const tile=origin.querySelector('canvas.portrait-haze');
    if(!target || !mirror || !tile || reduced.matches)return;
    mirror.width=target.width;
    mirror.height=target.height;
    const ctx=mirror.getContext('2d');
    if(!ctx)return;
    const initial=returning?target:tile;
    if(initial.hasAttribute('data-live')){
      ctx.drawImage(initial,0,0,mirror.width,mirror.height);
      mirror.setAttribute('data-live','');
      // A quick tap can interrupt the catalogue's initial crossfade.
      const opacity=Number(getComputedStyle(initial).opacity);
      if(opacity<1)mirror.animate([{opacity},{opacity:1}],{
        duration:Math.max(120,600*(1-opacity)),easing:'ease-out'
      });
    }else mirror.removeAttribute('data-live');
    mirrors.set(target,{mirror,ctx});
    return ()=>{
      mirrors.delete(target);
      if(returning && tile.isConnected && mirror.hasAttribute('data-live')){
        tile.getContext('2d')?.drawImage(mirror,0,0,tile.width,tile.height);
        tile.setAttribute('data-live','');
      }
    };
  }
  function watchPortraits() {
    const view=document.getElementById('v'), sheet=document.getElementById('sh');
    if(!view || !sheet || install || !window.IntersectionObserver)return;
    const source=document.createElement('canvas'), art=new Image();
    const visible=new Set(), states=new Map(), phases=new Map();
    let painter, job=0, failed=false, paintedAt=-Infinity;
    source.width=source.height=240;
    function wake() {
      if(!job && visible.size && !document.hidden && !reduced.matches && !failed)
        job=requestAnimationFrame(paint);
    }
    function paint(now) {
      job=0;
      if(document.hidden || reduced.matches || !visible.size || failed)return;
      if(!art.src){art.src='assets/participants/ifm-background.webp';return}
      if(!art.naturalWidth)return;
      wake();
      const body=document.body;
      if(now-paintedAt+1<1000/60)return;
      // Keep the dial alive during the introduction and the portrait during
      // its flight. A tab drag keeps the last image until the gesture settles.
      if(body.classList.contains('tab-dragging'))return;
      paintedAt=now;
      const inSheet=body.classList.contains('sheet-open');
      // Update the large artwork every frame. Alternate small tiles in two
      // batches, capped on large screens. Do not visit a requeued tile twice.
      let budget=Math.min(4,Math.ceil(visible.size/2)), remaining=visible.size;
      for(const node of visible) {
        if(!remaining--)break;
        const state=states.get(node);
        if(!state || state.inSheet!==inSheet)continue;
        if(state.cell && !state.cell.classList.contains('is-current'))continue;
        if(!painter) {
          try {painter=makeRenderer(source,false,art)} catch {painter=null}
          if(!painter){failed=true;return}
        }
        const size=node.width;
        // Keep a speaker's phase across catalogue, detail, and return.
        // Fade velocity in after a pause instead of catching up in one frame.
        const flow=state.flow;
        const dt=now-flow.last;
        // Slow frames are not pauses. Restart only on first paint or explicit resume.
        if(flow.started==null)flow.started=now;
        const ramp=Math.min(1,(now-flow.started)/520);
        flow.phase+=Math.min(.05,Math.max(0,dt)*.001)*flow.rate*ramp*ramp*(3-2*ramp);
        flow.last=now;
        painter.draw(flow.phase,.5,.5,0,-1,size);
        state.ctx.drawImage(source,0,source.height-size,size,size,0,0,size,size);
        if(!node.hasAttribute('data-live'))node.setAttribute('data-live','');
        const flight=mirrors.get(node);
        if(flight){
          const {mirror,ctx}=flight;
          ctx.drawImage(source,0,source.height-size,size,size,0,0,mirror.width,mirror.height);
          if(!mirror.hasAttribute('data-live'))mirror.setAttribute('data-live','');
        }
        visible.delete(node);
        visible.add(node);
        if(size>128 || !--budget)break;
      }
    }
    art.onload=wake;
    source.addEventListener('webglcontextlost',event=>{
      event.preventDefault();failed=true;painter=null;
    });
    source.addEventListener('webglcontextrestored',()=>{failed=false;wake()});
    const observer=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries) {
        if(isIntersecting && states.has(target) && target.isConnected)visible.add(target);
        else visible.delete(target);
      }
      wake();
    });
    function scan(root) {
      for(const node of states.keys())if(!node.isConnected){
        observer.unobserve(node);visible.delete(node);states.delete(node);
      }
      for(const node of root.querySelectorAll('canvas.portrait-haze')) {
        if(states.has(node))continue;
        const seed=Number(node.dataset.seed);
        const ctx=node.getContext('2d');
        if(!ctx)continue;
        let flow=phases.get(seed);
        if(!flow){
          flow={phase:(seed%997)*.113,rate:.86+((seed>>>12)%40)/100,last:0};
          if(phases.size>=96)phases.delete(phases.keys().next().value);
          phases.set(seed,flow);
        }
        states.set(node,{ctx,cell:node.closest('.speaker-cell'),inSheet:sheet.contains(node),flow});
        observer.observe(node);
      }
    }
    for(const root of [view,sheet]) {
      scan(root);
      new MutationObserver(records=>{
        if(records.some(r=>r.target===root || r.target.classList?.contains('speaker-deck')))scan(root);
      }).observe(root,{childList:true,subtree:true});
    }
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)for(const flow of phases.values())flow.started=null;
      else wake();
    });
    reduced.addEventListener?.('change',wake);
    window.addEventListener('pageshow',wake);
  }
  watchPortraits();
  const duration = 1560;
  const revealDelay = 470;
  const revealDuration = 820;
  const sweepDuration = 760;
  const sourceBlurDuration = 660;
  // The return mirrors the opacity curve rather than introducing a different ease.
  const revealEase = 'cubic-bezier(.22,.62,.35,1)';
  const returnEase = 'cubic-bezier(.65,0,.78,.38)';
  const ease = t => t * t * (3 - 2 * t);
  const unit = t => Math.max(0, Math.min(1, t));

  function releaseTransition(state) {
    state?.outgoing?.remove();
    state?.sourceBlur?.cancel();
  }

  function stopTransition() {
    cancelAnimationFrame(transitionFrame);
    transitionFrame = 0;
    releaseTransition(transition);
    transition = null;
    if (transitionLayer) {
      transitionLayer.hidden = true;
      transitionLayer.classList.remove('settled');
      if (transitionLayer.parentElement !== document.body) document.body.append(transitionLayer);
    }
    document.body.classList.remove('sheet-mist-gathering','sheet-has-mist');
  }

  function paintTransition(state, time) {
    // A nested return still has a detail page on the far side of the fade.
    if (state.phase === 'out' && state.keepOpen) time = Math.max(time, sweepDuration);
    const advance = unit(time / sweepDuration);
    state.spread = advance * .68 + ease(advance) * .32;
    state.focus = 1 - ease(unit((time - 430) / 650));
    if (!transitionRenderer) {
      transitionField.style.transform = 'scale(' + (.08 + .92 * state.spread) + ')';
      transitionLayer.style.opacity = ease(unit(time / 245));
    }
    if (state.outgoing) {
      state.outgoing.style.opacity = 1 - Math.min(1, Math.max(0, (time - 490) / 610));
    }
  }

  function settleBackground() {
    const sheet = document.getElementById('sh');
    if (!transition || sheet?.style.display !== 'block') { stopTransition(); return; }
    releaseTransition(transition);
    transition.outgoing = null;
    transition.sourceBlur = null;
    transition.phase = 'idle';
    transitionLayer.style.transform = '';
    transitionLayer.classList.add('settled');
    document.body.classList.remove('sheet-mist-gathering');
    paintTransition(transition, duration);
    sheet.prepend(transitionLayer);
  }

  function tickTransition(now) {
    const state = transition;
    if (!state) return;
    const age = Math.max(0, now - state.started);
    if (state.phase === 'idle' && !transitionRenderer) { transitionFrame = 0; return; }
    if (state.phase !== 'idle') {
      if (age >= state.length) {
        if (state.phase === 'in' || state.keepOpen) settleBackground();
        else stopTransition();
        if (!transition) return;
      } else {
        // The same spread, opacity and backing curve run in the opposite direction.
        const time = state.phase === 'out' ? state.startTime * (1 - age / state.length) : age;
        paintTransition(state, time);
        if (state.gathering && time >= sweepDuration) {
          state.gathering = false;
          document.body.classList.remove('sheet-mist-gathering');
        }
      }
    }
    const interval = state.phase === 'idle' ? 1000 / 30 : 1000 / 60;
    if (transitionRenderer && now - state.last + 1 >= interval &&
        (state.phase !== 'idle' || (now >= detailScrollUntil && !document.querySelector('#sh .speaker-deck[data-moving]')))) {
      const direction = state.phase === 'out' ? -1 : 1;
      state.flow += direction * Math.min(.09, Number.isFinite(state.last) ? (now - state.last) / 1000 : 0);
      drawTransition(state);
      state.last = now;
    }
    transitionFrame = requestAnimationFrame(tickTransition);
  }

  function prepareTransitionLayer() {
    if (!transitionLayer) {
      transitionLayer = document.createElement('div');
      transitionLayer.className = 'sheet-mist-layer';
      transitionLayer.hidden = true;
      transitionLayer.setAttribute('aria-hidden', 'true');
      transitionField = document.createElement('div');
      transitionField.className = 'sheet-mist-field ifm-atmosphere';
      transitionCanvas = document.createElement('canvas');
      transitionField.append(transitionCanvas);
      transitionLayer.append(transitionField);
      document.body.append(transitionLayer);
      transitionCanvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        transitionRenderer = null;
        transitionField.classList.remove('is-rendering');
      });
      transitionCanvas.addEventListener('webglcontextrestored', () => { triedTransitionRenderer = false; });
    }
    if (!triedTransitionRenderer) {
      triedTransitionRenderer = true;
      try { transitionRenderer = makeRenderer(transitionCanvas, true); } catch { transitionRenderer = null; }
      transitionField.classList.toggle('is-rendering', Boolean(transitionRenderer));
    }
  }

  function drawTransition(state) {
    transitionRenderer?.draw(state.flow, state.x, 1 - state.y, state.focus, state.spread);
  }

  function warm() {
    if (install || reduced.matches || triedTransitionRenderer || warmPending) return;
    warmPending = true;
    const prepare = () => {
      warmPending = false;
      if (!document.hidden && !reduced.matches && !transition && !triedTransitionRenderer) prepareTransitionLayer();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(prepare, { timeout:900 });
    else setTimeout(prepare, 160);
  }

  function startTransition({ x, y, phase, outgoing, source, instant = false, keepOpen = false, offset = 0, returnMs = 0 }) {
    if (document.hidden || (phase === 'out' && reduced.matches)) { outgoing?.remove(); return false; }
    const previous = transition;
    cancelAnimationFrame(transitionFrame);
    releaseTransition(previous);
    prepareTransitionLayer();
    const opening = phase === 'in';
    document.body.classList.add('sheet-has-mist');
    document.body.classList.toggle('sheet-mist-gathering', opening && !outgoing && !instant);
    transitionLayer.classList.remove('settled');
    transitionLayer.style.transform = '';
    transitionLayer.style.opacity = transitionRenderer ? 1 : 0;
    transitionField.style.transform = '';
    document.body.append(transitionLayer);
    transitionLayer.hidden = false;
    const bounds = transitionLayer.getBoundingClientRect();
    x = !opening && previous ? previous.x * bounds.width : Math.max(0, Math.min(bounds.width, x - bounds.left));
    y = !opening && previous ? previous.y * bounds.height : Math.max(0, Math.min(bounds.height, y - bounds.top));
    transitionLayer.style.setProperty('--sheet-mist-x', x + 'px');
    transitionLayer.style.setProperty('--sheet-mist-y', y + 'px');
    if (offset) transitionLayer.style.transform = 'translateX(' + offset + 'px)';
    transition = {
      length:returnMs || duration,
      startTime:returnMs ? Math.min(1050, previous?.phase === 'in' ? performance.now()-previous.started : duration) : duration,
      outgoing, source:opening ? source : previous?.source,
      phase, keepOpen:keepOpen || Boolean(outgoing), x:x / bounds.width, y:y / bounds.height,
      gathering:opening && !outgoing && !instant,
      started:performance.now(), flow:previous?.flow ?? elapsed, last:-Infinity
    };
    if (!instant && !returnMs && !reduced.matches && transition.source?.isConnected) {
      const filter = [
        {filter:'blur(0px)'}, {filter:'blur(2.5px)',offset:.28},
        {filter:'blur(2.5px)',offset:.74}, {filter:'blur(0px)'}
      ];
      transition.sourceBlur = transition.source.animate?.(opening ? filter : filter.map(frame=>({
        ...frame, offset:frame.offset === undefined ? undefined : 1 - frame.offset
      })).reverse(), {duration:sourceBlurDuration,delay:opening?0:duration-sourceBlurDuration,easing:'ease-in-out'});
    }
    transitionRenderer?.resize();
    if (instant || reduced.matches) settleBackground();
    else paintTransition(transition, opening ? 0 : transition.startTime);
    drawTransition(transition);
    if (!reduced.matches) transitionFrame = requestAnimationFrame(tickTransition);
    return true;
  }

  function dismissBackground() {
    if (transition?.phase !== 'out') stopTransition();
  }

  window.IFMMist = { followPortrait, startTransition, stopTransition, settleBackground, dismissBackground, warm,
    timings:{ duration, revealDelay, revealDuration, revealEase, returnEase } };
  function pause() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (transition || document.body.matches('.loading:not(.install-view),.tab-moving,.sheet-moving')) { last = now; return; }
    const interval = install?.classList.contains('install-acting') ? 76 : install ? 31 : 1000 / 30 - 1;
    if (last && now - last < interval) return;
    if (last) elapsed += Math.min(.09, (now - last) / 1000);
    last = now;
    renderer.draw(elapsed);
  }
  function sync() {
    pause();
    if (document.hidden || unavailable) return;
    if (!renderer) {
      try { renderer = makeRenderer(canvas); } catch { renderer = null; }
      if (!renderer) { unavailable = true; return; }
    }
    renderer.resize();
    renderer.draw(elapsed);
    layer.classList.add('is-rendering');
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    if (transition) {
      const width = transitionLayer.clientWidth, height = transitionLayer.clientHeight;
      const x = transition.x * width, y = transition.y * height;
      transitionLayer.style.setProperty('--sheet-mist-x', x + 'px');
      transitionLayer.style.setProperty('--sheet-mist-y', y + 'px');
      transitionRenderer?.resize();
      drawTransition(transition);
    }
    if (!renderer) return;
    renderer.resize();
    renderer.draw(elapsed);
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    pause();
    renderer = null;
    unavailable = true;
    layer.classList.remove('is-rendering');
  });
  canvas.addEventListener('webglcontextrestored', () => { unavailable = false; sync(); });
  window.addEventListener('pagehide', pause);
  function suspendTransition() {
    cancelAnimationFrame(transitionFrame);
    transitionFrame = 0;
    if (transition && transition.phase !== 'idle') settleBackground();
  }
  function resumeTransition() {
    if (transition && !document.hidden && !reduced.matches && !transitionFrame) {
      transition.last = -Infinity;
      transitionFrame = requestAnimationFrame(tickTransition);
    }
  }
  window.addEventListener('pagehide', suspendTransition);
  window.addEventListener('pageshow', sync);
  window.addEventListener('pageshow', resumeTransition);
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendTransition();
    else resumeTransition();
    sync();
  });
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) suspendTransition();
    else resumeTransition();
    sync();
  });
  sync();
  if(document.body.classList.contains('app-ready')) warm();
})();
