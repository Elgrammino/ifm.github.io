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
    uniform bool detail;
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
    void main() {
      vec2 uv=gl_FragCoord.xy/resolution;
      float t=seconds;
      vec2 limeCenter=vec2(.035+sin(t*.16)*.077,.45);
      vec2 violetCenter=vec2(.965+sin(t*.19+1.)*.083,.32);
      if(detail) {
        uv=mix(origin,uv,.68);
        limeCenter=origin+vec2(-.18+sin(t*.16)*.077,.10);
        violetCenter=origin+vec2(.18+sin(t*.19+1.)*.083,-.08);
      }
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
      pixel=detail
        ? vec4(mix(vec3(.12,.09,.18),color,.66),.92*smoothstep(.012,.29,total))
        : vec4(min(mix(base,color,opacity),ceiling),1.);
    }`;

  function makeRenderer(target, detail = false) {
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
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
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
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'detail'), Number(detail));
    return {
      resize() {
        const width = Math.max(1, target.clientWidth);
        const height = Math.max(1, target.clientHeight);
        // Broad gradients need fewer pixels than the text and SVG above them.
        const scale = Math.min(.62, Math.sqrt(105000 / (width * height)));
        target.width = Math.max(1, Math.round(width * scale));
        target.height = Math.max(1, Math.round(height * scale));
        gl.viewport(0, 0, target.width, target.height);
        gl.uniform2f(resolution, target.width, target.height);
      },
      draw(time, x = .5, y = .5) {
        gl.uniform1f(seconds, time);
        gl.uniform2f(origin, x, y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  let renderer, unavailable = false, frame = 0, last = 0, elapsed = 0;
  let transition, transitionLayer, transitionField, transitionCanvas, transitionRenderer, transitionFrame = 0;
  let triedTransitionRenderer = false;

  function stopTransition() {
    cancelAnimationFrame(transitionFrame);
    transitionFrame = 0;
    transition?.outgoing?.remove();
    transition = null;
    if (transitionLayer) {
      transitionLayer.hidden = true;
      transitionLayer.classList.remove('leaving');
    }
    document.body.classList.remove('sheet-mist-gathering');
  }

  function tickTransition(now) {
    const state = transition;
    const time = Math.max(0, now - state.started);
    if (time >= state.duration) { stopTransition(); return; }
    const expansion = Math.min(1, time / state.gather);
    const fill = 1 - (1 - expansion) ** 2;
    const fade = Math.max(0, (time - state.fadeAt) / (state.duration - state.fadeAt));
    transitionLayer.style.opacity = Math.min(1, time / 320) * (1 - fade * fade * (3 - 2 * fade));
    const radius = state.reach * (.09 + 1.28 * fill);
    transitionLayer.style.setProperty('--sheet-mist-radius', radius + 'px');
    transitionLayer.style.setProperty('--sheet-mist-core', radius * .55 + 'px');
    if (time >= 455) document.body.classList.remove('sheet-mist-gathering');
    if (state.outgoing) {
      state.outgoing.style.opacity = 1 - Math.min(1, Math.max(0, (time - 490) / 610));
    }
    if (transitionRenderer && now - state.last >= 33) {
      transitionRenderer.draw(state.seed + time / 460, state.x, 1 - state.y);
      state.last = now;
    }
    transitionFrame = requestAnimationFrame(tickTransition);
  }

  function startTransition({ x, y, phase, outgoing }) {
    if (reduced.matches || document.hidden) { outgoing?.remove(); return false; }
    stopTransition();
    if (!transitionLayer) {
      transitionLayer = document.createElement('div');
      transitionLayer.className = 'sheet-mist-layer';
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
    const opening = phase === 'in';
    if (opening) document.body.classList.add('sheet-mist-gathering');
    transitionLayer.classList.toggle('leaving', !opening);
    transitionLayer.style.opacity = 0;
    transitionLayer.hidden = false;
    if (!triedTransitionRenderer) {
      triedTransitionRenderer = true;
      try { transitionRenderer = makeRenderer(transitionCanvas, true); } catch { transitionRenderer = null; }
      transitionField.classList.toggle('is-rendering', Boolean(transitionRenderer));
    }
    const bounds = transitionLayer.getBoundingClientRect();
    x = Math.max(0, Math.min(bounds.width, x - bounds.left));
    y = Math.max(0, Math.min(bounds.height, y - bounds.top));
    transitionLayer.style.setProperty('--sheet-mist-x', x + 'px');
    transitionLayer.style.setProperty('--sheet-mist-y', y + 'px');
    transition = {
      outgoing, x:x / bounds.width, y:y / bounds.height,
      reach:Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y)),
      started:performance.now(), seed:elapsed, last:-Infinity,
      gather:opening?580:290, fadeAt:opening?640:350, duration:opening?1680:980
    };
    transitionRenderer?.resize();
    cancelAnimationFrame(transitionFrame);
    transitionFrame = requestAnimationFrame(tickTransition);
    return true;
  }
  window.IFMMist = { startTransition, stopTransition };
  function pause() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (transition || document.body.matches('.loading:not(.install-view),.tab-moving,.sheet-moving')) { last = now; return; }
    const interval = install?.classList.contains('install-acting') ? 76 : install ? 31 : 42;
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
    if (transition) stopTransition();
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
  window.addEventListener('pagehide', stopTransition);
  window.addEventListener('pageshow', sync);
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopTransition(); sync(); });
  reduced.addEventListener?.('change', () => { if (reduced.matches) stopTransition(); sync(); });
  sync();
})();
