/* One transaction per day. Keep the event ids used by notes, stars and links. */
window.IFMPlan = (() => {
 let selected, snapshot;
 const clock = n => new Date(((n % 1440 + 1440) % 1440)*60000).toISOString().slice(11,16);
 const absolute = (e, state) => e.day*1440 + hm(e.t) + state.shift;
 const stamp = (state, day) => JSON.stringify([state.shift,programEvents(state)
  .filter(e=>e.day===day)
  .map(e=>[e.id,e.title,e.t,e.d,!!state.off[e.id],state.live[e.id]||null])]);
 function getDay(state,day){
  const events=build(state).filter(e=>e.day===day);
  const rows=events.map(e=>{
   const start=hm(e.t)+state.shift;
   const actual=Math.round((e.ts-forumDays[day])/60000);
   const finish=Math.round((e.end-forumDays[day])/60000);
   return {id:e.id,title:e.title,off:!!state.off[e.id],start,end:start+e.d,actual,finish,
    ownShift:!!e.mark.start || e.mark.delay>0,clearShift:false,changed:start!==actual||start+e.d!==finish};
  });
  return {day,rows,version:stamp(state,day),shift:state.shift};
 }
 function validate(state,base,rows){
  const errors=new Map(), slots=[];
  for(const row of rows){
   const {id,start,end}=row;
   if(typeof row.title!=='string'||!row.title.trim())
    errors.set(id,'Введите название события.');
   else if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=1440)
    errors.set(id,'Укажите начало и конец в пределах выбранной даты.');
   else if(start-base.shift<0||start-base.shift>=1440)
    errors.set(id,'Это время выходит за границы дня из-за общего сдвига.');
   else if(end<=start||end-start>1440)
    errors.set(id,'Проверьте конец и отметку «На следующий день».');
   else if(!row.off)slots.push({...row,from:base.day*1440+start,to:base.day*1440+end});
  }
  for(const e of programEvents(state)){
   if(e.day===base.day||state.off[e.id])continue;
   const from=absolute(e,state);
   slots.push({...e,from,to:from+e.d,other:true});
  }
  for(const a of slots){
   if(a.other)continue;
   const b=slots.find(b=>a!==b&&a.from<b.to&&b.from<a.to);
   if(b)errors.set(a.id,'Пересечение с «'+b.title+'» ('+clock(b.from)+'–'+clock(b.to)+')');
  }
  return errors;
 }
 function apply(state,base,rows){
  if(stamp(state,base.day)!==base.version)
   throw new AdminEditError('Расписание уже изменилось. Обновите день и проверьте время.');
  if(rows.length!==base.rows.length||rows.some((r,i)=>r.id!==base.rows[i].id||r.off!==base.rows[i].off))
   throw new AdminEditError('Состав дня изменился. Загрузите день заново.');
  const errors=validate(state,base,rows);
  if(errors.size)throw new AdminEditError(errors.values().next().value);
  const events=new Map(programEvents(state).map(e=>[e.id,e]));
  for(const {id,title,start,end,clearShift} of rows){
   const e=events.get(id),t=clock(start-state.shift),d=end-start;
   if(t!==e.t||d!==e.d||title.trim()!==e.title){
    state.events||={};
    state.events[id]={...e,title:title.trim(),t,d};
   }
   if(clearShift && state.live[id]){
    const mark=state.live[id];
    delete mark.start;
    delete mark.delay;
    if(!Object.keys(mark).length)delete state.live[id];
   }
  }
 }
 const range=(a,b)=>clock(a)+'–'+clock(b)+(b>=1440?' (+1 день)':'');
 function form(){
  selected??=currentForumDay();
  snapshot=getDay(S,selected);
  const {rows,shift}=snapshot;
  return `<form id="plan-editor" class="admin-group" oninput="IFMPlan.check(this)" onchange="IFMPlan.check(this)" onsubmit="event.preventDefault();IFMPlan.publish(this)">
   <div class="admin-summary"><h2>Расписание</h2><small>МСК</small></div>
   <div class="plan-days" role="group" aria-label="День форума">${forumDays.map((t,i)=>`<button type="button" class="btn g" aria-pressed="${selected===i}" onclick="IFMPlan.choose(${i})">${19+i} янв</button>`).join('')}</div>
   <p>Публикация изменит только отредактированные поля. Фактическое начало и окончание сохранятся.</p>
   ${shift?`<p>Время уже учитывает общий сдвиг (${shift} мин).</p>`:''}
   ${rows.some(r=>r.changed)?'<button type="button" class="btn g" onclick="IFMPlan.adopt(this.form)">Взять время участников</button>':''}
   ${rows.map((r,i)=>`<section class="plan-row" role="group" aria-labelledby="plan-${i}">
    <h3 id="plan-${i}">${esc(r.title)}${r.off?' · Отменено':''}</h3>
    <label>Название события<input type="text" data-plan-title required value="${esc(r.title)}"></label>
    <small>План ${range(r.start,r.end)}${r.changed?'<br>У участников '+range(r.actual,r.finish):''}</small>
    <div class="plan-times"><label>Начало<input data-plan-start type="time" required value="${clock(r.start)}"></label><label>Конец<input data-plan-end type="time" required value="${clock(r.end)}"></label></div>
    <label class="plan-next"><input data-plan-next type="checkbox"${r.end>=1440?' checked':''}>Конец на следующий день</label>
    ${r.ownShift?'<label class="plan-next"><input data-plan-clear-shift type="checkbox">Снять сдвиг этого события</label>':''}
    ${r.ownShift||r.changed?'<small>Время участников также зависит от предыдущих событий и фактических отметок.</small>':''}
    <small class="plan-alert" role="alert"></small>
   </section>`).join('')||'<p>Добавьте события в разделе «Программа».</p>'}
   <p class="plan-status" role="status"></p>
   <button class="btn" type="submit" disabled>Опубликовать ${19+selected} января</button>
   <button class="btn g" type="button" onclick="IFMPlan.choose(${selected})">Загрузить день заново</button>
  </form>`;
 }
 function choose(day){
  if(saving||!IFMEditor.confirmLeave())return;
  selected=day;
  renderAdminSection();
  document.querySelector('#plan-editor')?.scrollIntoView({block:'start'});
 }
 function adopt(form){
  if(form.dataset.dirty&&!confirm('Заменить черновик временем, которое видят участники?'))return;
  const rows=snapshot.rows;
  if(rows.some(r=>r.actual<0||r.actual>=1440||r.finish<=r.actual||r.finish-r.actual>1440))
   return toast('Проверьте время вручную. Есть события за границей дня или с нулевой длительностью.');
  form.querySelectorAll('.plan-row').forEach((node,i)=>{
   const r=rows[i],start=node.querySelector('[data-plan-start]'),end=node.querySelector('[data-plan-end]'),next=node.querySelector('[data-plan-next]');
   const clear=node.querySelector('[data-plan-clear-shift]');
   // An adopted delay is already included in the new duration.
   if(clear)clear.checked=true;
   start.value=clock(r.actual);end.value=clock(r.finish);next.checked=r.finish>=1440;
  });
  check(form);
 }
 function check(form){
  const nodes=[...form.querySelectorAll('.plan-row')];
  const rows=nodes.map((node,i)=>{
   const a=node.querySelector('[data-plan-start]'),b=node.querySelector('[data-plan-end]'),c=node.querySelector('[data-plan-next]');
   const title=node.querySelector('[data-plan-title]').value.trim(),clearShift=!!node.querySelector('[data-plan-clear-shift]')?.checked;
   return {...snapshot.rows[i],title,clearShift,start:a.value?hm(a.value):NaN,end:b.value?hm(b.value)+(c.checked?1440:0):NaN};
  });
  const errors=validate(S,snapshot,rows);
  const dirty=rows.some((r,i)=>r.start!==snapshot.rows[i].start||r.end!==snapshot.rows[i].end||r.title!==snapshot.rows[i].title||r.clearShift);
  if(dirty)form.dataset.dirty='true';else delete form.dataset.dirty;
  nodes.forEach((node,i)=>{
   const error=errors.get(rows[i].id);
   node.querySelector('.plan-alert').textContent=error||'';
   node.querySelector('[data-plan-title]').setAttribute('aria-invalid',String(!rows[i].title));
   node.querySelectorAll('input[type=time]').forEach(input=>input.setAttribute('aria-invalid',String(!!error && !!rows[i].title)));
  });
  const stale=stamp(S,snapshot.day)!==snapshot.version;
  form.querySelector('.plan-status').textContent=stale?'Данные изменились. Загрузите день заново.':errors.size?'Проверьте отмеченные события.':dirty?'Черновик · участники пока видят прежнее расписание.':'';
  form.querySelector('[type=submit]').disabled=saving||stale||!!errors.size||!dirty;
  return rows;
 }
 async function publish(form){
  const base=snapshot,rows=check(form);
  if(form.querySelector('[type=submit]').disabled)return;
  const clear=rows.filter(r=>r.clearShift).map(r=>r.title);
  const list=rows.slice().sort((a,b)=>a.start-b.start).map(r=>range(r.start,r.end)+'  '+r.title+(r.off?' (отменено)':''));
  if(!confirm('Опубликовать расписание на '+(19+base.day)+' января, МСК?\n\n'+list.join('\n')+
    (clear.length?'\n\nСнимется сдвиг: '+clear.join('; ')+'.':'')+'\nНовости о переносе не будет.'))return;
  await save('Расписание на '+(19+base.day)+' января опубликовано',state=>apply(state,base,rows));
 }
 return {form,choose,adopt,check,publish,getDay,apply};
})();
