/* Shared IFM card treatment. Decoration never changes layout or hit targets. */
(() => {
  const selector='.cd,.event-ticket,.note-feature,.notes-empty,.admin-group,.admin-schedule,.game-tile,.resume,.app-update,.program-status';
  const tracked=new Set();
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
  const suspend=()=>document.documentElement.classList.toggle('rim-suspended',document.hidden);
  document.addEventListener('visibilitychange',suspend);suspend();
})();
