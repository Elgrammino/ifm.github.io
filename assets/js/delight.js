/* IFM — additive motion adapted from ifm-delight-v75.
   Existing gesture, day-picker, toast and portrait animations retain their owners. */
(() => {
  'use strict';
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.16,1,.3,1)';
  const held = new Map();
  const effects = new Set();
  const busy = () => reduced.matches || document.hidden ||
    body.matches('.loading,.install-view,.tab-moving,.sheet-moving');
  function play(element, frames, options) {
    const effect = element.animate(frames, options);
    effects.add(effect);
    const clear = () => effects.delete(effect);
    effect.finished.then(clear, clear);
    return effect;
  }
  function release(element, immediate = false) {
    const state = held.get(element);
    if (!state) return;
    held.delete(element);
    const value = getComputedStyle(element).scale;
    state.animation.cancel();
    if (!immediate && element.isConnected && !busy()) {
      play(element, [{scale:value === 'none' ? '1' : value},{scale:'1'}],
        {duration:220,easing:ease});
    }
  }
  document.addEventListener('pointerdown', event => {
    if (busy() || !event.isPrimary || event.button > 0) return;
    // Buttons/cards already have press feedback in IFM. Only fill the gaps.
    const element = event.target.closest?.('#v a[href],#v summary,#sh a[href],#sh summary');
    if (!element || element.closest('#tab-preview,[inert],[data-no-press]')) return;
    release(element,true);
    const animation = play(element,[{scale:'1'},{scale:'.978'}],
      {duration:130,easing:ease,fill:'forwards'});
    held.set(element,{animation,id:event.pointerId,x:event.clientX,y:event.clientY});
  },{capture:true,passive:true});
  document.addEventListener('pointermove',event=>{
    for (const [element,state] of held) {
      if (state.id === event.pointerId && Math.hypot(event.clientX-state.x,event.clientY-state.y)>9) release(element,true);
    }
  },{capture:true,passive:true});
  for (const type of ['pointerup','pointercancel']) document.addEventListener(type,event=>{
    for (const [element,state] of held) {
      if (state.id === event.pointerId) release(element,type==='pointercancel');
    }
  },{capture:true,passive:true});
  function cancelAll() {
    for (const element of held.keys()) release(element,true);
    for (const effect of effects) effect.cancel();
    effects.clear();
  }
  window.addEventListener('blur',cancelAll);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAll();});
  reduced.addEventListener('change',cancelAll);
  new MutationObserver(()=>{
    if(body.matches('.tab-moving,.sheet-moving'))cancelAll();
  }).observe(body,{attributes:true,attributeFilter:['class']});

  const portals = new Map();
  function stopNotice(el) {
    const state = portals.get(el);
    if (!state) return;
    portals.delete(el);
    cancelAnimationFrame(state.frame);
    state.animation.cancel();
    state.canvas?.remove();
  }
  function stopNotices() {
    for (const el of portals.keys()) stopNotice(el);
  }
  function showNotice(el, compact = false, navigation = false) {
    stopNotice(el);
    if (!el?.animate || document.hidden || !el.isConnected) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (reduced.matches || !window.IFMParticles?.noticePainter) {
      el.animate([{opacity:0},{opacity:1}],{duration:100});
      return;
    }
    const duration = compact ? 640 : 890;
    const canvas = document.createElement('canvas');
    // The active tab's raised curve extends above the bar's layout box.
    const extra = navigation ? 27 : 0;
    const radius = Math.max(19,(rect.height+extra)*.515);
    const startRadius = Math.min(24,radius*.9);
    const side = Math.ceil(radius*3+12);
    const draw = IFMParticles.noticePainter(canvas,side,side);
    if (!draw) return;
    canvas.className = 'notice-portal';
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style,{
      width:side+'px',height:side+'px',left:(rect.left-side/2)+'px',
      top:(rect.top+(rect.height-extra)/2-side/2)+'px'
    });
    body.append(canvas);
    // Keep the text at rest. The moving rim is the right edge of the reveal.
    const sweep = 'cubic-bezier(.36,.03,.22,1)';
    const shut = navigation ? 'inset(-27px 100% 0 0)' : 'inset(0 100% 0 0 round 14px)';
    const open = navigation ? 'inset(-27px 0% 0 0)' : 'inset(0 0% 0 0 round 14px)';
    const animation = el.animate([
      {clipPath:shut},{clipPath:shut,offset:.34,easing:sweep},
      {clipPath:open,offset:.88},{clipPath:open}
    ],{duration,fill:'backwards'});
    const state = {canvas,animation};
    portals.set(el,state);
    const finish = ()=>{if(portals.get(el)===state)stopNotice(el)};
    animation.finished.then(finish,finish);
    const clamp = n => Math.max(0,Math.min(1,n));
    const smooth = n => n*n*(3-2*n);
    function paint(now) {
      if (!el.isConnected || el.hidden || (el.inert && !navigation)) {finish();return}
      const p = clamp((animation.currentTime || 0)/duration);
      const turn = smooth(clamp((p-.16)/.18));
      const phase = Math.min(clamp(p/.19),clamp((1-p)/.12));
      const size = (startRadius+(radius-startRadius)*turn)*(.8+.2*phase);
      draw(phase,size,phase*(compact ? .74 : .88),now,1-.82*turn);
      state.frame = requestAnimationFrame(paint);
    }
    const start='translateX('+(navigation ? startRadius+7 : Math.max(0,startRadius+4-rect.left))+'px)';
    const inset=navigation ? radius*.23 : 0;
    const end='translateX('+(rect.width-inset)+'px)';
    canvas.animate([
      {transform:start},{transform:start,offset:.16,easing:'ease-in-out'},
      {transform:'translateX('+inset+'px)',offset:.34,easing:sweep},
      {transform:end,offset:.88},{transform:end}
    ],{duration,fill:'both'});
    state.frame = requestAnimationFrame(paint);
  }
  window.IFMNotice = {show:showNotice,stop:stopNotice};
  const notices = ['resume-offer','app-update','program-status','install-welcome']
    .map(id=>document.getElementById(id)).filter(Boolean);
  const pending = new Set(notices.filter(el=>!el.hidden));
  function flush() {
    if (body.matches('.loading,.install-view,.sheet-open,.tab-moving,.sheet-moving') || document.hidden) return;
    for (const el of pending) {
      pending.delete(el);
      if (!el.hidden) showNotice(el);
    }
  }
  for(const el of notices){
    let hidden=el.hidden;
    new MutationObserver(()=>{
      if(hidden===el.hidden)return;
      hidden=el.hidden;
      if(hidden){pending.delete(el);stopNotice(el)}
      else {pending.add(el);flush()}
    }).observe(el,{attributes:true,attributeFilter:['hidden']});
  }
  new MutationObserver(()=>{
    if (body.matches('.tab-moving,.sheet-moving,.sheet-open')) stopNotices();
    flush();
  }).observe(body,{attributes:true,attributeFilter:['class']});
  reduced.addEventListener('change',stopNotices);
  window.addEventListener('resize',stopNotices,{passive:true});
  window.addEventListener('pagehide',stopNotices);
  document.addEventListener('visibilitychange',()=>document.hidden?stopNotices():flush());
  flush();

  let lastSpark=0;
  document.addEventListener('click',event=>{
    if(busy()||!body.classList.contains('app-ready'))return;
    const mark=event.target.closest?.('#v .hero .ifm-mark');
    if(!mark||document.getElementById('games-overlay')?.open||performance.now()-lastSpark<250)return;
    lastSpark=performance.now();
    const rect=mark.getBoundingClientRect();
    window.IFMParticles?.burst(rect.left+rect.width/2,rect.top+rect.height/2);
  });
})();
