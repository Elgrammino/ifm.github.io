/* IFM — swipe only the artwork. Keep the existing sheet, history and note store. */
window.IFMSpeakerDeck = function mountSpeakerDeck(root, list, index, artwork, select) {
  if (!root || index < 0 || list.length < 2) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const deck = root.querySelector('.speaker-deck');
  const controls = root.querySelector('.speaker-dots');
  const counter = document.createElement('span');
  counter.className='speaker-count';
  counter.setAttribute('aria-hidden','true');
  root.prepend(counter);
  const wrap = i => (i % list.length + list.length) % list.length;
  let cells = [deck.firstElementChild], position = 0, speed = 0, frame, last, drag;
  cells[0].slotIndex = 0;
  // Only keep the profiles visible now and just beyond the edges in the DOM.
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
    for (const cell of cells) cell.classList.toggle('is-current', cell.slotIndex === 0);
    fitPortraitNames(deck);
  }
  function draw() {
    for (const cell of cells) {
      const d = cell.slotIndex-position, a = Math.min(1,Math.abs(d));
      cell.style.visibility = Math.abs(d)>1.65 ? 'hidden' : 'visible';
      cell.style.zIndex = Math.round(100-40*a);
      cell.style.transform = 'translateX(calc('+d*93+'% + '+d*7+'px)) perspective(850px) rotateY('+(-23*d)+'deg) scale('+(1-.07*a)+')';
      cell.style.opacity = 1-.27*a;
    }
  }
  function settle(time) {
    const dt = Math.min(.04,(time-last)/1000);
    last = time;
    for (let i=0; i<4; i++) {
      speed += (-170*position-28*speed)*dt/4;
      position += speed*dt/4;
    }
    if (!deck.isConnected || reduced.matches || (Math.abs(position)<.001 && Math.abs(speed)<.02)) {
      position = speed = 0;
      draw();
      return;
    }
    draw();
    frame = requestAnimationFrame(settle);
  }
  function go(step) {
    cancelAnimationFrame(frame);
    if (step) {
      window.IFMTransitions?.cancel();
      index = wrap(index+step);
      position -= step;
      for (const cell of cells) cell.slotIndex -= step;
      cells = cells.filter(cell=>{
        if (Math.abs(cell.slotIndex)<=2) return true;
        cell.remove();
        return false;
      });
      populate();
      select(list[index]);
      updateControls();
    }
    if (Math.abs(position)>1.65 || reduced.matches) position = speed = 0;
    last = performance.now();
    draw();
    frame = requestAnimationFrame(settle);
  }
  function updateControls() {
    Array.from(controls.children).forEach((el,i)=>el.setAttribute('aria-current',String(i===index)));
    counter.textContent=String(index+1).padStart(2,'0')+' / '+String(list.length).padStart(2,'0');
    const current = controls.children[index];
    controls.scrollLeft = current.offsetLeft-(controls.clientWidth-current.offsetWidth)/2;
  }
  list.forEach((s,i)=>{
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label',speakerCardName(s));
    dot.onclick = ()=>{
      const delta = wrap(i-index);
      go(delta>list.length/2 ? delta-list.length : delta);
    };
    controls.append(dot);
  });
  deck.onkeydown = event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    go(event.key==='ArrowRight' ? 1 : -1);
  };
  deck.onpointerdown = e=>{
    if (!e.isPrimary || e.button!==0 || e.clientX<18) return;
    const rect = deck.getBoundingClientRect();
    const width = cells[2].offsetWidth;
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,prev:e.clientX,t:e.timeStamp,v:0,width,
      center:rect.left+rect.width/2,active:false};
    deck.setPointerCapture(e.pointerId);
  };
  deck.onpointermove = e=>{
    const g=drag;
    if (!g || g.id!==e.pointerId) return;
    const dx=e.clientX-g.x, dy=e.clientY-g.y;
    if (!g.active) {
      if (Math.abs(dy)>7 && Math.abs(dy)>Math.abs(dx)) {drag=null;return}
      if (Math.abs(dx)<7) return;
      window.IFMTransitions?.cancel();
      cancelAnimationFrame(frame);
      g.active=true;
      g.start=position;
    }
    g.v=(e.clientX-g.prev)/Math.max(1,e.timeStamp-g.t);
    g.prev=e.clientX;
    g.t=e.timeStamp;
    position=Math.max(-1,Math.min(1,g.start-dx/g.width));
    if (!reduced.matches) draw();
  };
  deck.onpointerup = e=>{
    const g=drag;
    if (!g || g.id!==e.pointerId) return;
    drag=null;
    if (!g.active) {
      const offset=e.clientX-g.center;
      if (Math.abs(offset)>g.width/2) go(Math.sign(offset));
      return;
    }
    const v=e.timeStamp-g.t>90?0:g.v;
    speed=Math.max(-4,Math.min(4,-1000*v/g.width));
    const dx=e.clientX-g.x;
    go(Math.abs(dx)>g.width*.23 || Math.abs(v)>.48 ? -Math.sign(dx) : 0);
  };
  deck.onpointercancel=deck.onlostpointercapture=()=>{
    if (drag?.active) {speed=0;go(0)}
    drag=null;
  };
  populate();
  draw();
  updateControls();
};
