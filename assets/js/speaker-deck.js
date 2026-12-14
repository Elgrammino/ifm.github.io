// Finger-driven depth only. No device sensors or permissions.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  window.IFMSpeakerDeck = function mountSpeakerDeck(root, list, index, artwork, select) {
    if (!root || index < 0 || list.length < 2) return;
    const swipe = window.IFMSwipe;
    const deck = root.querySelector('.speaker-deck');
    const controls = root.querySelector('.speaker-dots');
    const wrap = i => (i % list.length + list.length) % list.length;
    let cells = [deck.firstElementChild], position = 0, drag, glide, drawFrame;
    cells[0].slotIndex = 0;
    function populate() {
      for (let offset=-2; offset<=2; offset++) {
        if (cells.some(cell => cell.slotIndex === offset)) continue;
        const cell = document.createElement('span');
        cell.className = 'speaker-cell';
        cell.slotIndex = offset;
        cell.innerHTML = artwork(list[wrap(index+offset)]);
        deck.append(cell);
        cells.push(cell);
      }
      cells.sort((a,b)=>a.slotIndex-b.slotIndex);
      for (const cell of cells) {
        cell.classList.toggle('is-current', cell.slotIndex === 0);
        cell.portrait=cell.firstElementChild;
        cell.photo=cell.querySelector('img');
        cell.name=cell.querySelector('.speaker-portrait-name');
      }
      fitPortraitNames(deck);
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
      return {transform:'scaleX('+(1+1.65*amount)+')',opacity:.8+.2*amount};
    }
    function draw() {
      drawFrame=0;
      for(const cell of cells) {
        const a=Math.abs(cell.slotIndex-position);
        cell.style.visibility=a>1.65?'hidden':'visible';
        cell.style.zIndex=Math.round(100-40*a);
        if(a<=1.65) for(const [el,style] of layers(cell,position)) if(el)Object.assign(el.style,style);
      }
      dots.forEach((dot,i)=>Object.assign(dot.style,dotStyle(i,position)));
    }
    function cancelGlide() {
      if(!glide)return;
      const progress=glide.animations[0].effect.getComputedTiming().progress??0;
      position=glide.start*(1-progress);
      for(const animation of glide.animations)animation.cancel();
      glide=null;
    }
    function settle(velocity,width) {
      const distance=position*width;
      if(reduced.matches || Math.abs(distance)<.5 || !deck.animate){position=0;draw();return}
      const options=swipe.settleOptions(width,distance,velocity);
      const animations=[];
      for(const cell of cells) {
        if(Math.abs(cell.slotIndex-position)>1.65 && Math.abs(cell.slotIndex)>1.65)continue;
        cell.style.visibility='visible';
        cell.style.zIndex=100-40*Math.abs(cell.slotIndex);
        const poses=Array.from({length:9},(_,i)=>layers(cell,position*(1-i/8)));
        poses[0].forEach(([el],i)=>{
          if(el)animations.push(el.animate(poses.map(pose=>pose[i][1]),options));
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
        updateControls();
        if(!reduced.matches)navigator.vibrate?.(7);
      }
      if(Math.abs(position)>1.65 || reduced.matches)position=0;
      draw();
      settle(velocity,width);
    }
    function updateControls() {
      Array.from(controls.children).forEach((el,i)=>el.setAttribute('aria-current',String(i===index)));
      const current=controls.children[index];
      controls.scrollLeft=current.offsetLeft-(controls.clientWidth-current.offsetWidth)/2;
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
      if(interrupted){cancelGlide();draw()}
      const start=-position*width;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,width,card,center:rect.left+rect.width/2,
        active:!!interrupted,interrupted,start,offset:start,direction:start<=0?1:-1,
        samples:[{x:e.clientX,time:e.timeStamp}]};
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
      position=0;
      draw();
    };
    populate();
    draw();
    updateControls();
  };
})();
