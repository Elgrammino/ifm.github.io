// Finger-driven depth only. No device sensors or permissions.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ru'):null;
  function revealLetters(title,text,delay,swiped) {
    // Keep grapheme clusters (combining accents and emoji) intact.
    const chars=segmenter ? Array.from(segmenter.segment(text),part=>part.segment) : Array.from(text);
    if(chars.length>70)return;
    const step=Math.min(53,295/Math.max(1,chars.length-1));
    let i=0;
    if(delay===undefined)title.setAttribute('aria-label',text);
    const content=document.createDocumentFragment();
    let word;
    for(const letter of chars) {
      if(!letter.trim()){content.append(letter);word=null;continue}
      if(!word){
        word=document.createElement('span');
        word.className='speaker-word';
        if(delay===undefined)word.setAttribute('aria-hidden','true');
        content.append(word);
      }
      const glyph=document.createElement('span');
      glyph.className='speaker-letter';
      glyph.textContent=letter;
      const lag=Math.round(i++*step);
      if(delay===undefined)glyph.style.setProperty('--lag',lag+'ms');
      else {
        // WAAPI effects stay with the live node; outgoing clones never replay them.
        glyph.animate([
          {opacity:swiped ? .82 : 0,transform:swiped?'translateY(-.16em)':'translateY(-.82em)'},
          {opacity:1,transform:'none'}
        ],{delay:delay+lag,duration:swiped?260:480,easing:'cubic-bezier(.19,1,.22,1)',fill:'backwards'});
      }
      word.append(glyph);
    }
    title.replaceChildren(content);
  }

  // Share the speaker entrance, with a bounded glyph budget for long lists.
  window.IFMRevealText = (root,delay=0,swiped=false) => {
    if(!root || reduced.matches || document.hidden)return;
    const titles='h1:not(.view-title),h2,.now-title-prefix,.now-title-subject,.speaker-caption b,.schedule-event-copy strong,.note-preview-copy strong,.event-open b,.event-note label,.dial-title';
    const copy='.news-item p,.event-ticket p,.note-excerpt,.note-preview-copy small,.speaker-caption small,.schedule-event-copy small,.empty-state p,.event-note .m';
    let remaining=76,order=0;
    for(const node of root.querySelectorAll(titles+','+copy)){
      if(node.querySelector('.now-title-subject') || node.closest('.speaker-identity,[hidden],.schedule-turn-out')||!node.animate)continue;
      if(order>=18)break;
      const lag=delay+Math.min(180,order++*32);
      const text=node.textContent;
      if(node.matches(titles) && !node.childElementCount && text.trim() && text.length<=remaining && text.length<=70){
        remaining-=text.length;
        revealLetters(node,text,lag,swiped);
      }else if(!swiped){
        node.animate([{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'none'}],
          {duration:380,delay:lag,fill:'backwards',easing:'cubic-bezier(.19,1,.22,1)'});
      }
    }
  };
  window.IFMSpeakerDeck = function mountSpeakerDeck(root, list, index, artwork, select) {
    if (!root || index < 0 || list.length < 2) return;
    const swipe = window.IFMSwipe;
    const deck = root.querySelector('.speaker-deck');
    const controls = root.querySelector('.speaker-dots');
    const wrap = i => (i % list.length + list.length) % list.length;
    let cells = [deck.firstElementChild], position = 0, drag, glide, drawFrame;
    cells[0].slotIndex = 0;
    const identity=root.querySelector('.speaker-identity'), info=root.querySelector('.speaker-info');
    let infoMotion;
    function reveal(first=false) {
      if(reduced.matches)return;
      const title=identity.querySelector('h1'), text=title.textContent;
      const delay=first?(window.IFMMist?.timings.revealDelay||0)+130:0;
      identity.style.setProperty('--arrival',delay+'ms');
      identity.classList.add('is-revealing');
      infoMotion?.cancel();
      infoMotion=info.animate([{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'none'}],
        {duration:340,delay:delay+165,fill:'backwards',easing:'cubic-bezier(.19,1,.22,1)'});
      revealLetters(title,text);
    }
    function populate() {
      for (let offset=-2; offset<=2; offset++) {
        if (cells.some(cell => cell.slotIndex === offset)) continue;
        const cell = document.createElement('span');
        cell.className = 'speaker-cell';
        cell.slotIndex = offset;
        cell.innerHTML = artwork(list[wrap(index+offset)]);
        fitPortraitNames(cell);
        deck.append(cell);
        cells.push(cell);
      }
      cells.sort((a,b)=>a.slotIndex-b.slotIndex);
      for (const cell of cells) {
        cell.classList.toggle('is-current', cell.slotIndex === 0);
        if(cell.portrait)continue;
        cell.portrait=cell.firstElementChild;
        cell.photo=cell.querySelector('img');
        cell.name=cell.querySelector('.speaker-portrait-name');
      }
    }
    function layers(cell, at) {
      const d=cell.slotIndex-at, a=Math.min(1,Math.abs(d));
      const shift=reduced.matches?0:Math.sign(d)*a;
      // Individual translate leaves the administrator's transforms intact.
      return [
        [cell,{transform:'translateX(calc('+d*93+'% + '+d*7+'px)) perspective(850px) rotateY('+(-23*d)+'deg) scale('+(1-.07*a)+')',opacity:1-.27*a}],
        [cell.photo,{translate:(-10*shift)+'px 0px'}],
        [cell.name,{translate:(6*shift)+'px 0px'}]
      ];
    }
    function dotStyle(i,at) {
      const diff=Math.abs(i-index-at);
      const amount=1-Math.min(1,diff,Math.abs(diff-list.length));
      return {transform:'scaleX('+(1+1.4*amount)+')',opacity:.9+.1*amount};
    }
    function draw() {
      drawFrame=0;
      for(const cell of cells) {
        const a=Math.abs(cell.slotIndex-position);
        cell.style.visibility=a>1.65?'hidden':'visible';
        cell.style.zIndex=Math.round(100-40*a);
        if(a<=1.65) for(const [el,style] of layers(cell,position)) if(el)Object.assign(el.style,style);
      }
      for(const i of [wrap(index-1),index,wrap(index+1)])Object.assign(dots[i].style,dotStyle(i,position));
      const alpha=1-Math.min(1,Math.max(0,Math.abs(position)-.22)*1.8);
      identity.style.opacity=info.style.opacity=drag?.active?String(alpha):'';
    }
    function cancelGlide() {
      if(!glide)return;
      const progress=glide.animations[0].effect.getComputedTiming().progress??0;
      position=glide.start*(1-progress);
      for(const animation of glide.animations)animation.cancel();
      glide=null;
      deck.removeAttribute('data-moving');
    }
    function settle(velocity,width) {
      const distance=position*width;
      if(reduced.matches || Math.abs(distance)<.5 || !deck.animate){
        deck.removeAttribute('data-moving');
        position=0;draw();return;
      }
      deck.setAttribute('data-moving','');
      const options=swipe.settleOptions(width,distance,velocity);
      const animations=[];
      for(const cell of cells) {
        if(Math.abs(cell.slotIndex-position)>1.65 && Math.abs(cell.slotIndex)>1.65)continue;
        cell.style.visibility='visible';
        cell.style.zIndex=100-40*Math.abs(cell.slotIndex);
        const start=layers(cell,position), end=layers(cell,0);
        start.forEach(([el,pose],i)=>{
          if(el && (i===0 || pose.translate!==end[i][1].translate))
            animations.push(el.animate([pose,end[i][1]],options));
        });
      }
      dots.forEach((dot,i)=>{
        const start=dotStyle(i,position),end=dotStyle(i,0);
        if(start.opacity!==end.opacity)animations.push(dot.animate([start,end],options));
      });
      const motion=glide={animations,start:position,velocity};
      animations[0].finished.then(()=>{
        if(glide!==motion)return;
        cancelGlide();
        position=0;
        draw();
      },()=>{});
    }
    function go(step,velocity=0,width=cells[2].offsetWidth*.93+7) {
      cancelAnimationFrame(drawFrame);
      drawFrame=0;
      cancelGlide();
      if(step) {
        for(const i of [wrap(index-1),index,wrap(index+1)])dots[i].removeAttribute('style');
        window.IFMTransitions?.cancel();
        index=wrap(index+step);
        position-=step;
        cells=cells.filter(cell=>{
          cell.slotIndex-=step;
          if(Math.abs(cell.slotIndex)<=2)return true;
          cell.remove();
          return false;
        });
        populate();
        select(list[index]);
        reveal();
        updateControls();
        if(!reduced.matches)navigator.vibrate?.(7);
      }
      if(Math.abs(position)>1.65 || reduced.matches)position=0;
      const previousOpacity=Number(identity.style.opacity||1);
      draw();
      if(!step && !reduced.matches && previousOpacity<1) {
        for(const el of [identity,info])el.animate([{opacity:previousOpacity},{opacity:1}],{duration:150,easing:'ease-out'});
      }
      settle(velocity,width);
    }
    let currentButton;
    function updateControls() {
      currentButton?.removeAttribute('aria-current');
      currentButton=controls.children[index];
      currentButton.setAttribute('aria-current','true');
      if(list.length>6)requestAnimationFrame(()=>{
        if(controls.isConnected && controls.scrollWidth>controls.clientWidth)
          controls.scrollLeft=currentButton.offsetLeft-(controls.clientWidth-currentButton.offsetWidth)/2;
      });
    }
    const dots=list.map((s,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-label',speakerCardName(s));
      button.onclick=()=>{
        const delta=wrap(i-index);
        go(delta>list.length/2 ? delta-list.length : delta);
      };
      const mark=document.createElement('span');
      button.append(mark);
      controls.append(button);
      return mark;
    });
    deck.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      go(e.key==='ArrowRight'?1:-1);
    };
    deck.addEventListener('touchstart',e=>{
      if(!e.cancelable || e.touches.length!==1)return;
      const x=e.touches[0].clientX;
      if(x<20 || x>document.documentElement.clientWidth-20)e.preventDefault();
    },{passive:false});
    deck.addEventListener('touchmove',e=>{
      if(drag?.active && e.cancelable)e.preventDefault();
    },{passive:false});
    deck.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return;
      const rect=deck.getBoundingClientRect();
      const card=cells[2].offsetWidth, width=card*.93+7;
      const interrupted=glide;
      if(interrupted){cancelGlide();deck.setAttribute('data-moving','')}
      const start=-position*width;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,width,card,center:rect.left+rect.width/2,
        active:!!interrupted,interrupted,start,offset:start,direction:start<=0?1:-1,
        samples:[{x:e.clientX,time:e.timeStamp}]};
      if(interrupted)draw();
      deck.setPointerCapture(e.pointerId);
    };
    function track(g,x) {
      const raw=swipe.rawOffset(g,x-g.x);
      g.offset=Math.max(-g.width,Math.min(g.width,raw));
      g.direction=raw<=0?1:-1;
      if(reduced.matches)return;
      position=-g.offset/g.width;
      if(!drawFrame)drawFrame=requestAnimationFrame(draw);
    }
    deck.onpointermove=e=>{
      const g=drag;
      if(!g || g.id!==e.pointerId)return;
      if(!g.active) {
        const axis=swipe.intent(e.clientX-g.x,e.clientY-g.y);
        if(axis==='scroll'){drag=null;return}
        if(axis!=='swipe')return;
        window.IFMTransitions?.cancel();
        g.active=true;
        deck.setAttribute('data-moving','');
      }
      swipe.sample(g,e);
      track(g,e.clientX);
    };
    function release(e) {
      const g=drag;
      if(!g || g.id!==e.pointerId || (e.type==='lostpointercapture' && e.target!==deck))return;
      drag=null;
      if(!g.active) {
        if(e.type==='pointerup' && Math.abs(e.clientX-g.center)>g.card/2)go(Math.sign(e.clientX-g.center));
        return;
      }
      if(g.interrupted && g.samples.length===1){go(0,g.interrupted.velocity,g.width);return}
      if(e.type==='pointerup')track(g,e.clientX);
      const {velocity,change}=swipe.releasePlan(g,e);
      go(change?g.direction:0,velocity,g.width);
    }
    deck.onpointerup=deck.onpointercancel=deck.onlostpointercapture=release;
    deck.finishMotion=()=>{
      drag=null;
      cancelAnimationFrame(drawFrame);
      drawFrame=0;
      cancelGlide();
      deck.removeAttribute('data-moving');
      position=0;
      draw();
    };
    populate();
    draw();
    updateControls();
    reveal(true);
  };
})();
