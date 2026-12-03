/* МФИ 2027 — общий портрет и отклик нижней панели. */
(() => {
  'use strict';
  const sheet = document.getElementById('sh');
  const nav = document.getElementById('nv');
  if (!sheet?.animate || !nav) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const openEase = 'cubic-bezier(.19,1,.22,1)';
  const closeEase = 'cubic-bezier(.65,.02,.2,1)';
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
    for (const [element, visibility] of previous.hidden) element.style.visibility = visibility;
  }

  function cancel() {
    clearFlight();
    for (const animation of textMotions) animation.cancel();
    textMotions = [];
  }

  function begin(image, from, to, destination, options) {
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
    const hidden = [image, destination].map(element => [element, element.style.visibility]);
    for (const [element] of hidden) element.style.visibility = 'hidden';
    const flight = node.animate([{transform:firstPose},{transform:'translate3d(0,0,0) scale(1)'}],options);
    active = {node,hidden,animations:[flight]};
    return flight;
  }

  function sheetBlocks() {
    return [...sheet.children].flatMap(child => {
      if (child.matches('.back,.sheet-mist-layer')) return [];
      if (child.matches('.pad')) return [...child.children].filter(item=>!item.matches('.speaker-portrait'));
      return [child];
    }).slice(0,6);
  }

  function open(source, sheetMotion, timing) {
    const target = sheet.querySelector('.speaker-portrait');
    const to = visibleRect(target);
    if (!source || !to || source.url !== target.querySelector('img')?.src) return;
    origin = source.portrait;
    const flight = begin(origin,source.rect,to,target,{duration:820,easing:openEase,fill:'both'});
    textMotions = sheetBlocks().map((element,index)=>element.animate(
      [{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],
      {duration:520,delay:timing.revealDelay+30+index*50,easing:openEase,fill:'backwards'}));
    const opening = active;
    Promise.all([flight.finished,sheetMotion.finished]).then(()=>{
      if (active !== opening) return;
      for (const [element,visibility] of opening.hidden) element.style.visibility = visibility;
      const fade = opening.node.animate([{opacity:1},{opacity:0}],{duration:160,fill:'both',easing:'ease-out'});
      opening.animations.push(fade);
      fade.finished.then(()=>{if(active===opening)clearFlight();},()=>{});
    },()=>{if(active===opening)cancel();});
  }

  function close() {
    const portrait = sheet.querySelector('.speaker-portrait');
    const from = visibleRect(active?.node || portrait);
    const to = visibleRect(origin);
    cancel();
    if (!portrait || !from || !to || portrait.querySelector('img')?.src !== origin.querySelector('img')?.src) return;
    const flight = begin(portrait,from,to,origin,{duration:760,easing:closeEase,fill:'both'});
    flight.finished.catch(()=>{});
    textMotions = sheetBlocks().map((element,index)=>element.animate(
      [{opacity:1,transform:'none'},{opacity:0,transform:'translateY(8px)'}],
      {duration:190,delay:index*14,easing:'ease-out',fill:'forwards'}));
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
