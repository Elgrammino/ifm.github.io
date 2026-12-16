/* МФИ 2027 — общий портрет и отклик нижней панели. */
(() => {
  'use strict';
  const sheet = document.getElementById('sh');
  const nav = document.getElementById('nv');
  if (!sheet?.animate || !nav) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const openEase = 'cubic-bezier(.19,1,.22,1)';
  const flightDuration = 820;
  const handoffDuration = 160;
  const handoffFrames = [{opacity:1},{opacity:0}];
  let origin, active, textMotions = [];

  function visibleRect(element) {
    if (!element?.isConnected) return;
    const bounds = element.getBoundingClientRect();
    if (bounds.width > 8 && bounds.height > 8 && bounds.bottom > 0 &&
        bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth) return bounds;
  }

  function capture(card) {
    const portrait = card?.querySelector('.speaker-portrait');
    const photo = portrait?.querySelector('img');
    const rect = photo?.naturalWidth && visibleRect(portrait);
    if (!reduce.matches && !document.hidden && rect) return { portrait, rect, url:photo.src };
  }

  function clearFlight() {
    const previous = active;
    active = undefined;
    if (!previous) return;
    previous.stopMist?.();
    previous.node.remove();
    for (const animation of previous.animations) animation.cancel();
    restorePortraits(previous);
  }

  function cancel() {
    clearFlight();
    for (const animation of textMotions) animation.cancel();
    textMotions = [];
  }

  function restorePortraits(flight) {
    for (const [element, visibility] of flight.hidden) element.style.visibility = visibility;
    // Start on uncover, including an opening interrupted by a scroll or Back.
    const target=flight.hidden[1]?.[0];
    if(target && !flight.returning && !reduce.matches)target.querySelector('.portrait-shine')?.animate(
      [{opacity:0},{opacity:1}],{duration:780,easing:'cubic-bezier(.33,0,.24,1)'});
    flight.hidden.length = 0;
  }

  function hidePortraits(flight, source, destination) {
    for (const element of [source, destination]) {
      flight.hidden.push([element, element.style.visibility]);
      element.style.visibility = 'hidden';
    }
  }

  function begin(image, from, to, destination, returning = false, duration = flightDuration) {
    const node = image.cloneNode(true);
    const stopMist=window.IFMMist?.followPortrait?.(destination,node,image,returning);
    node.classList.add('portrait-flight');
    node.setAttribute('inert','');
    node.setAttribute('aria-hidden','true');
    node.removeAttribute('id');
    for (const child of node.querySelectorAll('[id]')) child.removeAttribute('id');
    const shine=node.querySelector('.portrait-shine');
    if(!returning)shine?.remove();
    const img = node.querySelector('img');
    if (img) img.loading = 'eager';
    Object.assign(node.style,{
      left:to.left+'px', top:to.top+'px', width:to.width+'px', height:to.height+'px',
      borderRadius:getComputedStyle(destination).borderRadius, visibility:'visible'
    });
    const firstPose = `translate3d(${from.left-to.left}px,${from.top-to.top}px,0) scale(${from.width/to.width},${from.height/to.height})`;
    document.body.append(node);
    const poses = [{transform:firstPose},{transform:'translate3d(0,0,0) scale(1)'}];
    const flight = node.animate(returning ? poses.reverse() : poses,
      {duration,easing:returning?'cubic-bezier(.32,.08,.23,1)':openEase,fill:'both'});
    const animations = [flight];
    if(returning && shine){
      const live=destination.querySelector('.portrait-shine');
      const opacity=live?getComputedStyle(live).opacity:0;
      // Match the angular position of the moving highlight at Back.
      const orbit=live?.getAnimations?.({subtree:true}).find(a=>a.animationName==='portrait-orbit');
      const reverse=shine.getAnimations?.({subtree:true}).find(a=>a.animationName==='portrait-orbit');
      if(orbit && reverse)reverse.currentTime=orbit.currentTime;
      animations.push(shine.animate([{opacity},{opacity:0}],{duration:duration*.65,fill:'both',easing:'ease-out'}));
    }
    // Move only the artwork in the copy, preserving the editor's layer transforms.
    const backdrop = document.createElement('span');
    backdrop.style.cssText = 'position:absolute;inset:0;background:inherit;z-index:-1';
    backdrop.style.backgroundImage = getComputedStyle(node).backgroundImage;
    node.style.backgroundImage = 'none';
    node.prepend(backdrop);
    for (const [layer, amount] of [[backdrop,4],[node.querySelector('.speaker-portrait-name'),2]]) {
      if (!layer) continue;
      const frames = [{translate:'0 0'}, {translate:'0 '+amount+'px',offset:.27}, {translate:'0 0'}];
      animations.push(layer.animate(frames,{duration,direction:returning?'reverse':'normal',easing:'ease-in-out'}));
    }
    active = {node,hidden:[],animations,from,to,stopMist,returning};
    return flight;
  }

  function animateBlocks(timing, returning = false) {
    const blocks = [...sheet.querySelectorAll(
      '.speaker-identity > h1,.speaker-identity > p,.speaker-stage + .pad > :first-child'
    )].filter(el=>visibleRect(el) && !el.contains(document.activeElement));
    if (returning) blocks.reverse();
    textMotions = blocks.map((element,index)=>{
      const frames = [{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}];
      if (returning) {
        const now = getComputedStyle(element);
        frames[1] = {opacity:now.opacity,transform:now.transform};
        frames.reverse();
      }
      return element.animate(frames,{
        duration:220,delay:(returning?0:timing.revealDelay)+index*35,
        easing:'cubic-bezier(.23,1,.32,1)',fill:returning?'both':'backwards'
      });
    });
  }

  function handoff(flight) {
    const fade = flight.node.animate(handoffFrames,
      {duration:handoffDuration,fill:'both',easing:'ease-out'});
    flight.animations.push(fade);
    return fade.finished;
  }

  function open(source, sheetMotion, timing) {
    const target = sheet.querySelector('.speaker-portrait');
    const to = visibleRect(target);
    if (!source || !to || source.url !== target.querySelector('img')?.src) return;
    origin = source.portrait;
    const flight = begin(origin,source.rect,to,target);
    const opening = active;
    hidePortraits(opening,origin,target);
    if (!sheet.querySelector('.speaker-deck')) animateBlocks(timing);
    Promise.all([flight.finished,sheetMotion.finished]).then(()=>{
      if (active !== opening) return;
      restorePortraits(opening);
      handoff(opening).then(()=>{if(active===opening)clearFlight();},()=>{});
    },()=>{if(active===opening)cancel();});
  }

  function close(timing) {
    const portrait = sheet.querySelector('.speaker-stage .is-current .speaker-portrait,.speaker-stage > .speaker-portrait');
    const from = visibleRect(origin);
    const to = visibleRect(active?.node) || visibleRect(portrait);
    if (!portrait || !from || !to || to.bottom < to.height / 2 || portrait.querySelector('img')?.src !== origin.querySelector('img')?.src) {
      cancel();
      return portrait ? 220 : 0;
    }
    // A quick Back starts from the actual flying copy, even before the sheet has appeared.
    const duration = Math.max(180, Math.min(flightDuration, active?.animations[0].currentTime ?? flightDuration));
    const previous = textMotions;
    animateBlocks(timing,true);
    for (const motion of previous) motion.cancel();
    clearFlight();
    begin(origin,from,to,portrait,true,duration);
    hidePortraits(active,origin,portrait);
    return duration;
  }

  function reset() { cancel(); origin = undefined; }
  function retarget(card) {
    const next=card.querySelector('.speaker-portrait');
    if(next===origin)return;
    cancel();
    origin=next;
  }
  window.IFMTransitions = {capture,open,close,cancel,reset,retarget};
  sheet.addEventListener('scroll',cancel,{passive:true});
  sheet.addEventListener('focusin',event=>{
    if (event.target.matches('input,textarea,[contenteditable]')) cancel();
  });
  window.addEventListener('resize',cancel,{passive:true});
  window.addEventListener('pagehide',reset);
  reduce.addEventListener?.('change',reset);

  const buttons = [...nav.querySelectorAll('[data-view]')];
  const currentIndex = () => buttons.findIndex(button=>button.hasAttribute('aria-current'));
  let pressed, revertTimer, bloom, bloomMotion, iconMotion;

  function clearBloom() {
    bloomMotion?.cancel();
    iconMotion?.cancel();
    bloom?.remove();
  }

  nav.addEventListener('pointerdown',event=>{
    const button = event.target.closest?.('[data-view]');
    if (!button || !event.isPrimary || event.button !== 0 || reduce.matches ||
        document.body.matches('.loading,.install-view,.sheet-open,.is-refreshing,.tab-moving')) return;
    const icon = button.querySelector('.nav-icon');
    if (!icon) return;
    clearTimeout(revertTimer);
    clearBloom();
    const index = buttons.indexOf(button);
    pressed = {id:event.pointerId,index};
    const mark = icon.getBoundingClientRect(), bounds = button.getBoundingClientRect();
    bloom = document.createElement('span');
    bloom.className = 'nav-bloom';
    bloom.setAttribute('aria-hidden','true');
    bloom.style.left = (mark.left-bounds.left+mark.width/2)+'px';
    bloom.style.top = (mark.top-bounds.top+mark.height/2)+'px';
    bloom.style.setProperty('--bloom',button.dataset.view==='prog'?'var(--gold)':'var(--lime)');
    button.append(bloom);
    const node = bloom;
    bloomMotion = node.animate([
      {transform:'translate(-50%,-50%) scale(.45)',opacity:.7},
      {transform:'translate(-50%,-50%) scale(1.6)',opacity:0}
    ],{duration:440,easing:openEase});
    bloomMotion.finished.then(()=>node.remove(),()=>node.remove());
    iconMotion = icon.animate([
      {transform:'scale(.9)'},{transform:'scale(1.12)',offset:.48},{transform:'none'}
    ],{duration:310,easing:openEase});
    if (index !== currentIndex()) tabGestures?.syncMarker(index);
    if (event.pointerType==='touch')navigator.vibrate?.(7);
  },{passive:true});

  function release(event) {
    if (pressed?.id !== event.pointerId) return;
    const {index} = pressed;
    pressed = undefined;
    clearTimeout(revertTimer);
    revertTimer = setTimeout(()=>{
      const selected = currentIndex();
      if (selected >= 0 && selected !== index)tabGestures?.syncMarker(selected);
    },event.type==='pointercancel'?0:260);
  }
  window.addEventListener('pointerup',release,{passive:true});
  window.addEventListener('pointercancel',release,{passive:true});
  window.addEventListener('pagehide',clearBloom);
  reduce.addEventListener?.('change',clearBloom);
})();
