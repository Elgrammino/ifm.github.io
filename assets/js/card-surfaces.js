/* Shared IFM card treatment. Decoration never changes layout or hit targets. */
(() => {
  const selector='.cd,.event-ticket,.note-feature,.notes-empty,.admin-group,.game-tile,.resume,.app-update,.program-status';
  const tracked=new Set();
  const revealed=new WeakSet(),effects=new Set();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const tokens=getComputedStyle(document.documentElement);
  const symbolDuration=parseFloat(tokens.getPropertyValue('--motion-symbol'))||480;
  const contentEase=tokens.getPropertyValue('--ease-content').trim()||'cubic-bezier(.22,1,.36,1)';
  function stopEffects(){for(const effect of effects)effect.cancel();effects.clear()}
  function reveal(visual){
    if(revealed.has(visual))return;
    revealed.add(visual);
    if(reduce.matches||!visual.animate||document.body.matches('.loading,.tab-moving,.sheet-moving'))return;
    const effect=visual.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:symbolDuration,easing:contentEase});
    effects.add(effect);effect.finished.then(()=>effects.delete(effect),()=>effects.delete(effect));
  }
  const resize=window.ResizeObserver?new ResizeObserver(entries=>{
    for(const entry of entries){
      const box=entry.borderBoxSize?.[0];
      const width=box?.inlineSize??entry.contentRect.width,height=box?.blockSize??entry.contentRect.height;
      entry.target.style.setProperty('--card-rim-size',Math.ceil(Math.hypot(width,height))+4+'px');
    }
  }):null;
  const visible=window.IntersectionObserver?new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.dataset.rimVisible=String(entry.isIntersecting);
  },{threshold:0}):null;
  function decorate(card){
    if(card.matches('.product-card')&&card.closest('.event-ticket'))return;
    if(tracked.has(card))return;
    tracked.add(card);card.classList.add('ifm-card');
    let rim=card.querySelector(':scope > .ticket-rim');
    if(!rim){rim=document.createElement('span');rim.className='ticket-rim';rim.setAttribute('aria-hidden','true');card.append(rim);}
    card.dataset.rimVisible=visible?'false':'true';
    resize?.observe(card);visible?.observe(card);
  }
  function scan(root){
    if(root.nodeType!==1)return;
    if(root.matches(selector))decorate(root);
    root.querySelectorAll(selector).forEach(decorate);
    if(root.matches('.empty-state-visual'))reveal(root);
    root.querySelectorAll('.empty-state-visual').forEach(reveal);
  }
  function release(root){
    if(root.nodeType!==1||root.isConnected)return;
    for(const card of [root,...root.querySelectorAll('.ifm-card')]){
      if(!tracked.delete(card))continue;
      resize?.unobserve(card);visible?.unobserve(card);
    }
  }
  scan(document.body);
  new MutationObserver(records=>{
    for(const record of records){record.addedNodes.forEach(scan);record.removedNodes.forEach(release);}
  }).observe(document.body,{childList:true,subtree:true});
  new MutationObserver(()=>{if(document.body.matches('.tab-moving,.sheet-moving,.loading'))stopEffects()}).observe(document.body,{attributes:true,attributeFilter:['class']});
  reduce.addEventListener?.('change',()=>{if(reduce.matches)stopEffects()});
  const suspend=()=>{document.documentElement.classList.toggle('rim-suspended',document.hidden);if(document.hidden)stopEffects()};
  document.addEventListener('visibilitychange',suspend);suspend();
})();
