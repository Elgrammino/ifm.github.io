/* Live, layered portrait composition. Coordinates are percentages of the square. */
(() => {
 let host, mover, observer, resizeObserver, layout, selected='photo', speaker;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 function defaults(s){
  const shifts={umid:[1.05,8.1],mind:[1.04,9.72],duo:[1.05,7.29],artak:[1.06,9.72]};
  const [scale,y]=shifts[s.id]||[1,0];
  return {text:{x:0,y:0,scale:1},photo:{x:0,y,scale}};
 }
 function controls(upload=''){
  return `<section class="portrait-composer"><h3>Композиция карточки</h3><div id="portrait-editor-stage" class="portrait-editor-stage"></div>${upload}<div class="portrait-layer-switch" role="group" aria-label="Редактируемый слой"><button type="button" class="btn g" data-layer="text" onclick="IFMPortraitEditor.select('text',event)">Текст</button><button type="button" class="btn g" data-layer="photo" onclick="IFMPortraitEditor.select('photo',event)">Фото</button></div><label>Надпись за спикером<textarea name="portraitText" rows="3" oninput="IFMPortraitEditor.text(this.value)"></textarea></label>${[['x','По горизонтали',-100,100],['y','По вертикали',-100,100],['scale','Размер',20,300]].map(([key,title,min,max])=>`<label>${title}<output data-portrait-output="${key}"></output><input type="range" data-portrait-control="${key}" min="${min}" max="${max}" step="1" oninput="IFMPortraitEditor.adjust('${key}',this.value)"></label>`).join('')}<button type="button" class="btn g" onclick="IFMPortraitEditor.reset()">Сбросить положение слоя</button></section>`;
 }
 function dispose(){mover?.destroy();observer?.disconnect();resizeObserver?.disconnect();mover=observer=undefined;host=undefined}
 function dirty(){const form=host?.closest('form');if(!form)return;form.dataset.dirty='true';const status=form.querySelector('.editor-save-status');if(status)status.textContent='Есть изменения'}
 function mount(s){
  dispose();host=document.getElementById('portrait-editor-stage');if(!host)return;
  speaker={...s};layout=s.portraitLayout?IFM.portraitLayout(s.portraitLayout):defaults(s);
  const field=host.closest('form').elements.portraitText;
  field.value=typeof s.portraitText==='string'?s.portraitText:portraitLines(speakerCardName(s)).join('\n');
  speaker.portraitText=field.value;
  host.innerHTML=stagePortrait({...speaker,portraitLayout:layout},'detail');fitPortraitNames(host);
  mover=new Moveable(host,{target:null,draggable:true,dragTarget:host,scalable:true,pinchable:true,keepRatio:true,origin:false,renderDirections:['nw','ne','sw','se'],throttleDrag:0,throttleScale:0});
  mover.on('dragStart',e=>e.set([layout[selected].x*width()/100,layout[selected].y*width()/100]));
  mover.on('drag',e=>{layout[selected].x=clamp(e.beforeTranslate[0]/width()*100,-100,100);layout[selected].y=clamp(e.beforeTranslate[1]/width()*100,-100,100);paint();dirty()});
  mover.on('scaleStart',e=>e.set([layout[selected].scale,layout[selected].scale]));
  mover.on('scale',e=>{layout[selected].scale=clamp(e.scale[0],.2,3);paint();dirty()});
  observer=new MutationObserver(()=>{if(host&&!host.isConnected)dispose()});observer.observe(document.body,{childList:true,subtree:true});
  resizeObserver=new ResizeObserver(()=>mover?.updateRect());
  resizeObserver.observe(host);
  select('photo');
 }
 function width(){return host.querySelector('.speaker-portrait').getBoundingClientRect().width||1}
 function target(){return host?.querySelector(selected==='text'?'.speaker-portrait-name':'.speaker-portrait img')}
 function paint(){
  if(!host)return;
  for(const [key,selector] of [['text','.speaker-portrait-name'],['photo','.speaker-portrait img']]){
   const element=host.querySelector(selector);if(!element)continue;
   const layer=layout[key];element.style.transform=`translate(${layer.x}cqi,${layer.y}cqi) scale(${layer.scale})`;
  }
  for(const key of ['x','y','scale']){
   const value=Math.round(layout[selected][key]*(key==='scale'?100:1));
   host.closest('form').querySelector(`[data-portrait-control=${key}]`).value=value;
   host.closest('form').querySelector(`[data-portrait-output=${key}]`).value=value+'%';
  }
  mover?.updateRect();
 }
 function select(layer,event){
  if(!host)return;selected=layer;
  host.closest('form').querySelectorAll('[data-layer]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.layer===layer)));
  mover.target=target();paint();
  const controls=host.closest('.portrait-composer').querySelector('[name=portraitText]');
  controls.closest('label').hidden=false;
  if(event?.detail>0&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   controls.getAnimations().forEach(animation=>animation.cancel());
   controls.animate([{opacity:.7},{opacity:1}],{duration:150,easing:'cubic-bezier(.23,1,.32,1)'});
  }
 }
 function text(value){
  if(!host)return;speaker.portraitText=value;
  host.closest('form').elements.portraitText.value=value;
  const label=host.querySelector('.speaker-portrait-name');label.innerHTML=value.split('\n').map(line=>`<span class="speaker-portrait-line tw:block tw:max-w-full tw:whitespace-nowrap">${esc(line)||'&nbsp;'}</span>`).join('');fitPortraitNames(host);paint();dirty();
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
