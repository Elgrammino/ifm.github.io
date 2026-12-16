/* Organizer content editing. Shared writes use the existing authenticated transaction. */
(() => {
 let speakerId='',eventId='',photo='',readingPhoto=false,photoTask=0;
 document.addEventListener('input',event=>{const form=event.target.closest('#speaker-editor,#event-editor');if(form){form.dataset.dirty='true';const status=form.querySelector('.editor-save-status');if(status)status.textContent='Есть изменения'}});
 function confirmLeave(){const form=document.querySelector('#admin-editor :is(#speaker-editor,#event-editor,#plan-editor)');return !form?.dataset.dirty||confirm('Есть несохранённые изменения. Перейти без сохранения?')}
 const input=(name,label,value='',type='text')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}"${name==='name'||name==='title'?' required':''}></label>`;
 const text=(name,label,value='')=>`<label>${label}<textarea name="${name}" rows="4">${esc(value)}</textarea></label>`;
 function photoControls(){
  return '<div class="editor-photo-actions"><label class="editor-upload">Загрузить портрет<input type="file" accept="image/jpeg,image/png,image/webp" onchange="IFMEditor.loadPhoto(this)"></label><button type="button" class="btn g" onclick="IFMEditor.clearPhoto()">Убрать фото</button></div><p id="photo-status" class="editor-status" role="status">PNG или WebP с прозрачным фоном</p>';
 }
 function speakerForm(){
  const all=[...D.speakers.map(s=>({...s,...S.speakers?.[s.id]})),...Object.entries(S.speakers||{}).filter(([id])=>!D.speakers.some(s=>s.id===id)).map(([id,s])=>({...s,id}))];
  photoTask++;readingPhoto=false;
  const s=all.find(s=>s.id===speakerId)||{};
  photo=s.photo||'';
  queueMicrotask(()=>IFMPortraitEditor.mount(s));
  const choices=all.map(s=>'<option value="'+s.id+'"'+(s.id===speakerId?' selected':'')+'>'+esc(s.name)+(s.hidden?' · скрыт':'')+'</option>').join('');
  const identity=input('name','Имя',s.name)+input('cardName','Короткое имя карточки',s.cardName)+input('role','Подпись',s.role);
  const description=text('members','Участники группы, каждый с новой строки',(s.members||[]).join('\n'))+text('bio','Описание',s.bio);
  const products='<details class="editor-section"><summary>Реквизит спикера</summary><div id="speaker-products">'+(s.products||[]).map(productRow).join('')+'</div><button type="button" class="btn g" onclick="IFMEditor.addProduct(this)">Добавить реквизит</button></details>';
  return '<form class="admin-group content-editor" id="speaker-editor" onsubmit="event.preventDefault();IFMEditor.saveSpeaker(this)"><header class="editor-heading"><h2>Карточка спикера</h2><label>Спикер<select onchange="IFMEditor.chooseSpeaker(this.value)"><option value="">Новый спикер</option>'+choices+'</select></label></header><div class="editor-workspace">'+IFMPortraitEditor.controls(photoControls())+'<section class="editor-fields"><h3>О спикере</h3>'+identity+description+products+'<label class="editor-check"><input name="hidden" type="checkbox"'+(s.hidden?' checked':'')+'> Скрыть из списка спикеров</label></section></div><footer class="editor-savebar"><span class="editor-save-status" role="status">Изменения сохранены</span><button class="btn" type="submit">Сохранить спикера</button></footer></form>';
 }
 function eventForm(){
  const all=programEvents(),e=all.find(e=>e.id===eventId)||{day:0,t:'12:00',d:60,type:'lec'};
  return `<form class="admin-group content-editor" id="event-editor" onsubmit="event.preventDefault();IFMEditor.saveEvent(this)"><h2>Редактор лекций и событий</h2><label>Событие<select onchange="IFMEditor.chooseEvent(this.value)"><option value="">Новое событие</option>${all.map(e=>`<option value="${e.id}"${e.id===eventId?' selected':''}>${19+e.day} янв · ${esc(e.title)}</option>`).join('')}</select></label>${input('title','Название',e.title)}<div class="admin-fields admin-pair"><label>День<select name="day">${[19,20,21].map((d,i)=>`<option value="${i}"${i===e.day?' selected':''}>${d} января</option>`).join('')}</select></label>${input('t','Начало',e.t,'time')}${input('d','Длительность в минутах',e.d,'number')}<label>Тип<select name="type">${Object.entries(TY).map(([k,v])=>`<option value="${k}"${k===e.type?' selected':''}>${v}</option>`).join('')}</select></label></div><label>Спикер<select name="sp"><option value="">Без спикера</option>${speakers(true).map(s=>`<option value="${s.id}"${e.sp===s.id?' selected':''}>${esc(s.name)}</option>`).join('')}</select></label>${text('desc','Описание',e.desc)}<label><input name="off" type="checkbox"${S.off[e.id]?' checked':''}> Событие отменено</label><footer class="editor-savebar"><span class="editor-save-status" role="status">Изменения сохранены</span><button class="btn" type="submit">Сохранить событие</button></footer></form><details class="admin-group"><summary>Общий сдвиг и другие инструменты</summary>${adminScreen(true)}</details>`;
 }
 function chooseSpeaker(id){if(!confirmLeave())return; speakerId=id;renderAdminSection()}
 function chooseEvent(id){if(!confirmLeave())return;eventId=id;renderAdminSection()}
 async function saveSpeaker(form){
  if(readingPhoto)return toast('Дождитесь обработки фотографии');
  const values=new FormData(form),id=speakerId||'sp_'+crypto.randomUUID().replaceAll('-','');
  const name=values.get('name').trim();if(!name)return;
  const original={...D.speakers.find(s=>s.id===id),...S.speakers?.[id]};
  const speaker={...original,id,name,cardName:values.get('cardName').trim(),role:values.get('role').trim(),bio:values.get('bio').trim(),members:values.get('members').split('\n').map(s=>s.trim()).filter(Boolean),photo,hidden:values.has('hidden'),portraitText:values.get('portraitName')+'\n'+values.get('portraitSurname'),portraitLayout:IFMPortraitEditor.value()};
  speaker.products=[...form.querySelectorAll('.speaker-product')].map(row=>({
   n:row.querySelector('[name=product-name]').value.trim(),
   d:row.querySelector('[name=product-description]').value.trim(),
   shops:[...row.querySelector('[data-product-shops]').children].map(shop=>({n:shop.querySelector('[name=resource-name]').value.trim(),u:shop.querySelector('[name=resource-url]').value.trim()}))
  }));
  if(speaker.products.some(p=>!p.n||p.shops.some(shop=>!shop.n||!shop.u.startsWith('https://'))))return toast('Проверьте названия реквизита и ссылки https://');
  if(await save('Спикер сохранён',s=>{s.speakers||={};s.speakers[id]=speaker})) {speakerId=id;renderAdminSection()}
 }
 async function saveEvent(form){
  const values=new FormData(form),id=eventId||'ev_'+crypto.randomUUID().replaceAll('-','');
  const e={...programEvents().find(e=>e.id===id),id,title:values.get('title').trim(),day:Number(values.get('day')),t:values.get('t'),d:Number(values.get('d')),type:values.get('type'),sp:values.get('sp'),desc:values.get('desc').trim()};
  if(!e.title||!IFM.validEvent(e))return toast('Проверьте название, время и длительность от 1 до 1440 минут');
  if(await save('Событие сохранено',s=>{s.events||={};s.events[id]=e;s.off[id]=values.has('off')})){eventId=id;renderAdminSection()}
 }
 function clearPhoto(){photoTask++;readingPhoto=false;document.querySelector('#speaker-editor [type=submit]').disabled=false;photo='';IFMPortraitEditor.photo('');document.querySelector('#speaker-editor').dataset.dirty='true';document.getElementById('photo-status').textContent='Фотография убрана. Сохраните карточку.'}
 async function loadPhoto(input){
  const file=input.files[0];if(!file)return;
  if(file.size>20*1024*1024)return toast('Выберите изображение до 20 МБ');
  const task=++photoTask;
  const status=document.getElementById('photo-status');readingPhoto=true;input.closest('form').querySelector('[type=submit]').disabled=true;status.textContent='Обрабатываем фотографию…';
  const url=URL.createObjectURL(file);
  try{
   const img=new Image();img.src=url;await img.decode();
   if(task!==photoTask||!input.isConnected)return;
   const limit=350000;
   let result='';
   // Keep an already optimized WebP intact, including its alpha channel.
   if(file.type==='image/webp'&&file.size<=Math.floor((limit-32)*3/4)){
    result=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)});
    if(!result.startsWith('data:image/webp;base64,')||result.length>limit)result='';
   }
   if(task!==photoTask||!input.isConnected)return;
   if(!result){
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:true});
    const longest=Math.max(img.naturalWidth,img.naturalHeight);
    for(const maxEdge of [768,640,512,448,384,320,256,192]){
     const scale=Math.min(1,maxEdge/longest);
     canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     for(const quality of [.85,.72,.58]){
      const candidate=canvas.toDataURL('image/webp',quality);
      if(/^data:image\/(webp|png);base64,/.test(candidate)&&candidate.length<=limit){result=candidate;break}
      // Safari may return PNG: changing quality cannot reduce PNG size.
      if(candidate.startsWith('data:image/png;'))break;
     }
     if(result)break;
    }
    canvas.width=canvas.height=1;
   }
   if(!result)throw Error('Не удалось оптимизировать фотографию. Попробуйте другое изображение.');
   if(task!==photoTask||!input.isConnected)return;
   photo=result;IFMPortraitEditor.photo(photo);input.closest('form').dataset.dirty='true';status.textContent='Фото подготовлено. Нажмите «Сохранить спикера».';
  }catch(e){status.textContent=e.message||'Не удалось прочитать изображение'}finally{if(task===photoTask){readingPhoto=false;const submit=input.closest('form')?.querySelector('[type=submit]');if(submit)submit.disabled=false;}URL.revokeObjectURL(url)}
 }

 function resourceRow(item={n:'',u:''}){
  return '<div class="admin-resource"><label>Название<input name="resource-name" value="'+esc(item.n)+'" required></label><label>Ссылка<input name="resource-url" type="url" value="'+esc(item.u)+'" placeholder="https://" required></label><button type="button" class="btn g" onclick="this.closest(\'.admin-resource\').remove()">Убрать</button></div>';
 }
 function forumForm(){
  const content=S.forum||D;
  return modeControl()+'<form class="admin-group" onsubmit="event.preventDefault();IFMEditor.saveForum(this)"><h2>О форуме</h2>'+[['links','Ссылки'],['dealers','Дилерская зона']].map(([key,title])=>'<section><h3>'+title+'</h3><div data-resources="'+key+'">'+content[key].map(resourceRow).join('')+'</div><button type="button" class="btn g" onclick="IFMEditor.addResource(this)">Добавить ссылку</button></section>').join('')+'<button class="btn" type="submit">Сохранить раздел</button></form>';
 }
 function addResource(button){button.previousElementSibling.insertAdjacentHTML('beforeend',resourceRow())}
 async function saveForum(form){
  const content={};
  for(const key of ['links','dealers']){
   content[key]=[...form.querySelector('[data-resources='+key+']').children].map(row=>({n:row.querySelector('[name=resource-name]').value.trim(),u:row.querySelector('[name=resource-url]').value.trim()}));
   if(content[key].some(item=>!item.n||!item.u.startsWith('https://')))return toast('Укажите название и ссылку https:// для каждой строки');
  }
  await save('Раздел «О форуме» сохранён',s=>{s.forum=content});
 }

 function productRow(product={n:'',d:'',shops:[]}){
  return '<div class="speaker-product">'+input('product-name','Название реквизита',product.n)+text('product-description','Описание',product.d)+'<div data-product-shops>'+product.shops.map(resourceRow).join('')+'</div><button class="btn g" type="button" onclick="IFMEditor.addResource(this)">Добавить магазин</button><button class="btn g" type="button" onclick="this.closest(\'.speaker-product\').remove()">Убрать реквизит</button></div>';
 }
 function addProduct(button){button.previousElementSibling.insertAdjacentHTML('beforeend',productRow())}

 function modeControl(){
  const live=S.mode==='live';
  return '<section class="admin-group"><h2>Режим приложения</h2><p class="m">'+(live?'Режим участников включён. До первого события на экране «Сейчас» отображается обратный отсчёт.':'Сейчас включён предпросмотр форума с демонстрационной лекцией.')+'</p><button type="button" class="btn" onclick="IFMEditor.setMode(\''+(live?'demo':'live')+'\')">'+(live?'Вернуть предпросмотр':'Открыть для участников')+'</button></section>';
 }
 async function setMode(mode){
  if(!confirm(mode==='live'?'Включить режим участников на всех устройствах?':'Вернуть демонстрационную лекцию до начала форума?'))return;
  await save('Режим приложения изменён',state=>{if(mode==='live')state.mode='live';else delete state.mode});
 }
 window.IFMEditor={setMode,addProduct,confirmLeave,forumForm,addResource,saveForum,speakerForm,eventForm,chooseSpeaker,chooseEvent,saveSpeaker,saveEvent,loadPhoto,clearPhoto};
})();
