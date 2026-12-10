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

  for(const id of ['program-status','app-update']){
    const element=document.getElementById(id);
    if(!element)continue;
    let hidden=element.hidden;
    new MutationObserver(()=>{
      const appearing=hidden&&!element.hidden;
      hidden=element.hidden;
      if(!appearing||busy())return;
      for(const effect of element.getAnimations())effect.cancel();
      play(element,[{opacity:0,translate:'0 -14px',scale:'.97'},{opacity:1,translate:'0 0',scale:'1'}],
        {duration:460,easing:ease});
    }).observe(element,{attributes:true,attributeFilter:['hidden']});
  }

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
