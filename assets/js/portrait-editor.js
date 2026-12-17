/* Live, layered portrait composition. Coordinates are percentages of the square. */
(() => {
 let host, mover, observer, resizeObserver, layout, selected='photo', speaker;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 function defaults(s){
  const shifts={umid:[1.05,8.1],mind:[1.04,9.72],duo:[1.05,7.29],artak:[1.06,9.72]};
  const [scale,y]=shifts[s.id]||[1,0];
  return IFM.portraitLayout({photo:{x:0,y,scale}});
 }
 const axes=[['x','По горизонтали',-100,100],['y','По вертикали',-100,100],['scale','Размер',20,300]];
 const neutral=key=>key==='scale'?100:0;
 function controls(upload=''){
  const sliders=axes.map(([key,title,min,max])=>`
   <div class="portrait-axis">
    <label for="portrait-${key}">${title}</label>
    <button type="button" class="axis-reset" data-portrait-output="${key}" aria-label="${title} — сбросить до ${neutral(key)}%"></button>
    <input id="portrait-${key}" type="range" data-portrait-control="${key}" min="${min}" max="${max}" step="1">
   </div>`).join('');
  return `<section class="portrait-composer"><h3>Композиция карточки</h3>
   <div id="portrait-editor-stage" class="portrait-editor-stage"></div>
   <div class="portrait-layer-switch" role="group" aria-label="Редактируемый слой"><button type="button" class="btn g" data-layer="name" onclick="IFMPortraitEditor.select('name',event)">Имя</button><button type="button" class="btn g" data-layer="surname" onclick="IFMPortraitEditor.select('surname',event)">Фамилия</button><button type="button" class="btn g" data-layer="photo" onclick="IFMPortraitEditor.select('photo',event)">Фото</button></div>
   <div class="portrait-axes">${sliders}</div>
   <button type="button" class="btn g" onclick="IFMPortraitEditor.reset()">Сбросить положение слоя</button>
   ${upload}<label>Имя на портрете<textarea name="portraitName" rows="2" oninput="IFMPortraitEditor.text('name',this.value)"></textarea></label><label>Фамилия на портрете<textarea name="portraitSurname" rows="2" oninput="IFMPortraitEditor.text('surname',this.value)"></textarea></label>
  </section>`;
 }
 function bindAxis(form,key){
  const input=form.querySelector(`[data-portrait-control=${key}]`);
  const button=form.querySelector(`[data-portrait-output=${key}]`);
  const center=neutral(key);
  let drag,lastTap;
  button.addEventListener('click',()=>adjust(key,center));
  input.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   // Use screen pixels so the detent feels the same on both position and scale.
   const rect=input.getBoundingClientRect();
   const pixels=Math.max(32,rect.width-24)/(input.max-input.min);
   const atCenter=Math.abs(e.clientX-rect.left-12-(center-input.min)*pixels)<14;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,pixels,held:atCenter&&input.valueAsNumber===center};
  });
  input.addEventListener('input',()=>{
   let value=input.valueAsNumber;
   if(drag){
    const delta=value-center;
    const distance=Math.abs(delta)*drag.pixels;
    if(distance<=4)drag.held=true;
    if(drag.held){
     // Compress the remaining travel, so releasing the detent starts at 1%
     // and the ends of the track still reach the full range.
     const limit=delta<0?center-input.min:input.max-center;
     const slack=Math.min(9/drag.pixels,limit/2);
     const travel=Math.max(0,Math.abs(delta)-slack);
     value=center+Math.sign(delta)*Math.round(travel*limit/(limit-slack));
    }
   }
   adjust(key,value);
  });
  input.addEventListener('pointermove',e=>{
   if(drag?.id===e.pointerId&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)drag.moved=true;
  });
  input.addEventListener('pointercancel',()=>{drag=lastTap=null});
  input.addEventListener('keydown',()=>{drag=lastTap=null});
  input.addEventListener('pointerup',e=>{
   if(drag?.id!==e.pointerId)return;
   const tap=!drag.moved&&e.timeStamp-drag.time<300;
   drag=null;
   if(tap&&lastTap&&lastTap.layer===selected&&e.timeStamp-lastTap.time<340&&
      Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<24){
    lastTap=null;
    adjust(key,center);
   }else lastTap=tap?{x:e.clientX,y:e.clientY,time:e.timeStamp,layer:selected}:null;
  });
 }
 function dispose(){endDrag();mover?.destroy();observer?.disconnect();resizeObserver?.disconnect();mover=observer=undefined;host=undefined}
 function dirty(){const form=host?.closest('form');if(!form)return;form.dataset.dirty='true';const status=form.querySelector('.editor-save-status');if(status)status.textContent='Есть изменения'}
 function mount(s){
  dispose();host=document.getElementById('portrait-editor-stage');if(!host)return;
  speaker={...s};layout=s.portraitLayout?IFM.portraitLayout(s.portraitLayout):defaults(s);
  const lines=typeof s.portraitText==='string'?s.portraitText.split('\n'):portraitLines(speakerCardName(s));
  const form=host.closest('form');
  for(const [key] of axes)bindAxis(form,key);
  form.elements.portraitName.value=lines[0]||'';
  form.elements.portraitSurname.value=lines.slice(1).join('\n');
  speaker.portraitText=lines.join('\n');
  host.innerHTML=stagePortrait({...speaker,portraitLayout:layout},'detail');fitPortraitNames(host);
  mover=new Moveable(host,{target:null,draggable:true,dragTarget:host,scalable:true,pinchable:true,keepRatio:true,origin:false,renderDirections:['nw','ne','sw','se'],throttleDrag:0,throttleScale:0});
  mover.on('dragStart',startDrag);
  mover.on('drag',moveLayer);
  mover.on('dragEnd',endDrag);
  mover.on('scaleStart',e=>{endDrag();e.set([layout[selected].scale,layout[selected].scale])});
  mover.on('scale',e=>{layout[selected].scale=clamp(e.scale[0],.2,3);paint();dirty()});
  observer=new MutationObserver(()=>{if(host&&!host.isConnected)dispose()});observer.observe(document.body,{childList:true,subtree:true});
  resizeObserver=new ResizeObserver(()=>mover?.updateRect());
  resizeObserver.observe(host);
  select('photo');
 }
 // Layer offsets are measured from their own resting positions. The photo
 // is bottom-aligned and the text starts at the top, so Y=0 isn't the center.
 function endDrag(){
  host?.removeAttribute('data-snap-x');
  host?.removeAttribute('data-snap-y');
 }
 function startDrag(e){
  endDrag();
  if(e.isPinch||!target())return;
  const card=host.querySelector('.speaker-portrait').getBoundingClientRect();
  const nodes=selected==='photo'?[target()]:host.querySelectorAll('[data-portrait-line='+selected+']');
  const boxes=Array.from(nodes,node=>node.getBoundingClientRect());
  const center=(lo,hi)=>(Math.min(...boxes.map(b=>b[lo]))+Math.max(...boxes.map(b=>b[hi])))/2;
  // Only the parent scale affects a layer's translation. Use the rendered
  // bounds of all lines for a surname that spans more than one row.
  const unit=card.width*(selected==='photo'?1:layout.text.scale)/100;
  if(!unit)return;
  e.datas.geometry={layer:selected,unit,
   x:{pointer:e.clientX,offset:layout[selected].x,delta:center('left','right')-card.left-card.width/2},
   y:{pointer:e.clientY,offset:layout[selected].y,delta:center('top','bottom')-card.top-card.height/2}};
 }
 function moveLayer(e){
  const g=e.datas.geometry;
  if(!g||g.layer!==selected||e.isPinch)return;
  for(const key of ['x','y']){
   const axis=g[key];
   const travel=(key==='x'?e.clientX:e.clientY)-axis.pointer;
   const distance=axis.delta+travel;
   const centered=axis.offset-axis.delta/g.unit;
   const gap=Math.abs(distance);
   // Catch within 5px, hold for 10px, then ease back under the finger
   // over the next 20px instead of jumping 10px on release.
   axis.caught=Math.abs(centered)<=100&&gap<30&&
    (gap<=5||(axis.caught??Math.abs(axis.delta)<.1));
   const locked=axis.caught&&gap<=10;
   host.toggleAttribute('data-snap-'+key,locked);
   const pull=axis.caught?Math.min(gap,(30-gap)/2):0;
   const offset=axis.offset+(travel-Math.sign(distance)*pull)/g.unit;
   layout[selected][key]=clamp(locked&&Math.abs(centered)<.01?0:offset,-100,100);
  }
  paint();dirty();
 }
 function target(){return host?.querySelector(selected==='photo'?'.speaker-portrait img':'[data-portrait-line='+selected+']')}
 function paint(){
  if(!host)return;
  for(const [key,selector] of [['text','.speaker-portrait-name'],['photo','.speaker-portrait img'],['name','[data-portrait-line=name]'],['surname','[data-portrait-line=surname]']]){
   const layer=layout[key];
   for(const element of host.querySelectorAll(selector))element.style.transform=`translate(${layer.x}cqi,${layer.y}cqi) scale(${layer.scale})`;
  }
  for(const [key] of axes){
   const value=Math.round(layout[selected][key]*(key==='scale'?100:1));
   const input=host.closest('form').querySelector(`[data-portrait-control=${key}]`);
   input.value=value;
   input.setAttribute('aria-valuetext',value+'%');
   host.closest('form').querySelector(`[data-portrait-output=${key}]`).textContent=value+'%';
  }
  mover?.updateRect();
 }
 function select(layer,event){
  if(!host)return;endDrag();selected=layer;
  host.closest('form').querySelectorAll('[data-layer]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.layer===layer)));
  mover.target=target();paint();
  const controls=host.closest('.portrait-composer').querySelector(selected==='name'?'[name=portraitName]':'[name=portraitSurname]');
  controls.closest('label').hidden=false;
  if(event?.detail>0&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   controls.getAnimations().forEach(animation=>animation.cancel());
   controls.animate([{opacity:.7},{opacity:1}],{duration:150,easing:'cubic-bezier(.23,1,.32,1)'});
  }
 }
 function text(layer,value){
  if(!host)return;
  const form=host.closest('form');
  form.elements[layer==='name'?'portraitName':'portraitSurname'].value=value;
  speaker.portraitText=form.elements.portraitName.value+'\n'+form.elements.portraitSurname.value;
  const label=host.querySelector('.speaker-portrait-name');
  label.innerHTML=speaker.portraitText.split('\n').map((line,index)=>`<span data-portrait-line="${index===0?'name':'surname'}" class="speaker-portrait-line tw:block tw:max-w-full tw:whitespace-nowrap">${esc(line)||'&nbsp;'}</span>`).join('');
  fitPortraitNames(host);mover.target=target();paint();dirty();
 }
 function photo(value){
  if(!host)return;speaker.photo=value;const portrait=host.querySelector('.speaker-portrait');portrait.querySelector('img')?.remove();
  if(value){const img=document.createElement('img');img.src=value;img.className='tw:absolute tw:z-1 tw:inset-x-0 tw:bottom-0 tw:w-full tw:object-contain tw:object-bottom';img.style.transformOrigin='center center';portrait.append(img);img.onload=()=>mover?.updateRect()}
  select(selected);dirty();
 }
 function adjust(key,value){if(!host)return;layout[selected][key]=Number(value)/(key==='scale'?100:1);paint();dirty()}
 function reset(){if(!host)return;layout[selected]=defaults(speaker)[selected];paint();dirty()}
 function value(){return IFM.portraitLayout(layout)}
 window.IFMPortraitEditor={controls,mount,dispose,select,text,photo,adjust,reset,value};
})();
