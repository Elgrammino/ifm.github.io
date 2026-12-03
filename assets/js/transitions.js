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
    flight.hidden.length = 0;
  }

  function hidePortraits(flight, source, destination) {
    for (const element of [source, destination]) {
      flight.hidden.push([element, element.style.visibility]);
      element.style.visibility = 'hidden';
    }
  }

  function begin(image, from, to, destination, delay = 0, direction = 'normal') {
    const node = image.cloneNode(true);
    node.classList.add('portrait-flight');
    node.setAttribute('inert','');
    node.setAttribute('aria-hidden','true');
    node.removeAttribute('id');
    for (const child of node.querySelectorAll('[id]')) child.removeAttribute('id');
    node.querySelector('.portrait-shine')?.remove();
    const img = node.querySelector('img');
    if (img) img.loading = 'eager';
    Object.assign(node.style,{
      left:to.left+'px', top:to.top+'px', width:to.width+'px', height:to.height+'px',
      borderRadius:getComputedStyle(destination).borderRadius, visibility:'visible'
    });
    const firstPose = `translate3d(${from.left-to.left}px,${from.top-to.top}px,0) scale(${from.width/to.width},${from.height/to.height})`;
    document.body.append(node);
    const flight = node.animate([{transform:firstPose},{transform:'translate3d(0,0,0) scale(1)'}],
      {duration:flightDuration,delay,direction,easing:openEase,fill:'both'});
    active = {node,hidden:[],animations:[flight],from,to};
    return flight;
  }

  function sheetBlocks() {
    return [...sheet.children].flatMap(child => {
      if (child.matches('.back,.sheet-mist-layer')) return [];
      if (child.matches('.pad')) return [...child.children].filter(item=>!item.matches('.speaker-portrait'));
      return [child];
    }).slice(0,6);
  }

  function animateBlocks(timing, reverse = false, elapsed = timing.duration) {
    const duration = 520;
    textMotions = sheetBlocks().map((element,index)=>{
      const entrance = timing.revealDelay + 30 + index * 50;
      const delay = reverse ? elapsed - entrance - duration : entrance;
      return element.animate(
        [{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],
        {duration,delay,easing:openEase,fill:reverse?'both':'backwards',direction:reverse?'reverse':'normal'});
    });
  }

  function handoff(flight, delay = 0, direction = 'normal') {
    const fade = flight.node.animate(handoffFrames,
      {duration:handoffDuration,delay,direction,fill:'both',easing:'ease-out'});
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
    animateBlocks(timing);
    Promise.all([flight.finished,sheetMotion.finished]).then(()=>{
      if (active !== opening) return;
      restorePortraits(opening);
      handoff(opening).then(()=>{if(active===opening)clearFlight();},()=>{});
    },()=>{if(active===opening)cancel();});
  }

  function close(timing) {
    const portrait = sheet.querySelector('.speaker-portrait');
    const opening = active;
    const elapsed = opening?.animations[0].currentTime;
    const inFlight = typeof elapsed === 'number' && elapsed < flightDuration;
    const from = visibleRect(origin);
    const to = visibleRect(portrait);
    cancel();
    if (!portrait || !from || !to || portrait.querySelector('img')?.src !== origin.querySelector('img')?.src) return;
    const delay = inFlight ? elapsed - flightDuration : timing.duration - flightDuration;
    const flight = begin(origin,inFlight?opening.from:from,inFlight?opening.to:to,portrait,delay,'reverse');
    const closing = active;
    flight.finished.catch(()=>{});
    animateBlocks(timing,true,inFlight?elapsed:timing.duration);
    if (inFlight) {
      hidePortraits(closing,origin,portrait);
      flight.finished.then(()=>{if(active===closing)clearFlight();},()=>{});
      return false;
    }
    const openingHandoff = Math.max(flightDuration,timing.revealDelay+timing.revealDuration);
    handoff(closing,timing.duration-openingHandoff-handoffDuration,'reverse').then(()=>{
      if (active === closing) hidePortraits(closing,origin,portrait);
    },()=>{});
    return true;
  }

  function reset() { cancel(); origin = undefined; }
  window.IFMTransitions = {capture,open,close,cancel,reset};
  sheet.addEventListener('scroll',cancel,{passive:true});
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
