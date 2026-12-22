const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const api=require('../assets/js/storage'),root=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const script=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function backend(v={}){return {getItem:k=>Object.hasOwn(v,k)?v[k]:null,setItem:(k,x)=>v[k]=x}}
test('corrupt and blocked storage recover without losing in-session notes',()=>{
 assert.equal(api.storage(backend({'ifm2027:/:s':'{'}),'/')('s'),null);
 let warnings=0;const s=api.storage({getItem(){throw Error()},setItem(){throw Error()}},'/',()=>warnings++);
 assert.equal(s('s'),null);s('notes',{a3:'Заметка'});s('fav',{a3:true});assert.equal(s('notes').a3,'Заметка');assert.equal(warnings,1);
});
test('only identified IFM legacy data is migrated',()=>{
 assert.deepEqual(api.storage(backend({d:JSON.stringify(data),notes:'{"a3":"Текст"}'}),'/')('notes'),{a3:'Текст'});
 assert.equal(api.storage(backend({notes:'{"a3":"Чужое"}'}),'/')('notes'),null);
});
test('partial state and invalid event input recover',()=>{
 assert.deepEqual(api.state({shift:'bad',off:null,add:[{}],news:[{}]}),{shift:0,off:{},add:[],live:{},prod:[],news:[]});
 assert.ok(data.events.every(api.validEvent));assert.equal(api.validEvent({...data.events[0],t:'25:00'}),false);assert.equal(api.validEvent({...data.events[0],d:-1}),false);
});
function app(response,values={},serviceWorker,options={}){
 const classes=new Set(['loading']);
 const elements=Object.fromEntries(['#v','#nv','#sh','#sheet-backdrop','#splash','#app-scroll','#install','#install-ios','#install-android','#install-desktop','#demo-notice','#resume-offer','#resume-label'].map(k=>[k,{innerHTML:'',style:{},scrollTop:k==='#app-scroll'?120:0,classList:{add(n){this.value=n}},setAttribute(){},remove(){this.removed=true}}]));
 const ctx={URL,window:{scrollY:120,innerWidth:390,listeners:{},addEventListener(k,fn){this.listeners[k]=fn}},history:{pushState(){},back(){}},IFM:api,IFM_REMOTE:()=>({ready:false}),localStorage:backend(values),location:{pathname:'/ifm.github.io/',href:'https://example.com/ifm.github.io/'+(options.search||'')},document:{querySelector:k=>elements[k],querySelectorAll:()=>options.navButtons||[],createElement:()=>({setAttribute(){},remove(){},classList:{add(){}}}),body:{style:{},classList:{contains:n=>classes.has(n),add:n=>classes.add(n),remove:n=>classes.delete(n)},append(){}},addEventListener(){}},navigator:{serviceWorker,...options.navigator},fetch:async()=>response,setTimeout(fn,delay){(ctx.timers??=[]).push({fn,delay});return ctx.timers.length},setInterval:()=>0,clearTimeout(id){if(ctx.timers?.[id-1])ctx.timers[id-1].cancelled=true},scrollTo(x,y){ctx.lastScroll=[x,y]},console};
 const sheet=elements['#sh'];sheet.listeners={};sheet.clientWidth=390;sheet.addEventListener=(name,fn)=>sheet.listeners[name]=fn;sheet.setPointerCapture=()=>{};
 vm.createContext(ctx);vm.runInContext(script,ctx);return {ctx,elements};
}
const flush=()=>new Promise(r=>setImmediate(r));
test('loader waits for program and reveals either content or retry screen',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r),appWithData=app(pending);
 assert.equal(appWithData.ctx.document.body.classList.contains('loading'),true);
 resolve({ok:true,json:async()=>data});await flush();
 assert.match(appWithData.elements['#v'].innerHTML,/Международный форум/);
 assert.equal(appWithData.ctx.document.body.classList.contains('loading'),true);
 appWithData.ctx.timers.find(t=>!t.cancelled&&t.delay<=480).fn();
 assert.equal(appWithData.ctx.document.body.classList.contains('app-ready'),true);
 assert.equal(appWithData.elements['#splash'].classList.value,'done');
 const stalled=app(new Promise(()=>{}));stalled.ctx.timers.find(t=>t.delay===10000).fn();
 assert.match(stalled.elements['#v'].innerHTML,/Программа загружается слишком долго/);
 stalled.ctx.timers.find(t=>t.delay<=480).fn();
 assert.equal(stalled.ctx.document.body.classList.contains('app-ready'),true);
});
test('home announcement follows live schedule, cancellation and favourites',async()=>{
 const actualProgramme={...data,showcaseEvent:null};
 const {ctx,elements}=app({ok:true,json:async()=>actualProgramme});await flush();
 assert.match(elements['#v'].innerHTML,/class="ann"/);
 assert.match(elements['#v'].innerHTML,/Регистрация участников/);
 assert.match(elements['#v'].innerHTML,/О событии/);
 vm.runInContext("star('a1')",ctx);
 assert.match(elements['#v'].innerHTML,/aria-pressed="true">В расписании/);
 const state={'ifm2027:/ifm.github.io/:s':JSON.stringify({shift:0,off:{a1:true},add:[],news:[]})};
 const cancelled=app({ok:true,json:async()=>actualProgramme},state);await flush();
 assert.match(cancelled.elements['#v'].innerHTML,/<section class="ann"[^>]*>[\s\S]*?<h2>Открытие форума<\/h2>/);
 assert.doesNotMatch(cancelled.elements['#v'].innerHTML,/<h2>Регистрация участников<\/h2>/);
});
test('empty program, missing speaker fields and long content stay usable',async()=>{
 const empty=app({ok:true,json:async()=>({events:[],speakers:[],links:[],dealers:[]})});await flush();
 assert.match(empty.elements['#v'].innerHTML,/Программа скоро появится/);
 vm.runInContext("go('prog')",empty.ctx);assert.match(empty.elements['#v'].innerHTML,/Расписание пока не опубликовано/);
 vm.runInContext("go('sp')",empty.ctx);assert.match(empty.elements['#v'].innerHTML,/Информация о спикерах скоро появится/);
 const worst={events:[{...data.events[0],title:'Демонстрация невероятных иллюзий с очень длинным названием и дополнительными пояснениями для посетителей форума'}],speakers:[{id:'long',name:'👩🏽‍💻 Александра Вишневская-Ковальчук',photo:'missing.jpg',products:[{n:'Набор реквизита'}]},{id:'blank'}],links:[],dealers:[]};
 const a=app({ok:true,json:async()=>worst});await flush();
 vm.runInContext("go('sp')",a.ctx);
 assert.match(a.elements['#v'].innerHTML,/Александра Вишневская-Ковальчук/);
 assert.match(a.elements['#v'].innerHTML,/Имя спикера уточняется/);
 assert.match(a.elements['#v'].innerHTML,/onerror="this.remove\(\)"/);
 assert.doesNotMatch(a.elements['#v'].innerHTML,/undefined/);
 vm.runInContext("openSp('long')",a.ctx);
 assert.match(a.elements['#sh'].innerHTML,/Ссылка появится позже/);
 assert.match(a.elements['#sh'].innerHTML,/Выступления спикера пока не добавлены/);
 const newsState={'ifm2027:/ifm.github.io/:s':JSON.stringify({shift:0,off:{},add:[],news:[{t:' ',x:'',ts:Date.now()}]})};
 const newsApp=app({ok:true,json:async()=>worst},newsState);await flush();
 assert.equal(vm.runInContext("V.news();seen",newsApp.ctx),0);
 vm.runInContext("go('news')",newsApp.ctx);
 assert.equal(vm.runInContext("seen===S.news[0].ts",newsApp.ctx),true);
 assert.match(newsApp.elements['#v'].innerHTML,/Обновление программы/);
 assert.doesNotMatch(newsApp.elements['#v'].innerHTML,/<p style="margin:6px 0"><\/p>/);
});
test('short tabs keep navigation outside scroll area; sheet restores its scroll position',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data});await flush();
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(html.indexOf('<nav id="nv"')>html.indexOf('<div id="tab-preview"'));
 assert.match(html,/body\{position:relative;[^}]*height:100dvh/);
 assert.match(html,/body:not\(\.install-view\)\{display:flex;flex-direction:column;height:100dvh\}/);
 assert.match(html,/body\.installed:not\(\.install-view\)\{height:100lvh\}/);
 assert.match(html,/\.app-scroll\{flex:1 1 auto;min-height:0;[^}]*overflow-y:auto/);
 assert.match(html,/nav\{position:relative;flex:none;/);
 vm.runInContext("openEv('a1')",ctx);
 assert.equal(elements['#app-scroll'].style.overflowY,'hidden');
 assert.equal(elements['#sh'].style.display,'block');
 vm.runInContext('closeSh()',ctx);
 assert.equal(elements['#app-scroll'].style.overflowY,'');assert.equal(elements['#app-scroll'].scrollTop,120);
 vm.runInContext("openEv('a1')",ctx);ctx.window.listeners.popstate();
 assert.equal(elements['#sh'].style.display,'none');assert.equal(elements['#app-scroll'].style.overflowY,'');
 vm.runInContext("go('notes')",ctx);assert.equal(elements['#app-scroll'].scrollTop,0);
 vm.runInContext("go('news')",ctx);assert.match(elements['#v'].innerHTML,/Новости/);
});
test('program, speaker, saved note and favourite render',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data},{'ifm2027:/ifm.github.io/:notes':'{"a3":"Сохранено"}'});await flush();
 assert.match(elements['#v'].innerHTML,/Международный форум/);vm.runInContext("go('prog');star('a3');openEv('a3')",ctx);
 assert.match(elements['#v'].innerHTML,/<button type="button" class="schedule-event"/);
 assert.match(elements['#v'].innerHTML,/<\/button><button type="button" class="st /);
 assert.match(elements['#v'].innerHTML,/aria-pressed="true"/);
 assert.match(elements['#sh'].innerHTML,/Сохранено/);assert.match(elements['#sh'].innerHTML,/В расписании/);
 vm.runInContext("openSp('umid')",ctx);assert.match(elements['#sh'].innerHTML,/Умид Миргасанов/);
});
test('HTTP failure gives recovery screen or valid cached program',async()=>{
 const f=app({ok:false,status:404});await flush();assert.match(f.elements['#v'].innerHTML,/Программа не загрузилась/);
 const c=app({ok:false,status:503},{'ifm2027:/ifm.github.io/:d':JSON.stringify(data)});await flush();assert.match(c.elements['#v'].innerHTML,/Международный форум/);
});
test('worker preserves other apps and serves cached data offline',async()=>{
 const handlers={},deleted=[],scope='https://example.com/ifm.github.io/';
 const ctx={URL,Response,Set,Error,self:{registration:{scope},clients:{claim:async()=>{}},addEventListener:(k,f)=>handlers[k]=f},caches:{keys:async()=>['other-app','ifm2027:'+scope+':old','ifm2027:'+scope+'demo/:demo-11','ifm2027:https://example.com/other/:old'],delete:async k=>deleted.push(k),open:async()=>({match:async()=>new Response('cached')})},fetch:async()=>{throw Error('offline')}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),ctx);let p;
 handlers.activate({waitUntil:x=>p=x});await p;assert.deepEqual(deleted,['ifm2027:'+scope+':old','ifm2027:'+scope+'demo/:demo-11']);
 handlers.fetch({request:{url:scope+'data.json',method:'GET'},respondWith:x=>p=x});assert.equal(await(await p).text(),'cached');
});

test('legacy install pages can activate the fix without switching an open app',async()=>{
 const scope='https://example.com/ifm.github.io/',handlers={};
 let clients=[],previous='app-35',activations=0;
 const self={
  registration:{scope},clients:{matchAll:async()=>clients.map(url=>({url}))},
  skipWaiting:async()=>{activations++},addEventListener:(key,handler)=>handlers[key]=handler
 };
 const caches={keys:async()=>['ifm2027:'+scope+':'+previous],open:async()=>({addAll:async()=>{}})};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),{URL,Request,Set,self,caches});
 async function install(urls){
  clients=urls;
  let pending;
  handlers.install({waitUntil:promise=>pending=promise});
  await pending;
 }
 await install([scope,scope+'index.html']);
 await install([scope,scope+'?app=1']);
 await install([scope+'?preview=lecture']);
 assert.equal(activations,0);
 await install([scope,'https://example.com/other/']);
 assert.equal(activations,1);
 previous='app-41';
 await install([scope]);
 assert.equal(activations,1,'later builds use the visible update button');
});

test('reorganized assets resolve and are available to the offline installer',async()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
 const references=[...html.matchAll(/(?:src|href)="([^"$]+)"|url\(([^)]+)\)/g)]
   .map(m=>m[1]||m[2]).filter(p=>p.startsWith('assets/')||p==='manifest.json');
 references.push(...manifest.icons.map(i=>i.src),...data.speakers.map(s=>s.photo).filter(Boolean));
 let assets;
 const scope='https://example.com/ifm.github.io/',handlers={};
 let skipCount=0, previousCaches=[];
 const ctx={URL,Request,Set,Error,self:{registration:{scope},skipWaiting:async()=>{skipCount++},addEventListener:(k,f)=>handlers[k]=f},caches:{keys:async()=>previousCaches,open:async()=>({addAll:async requests=>{
  assert.ok(requests.every(request=>request.cache==='reload'));
  assets=requests.map(request=>'./'+request.url.slice(scope.length));
 }})}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),ctx);
 let install;handlers.install({waitUntil:p=>install=p});await install;
 assert.equal(skipCount,0);
 handlers.message({data:{type:'OTHER'},waitUntil:()=>assert.fail('Unrelated message was handled')});
 let activation;handlers.message({data:{type:'IFM_ACTIVATE_UPDATE'},waitUntil:p=>activation=p});
 await activation;assert.equal(skipCount,1);
 previousCaches=['ifm2027:'+scope+':app-22'];
 handlers.install({waitUntil:p=>install=p});await install;
 assert.equal(skipCount,1,'a version with an update button waits for user approval');
 previousCaches=['ifm2027:'+scope+':app-15'];
 handlers.install({waitUntil:p=>install=p});await install;
 assert.equal(skipCount,2,'the version without a button can migrate automatically');
 for(const file of assets)assert.ok(fs.existsSync(path.join(root,file==='./'?'index.html':file)),file+' missing from disk');
 for(const file of references){assert.ok(fs.existsSync(path.join(root,file)),file+' missing');assert.ok(assets.includes('./'+file),file+' missing from offline cache');}
 assert.equal(data.speakers.filter(s=>s.photo&&!s.photo.startsWith('assets/participants/')).length,0);
 assert.equal(fs.existsSync(path.join(root,'demo')),false);
});

test('opening main unregisters only the retired demo worker',async()=>{
 const removed=[],base='https://example.com/ifm.github.io/';
 const worker={register:async()=>({}),getRegistrations:async()=>[base,base+'demo/','https://example.com/other/demo/'].map(scope=>({scope,unregister:async()=>removed.push(scope)}))};
 app({ok:true,json:async()=>data},{},worker);await flush();
 assert.deepEqual(removed,[base+'demo/']);
});

test('QR shows platform-appropriate installation and the installed app opens home',async()=>{
 const response={ok:true,json:async()=>data};
 const ios=app(response,{},undefined,{navigator:{userAgent:'iPhone'}});
 assert.equal(ios.elements['#install'].hidden,false);
 assert.equal(ios.elements['#install-ios'].hidden,false);
 assert.equal(ios.elements['#install-android'].hidden,true);
 const android=app(response,{},undefined,{navigator:{userAgent:'Android'}});
 assert.equal(android.elements['#install-ios'].hidden,true);
 assert.equal(android.elements['#install-android'].hidden,false);
 const desktop=app(response,{},undefined,{navigator:{userAgent:'Mozilla Windows'}});
 assert.equal(desktop.elements['#install-desktop'].hidden,false);
 assert.equal(desktop.elements['#install-android'].hidden,true);
 const installed=app(response,{},undefined,{navigator:{standalone:true}});
 assert.equal(installed.ctx.document.body.classList.contains('install-view'),false);
 await flush();assert.match(installed.elements['#v'].innerHTML,/<h1>Сейчас<\/h1>/);
});
test('lecture preview isolates old notes and sheet swipe accepts only qualifying right gestures',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data},{d:JSON.stringify(data),notes:'{"b5":"Private note"}'},undefined,{search:'?preview=lecture'});
 await flush();
 assert.match(elements['#v'].innerHTML,/Идёт сейчас[\s\S]*Asi Wind/);
 vm.runInContext("openEv('b5')",ctx);
 const sheet=elements['#sh'];
 assert.doesNotMatch(sheet.innerHTML,/Private note/);
 const {pointerdown,pointermove,pointerup}=sheet.listeners;
 const gesture=(start,end,ms)=>{
  const seed={pointerId:1,isPrimary:true,pointerType:'touch',clientY:150,target:{closest:()=>null},timeStamp:0};
  pointerdown({...seed,clientX:start});pointermove({...seed,clientX:end,timeStamp:ms-10});
  pointerup({...seed,clientX:end,type:'pointerup',timeStamp:ms});
 };
 gesture(15,190,210);assert.equal(sheet.style.display,'block');
 gesture(50,85,350);assert.equal(sheet.style.display,'block');assert.equal(sheet.style.transform,'');
 gesture(50,220,300);assert.equal(sheet.style.display,'none');
});

const at=s=>"Date.now=()=>Date.parse('"+s+"+03:00')";
async function live(state){
 const a=app({ok:true,json:async()=>data},{'ifm2027:/ifm.github.io/:s':JSON.stringify({shift:0,off:{},add:[],news:[],...state})});await flush();return a;
}
const times=(ctx,ids)=>JSON.parse(vm.runInContext('JSON.stringify(EV().filter(e=>'+JSON.stringify(ids)+'.includes(e.id)).map(e=>[e.id,new Date(e.ts+10800000).toISOString().slice(11,16),e.eta,e.unknown]))',ctx));
test('delay keeps planned pauses, finishing recalculates from the actual end',async()=>{
 const a=await live({live:{a5:{delay:30}}});
 assert.deepEqual(times(a.ctx,['a5','a6']),[['a5','13:30','',false],['a6','16:15','estimate',false]]);
 const end=Date.parse('2027-01-19T15:40:00+03:00');
 const b=await live({live:{a5:{ended:end}}});
 assert.equal(times(b.ctx,['a6'])[0][1],'15:55');
 const c=await live({live:{a5:{ended:Date.parse('2027-01-19T16:10:00+03:00')}}});
 assert.deepEqual(times(c.ctx,['a6']),[['a6','16:25','moved',false]]);
 vm.runInContext('S.live.a6={start:"15:30"}',c.ctx);
 assert.equal(times(c.ctx,['a6'])[0][1],'16:10');
 vm.runInContext('S.live.a6={start:"16:15"}',c.ctx);
 assert.equal(times(c.ctx,['a6'])[0][1],'16:15');
 vm.runInContext('S=IFM.state({live:{a6:{start:"15:30"}}})',c.ctx);
 assert.equal(times(c.ctx,['a6'])[0][1],'15:30');
});
test('expired forecast shows uncertainty and keeps previous event current',async()=>{
 const a=await live({live:{a5:{started:Date.parse('2027-01-19T13:30:00+03:00'),delay:30}}});
 vm.runInContext(at('2027-01-19T16:10:00')+';go("home")',a.ctx);
 assert.match(a.elements['#v'].innerHTML,/Ориентировочно в 16:15/);
 vm.runInContext(at('2027-01-19T16:30:00'),a.ctx);
 assert.equal(vm.runInContext('EV().find(e=>e.id==="a5").live',a.ctx),true);
 assert.equal(vm.runInContext('EV().find(e=>e.id==="a6").unknown',a.ctx),true);
 vm.runInContext('go("home");openEv("a6")',a.ctx);
 assert.match(a.elements['#v'].innerHTML,/Время уточняется/);
 assert.doesNotMatch(a.elements['#v'].innerHTML,/16:15/);
 assert.match(a.elements['#sh'].innerHTML,/Время уточняется/);
 assert.doesNotMatch(a.elements['#sh'].innerHTML,/16:15/);
 const scheduleRow=vm.runInContext('scheduleEntry(EV().find(e=>e.id==="a6"))',a.ctx);
 assert.match(scheduleRow,/Время уточняется/);
 assert.doesNotMatch(scheduleRow,/16:15/);
});
test('export groups notes by day with speaker, keeps free and orphaned notes',async()=>{
 const a=await live({});
 vm.runInContext("saveNote('a3','Про ментализм');saveNote('b1','Про карты');saveNote('free-1700000000000','Свободная мысль');notes.gone='Старая';notemeta.gone={title:'Снятая лекция',day:0,ts:T0+36e5*12,sp:''}",a.ctx);
 const out=vm.runInContext('buildExport()',a.ctx);
 assert.match(out,/19 января[\s\S]*Как вставить шутку в фокус[\s\S]*Спикер: Умид Миргасанов[\s\S]*Про ментализм/);
 assert.match(out,/Снятая лекция \(событие снято с программы\)/);
 assert.ok(out.indexOf('19 января')<out.indexOf('20 января'));
 assert.ok(out.indexOf('20 января')<out.indexOf('Свободные записи'));
 assert.match(out,/Свободная мысль/);
 vm.runInContext('go("notes");selectNotesDay(0)',a.ctx);assert.match(a.elements['#v'].innerHTML,/Событие снято с программы/);
});
test('prop links appear after the lecture ends and are validated',async()=>{
 const prod={id:'p1',sp:'umid',n:'Колода',shop:{n:'Магазин',u:'https://example.com'},after:60,ts:1};
 const a=await live({prod:[prod,{...prod,id:'bad',shop:{n:'x',u:'http://x'}}]});
 assert.equal(vm.runInContext('S.prod.length',a.ctx),1);
 vm.runInContext(at('2027-01-19T12:30:00'),a.ctx);vm.runInContext("openSp('umid')",a.ctx);
 assert.match(a.elements['#sh'].innerHTML,/Ссылка появится после лекции/);
 vm.runInContext(at('2027-01-19T13:31:00'),a.ctx);vm.runInContext("openSp('umid')",a.ctx);
 assert.match(a.elements['#sh'].innerHTML,/href="https:\/\/example.com"/);
});
test('home shows reminder for saved lecture and offers to resume after a fresh launch',async()=>{
 const a=await live({});
 vm.runInContext(at('2027-01-19T10:50:00')+";star('a3');go('home')",a.ctx);
 assert.match(a.elements['#v'].innerHTML,/Скоро в вашем расписании[\s\S]*Через 10 мин/);
 vm.runInContext("resumeOffer={tab:'prog',day:1,topic:'Карты',ev:'',at:Date.now()};go('home');resumeOffer={tab:'prog',day:1,topic:'Карты',ev:'',at:Date.now()};render()",a.ctx);
 assert.equal(a.elements['#resume-offer'].hidden,false);
 assert.equal(a.elements['#resume-label'].textContent,'Расписание · 20 января');
 assert.doesNotMatch(a.elements['#v'].innerHTML,/Вернуться, где остановился/);
 vm.runInContext('resumeGo()',a.ctx);
 assert.equal(a.elements['#resume-offer'].hidden,true);
 const schedule=a.elements['#v'].innerHTML;
 assert.match(schedule,/Расписание/);assert.equal(vm.runInContext('day',a.ctx),1);
 assert.deepEqual([...schedule.matchAll(/data-open-event="([^"]+)"/g)].map(m=>m[1]),data.events.filter(e=>e.day===1).map(e=>e.id));
 assert.doesNotMatch(schedule,/Все темы|data-filter-key="topic-/);
});
test('organizer panel renders live controls and prop form',async()=>{
 const a=await live({});
 const html=vm.runInContext('admLive()+admProd()',a.ctx);
 assert.match(html,/Ход программы/);assert.match(html,/Задерживается/);assert.match(html,/Ссылка на реквизит/);
});
test('open schedule advances the live event without changing the selected day',async()=>{
 const a=await live({});
 vm.runInContext(at('2027-01-19T10:50:00')+";document.body.classList.remove('install-view');go('prog');tick()",a.ctx);
 assert.doesNotMatch(a.elements['#v'].innerHTML,/Идёт сейчас/);
 vm.runInContext(at('2027-01-19T11:10:00')+";tick()",a.ctx);
 const found=[...a.elements['#v'].innerHTML.matchAll(/aria-current="true">\s*<button[^>]+data-open-event="([^"]+)"/g)];
 assert.deepEqual(found.map(m=>m[1]),['a3']);
 assert.equal(vm.runInContext('activeScheduleDay()',a.ctx),0);
});

test('schedule opens on the current Moscow day and retains an explicit choice',async()=>{
 const a=await live({});
 vm.runInContext(at('2027-01-20T00:05:00')+';go("prog")',a.ctx);
 assert.match(a.elements['#v'].innerHTML,/aria-pressed="true" data-filter-key="day-1"/);
 vm.runInContext('selectDay(0);go("home");go("prog")',a.ctx);
 assert.match(a.elements['#v'].innerHTML,/aria-pressed="true" data-filter-key="day-0"/);
});

test('note catalog filters forum days, retains free notes and searches across dates',async()=>{
 const a=await live({});
 const {ctx,elements}=a;
 vm.runInContext(at('2027-01-20T17:10:00')+`;saveNote('a3','Записал про паузу');saveNote('b2','Визитка');
  saveNote('b5','Способ перемешивания');saveNote('free-1700000000000','После форума');go('notes')`,ctx);
 const current=elements['#v'].innerHTML;
 assert.match(current,/aria-pressed="true" data-filter-key="note-day-1"/);
 assert.match(current,/note-feature" data-open-note="b5"/);
 assert.match(current,/note-row" data-open-note="b2"[\s\S]*assets\/participants\/duo\.webp/);
 assert.match(current,/После форума/);
 assert.doesNotMatch(current,/data-open-note="a3"/);
 vm.runInContext("searchNotes('Умид паузу')",ctx);
 assert.match(elements['#v'].innerHTML,/По всем дням · 1 запись/);
 assert.match(elements['#v'].innerHTML,/data-open-note="a3"/);
 assert.doesNotMatch(elements['#v'].innerHTML,/data-open-note="b5"/);
 vm.runInContext("selectNotesDay(2)",ctx);
 assert.match(elements['#v'].innerHTML,/aria-pressed="true" data-filter-key="note-day-2"/);
 assert.match(elements['#v'].innerHTML,/После форума/);
 assert.equal(vm.runInContext("activeScheduleDay()",ctx),1);
 assert.equal(vm.runInContext("noteSearch",ctx),'');
});

test('closing a card keeps the final rendered frame until the sheet is hidden',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data});await flush();
 const sheet=elements['#sh'];
 const animationRuns=[];
 ctx.getComputedStyle=()=>({opacity:'0.8',transform:'matrix(1, 0, 0, 1, 0, 20)'});
 sheet.getBoundingClientRect=()=>({x:0,y:0,width:390,height:844});
 sheet.toggleAttribute=()=>{};
 sheet.animate=(frames,options)=>{
  let finish;
  const animation={frames,options,finished:new Promise(resolve=>{finish=resolve}),finish:()=>finish(),cancel(){this.cancelledWhen=sheet.style.display}};
  animationRuns.push(animation);
  return animation;
 };
 vm.runInContext("openEv('b5')",ctx);
 assert.equal(animationRuns[0].frames[0].opacity,0);
 vm.runInContext('closeSh()',ctx);
 const close=animationRuns[1];
 assert.equal(close.frames[0].opacity,0.8);
 assert.equal(close.frames[1].opacity,0);
 assert.equal(sheet.style.display,'block');
 close.finish();await flush();
 assert.equal(sheet.style.display,'none');
 assert.equal(close.cancelledWhen,'none');
});

test('installed demo presents the agreed lecture and reuses its photograph in the speaker card',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data},{},undefined,{navigator:{standalone:true}});
 await flush();
 assert.match(elements['#v'].innerHTML,/Демо форума/);
 assert.match(elements['#v'].innerHTML,/Идёт сейчас[\s\S]*Asi Wind[\s\S]*Записать заметку[\s\S]*О событии/);
 vm.runInContext("openSp('asi')",ctx);
 assert.match(elements['#sh'].innerHTML,/speaker-portrait--detail[\s\S]*<h1 dir="auto">Asi Wind<\/h1>/);
 assert.equal((elements['#sh'].innerHTML.match(/<img\b/g)||[]).length,1);
});

test('cached programme is rendered before a slow network response',async()=>{
 let resolve;
 const pending=new Promise(r=>{resolve=r});
 const {ctx,elements}=app(pending,{'ifm2027:/ifm.github.io/:d':JSON.stringify(data)});
 assert.match(elements['#v'].innerHTML,/Asi Wind/);
 const altered={...data,showcaseEvent:null};
 resolve({ok:true,json:async()=>altered});await flush();
 assert.match(elements['#v'].innerHTML,/Регистрация участников/);
 assert.equal(vm.runInContext('D.showcaseEvent',ctx),null);
});

test('tab changes keep the same controls, move aria-current and restore keyboard focus',async()=>{
 const navButtons=['home','sp','prog','notes','news'].map(view=>({
  dataset:{view},attributes:{},classList:{toggle(){}},
  setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},
  toggleAttribute(k,on){if(on)this.attributes[k]='';else delete this.attributes[k]},
  focus(){focused=this}
 }));
 let focused;
 const {ctx,elements}=app({ok:true,json:async()=>data},{},undefined,{navButtons});
 await flush();
 assert.equal(navButtons[0].attributes['aria-current'],'page');
 ctx.document.activeElement={closest:k=>k==='#nv'?elements['#nv']:null};
 vm.runInContext("go('notes')",ctx);
 assert.equal(navButtons[0].attributes['aria-current'],undefined);
 assert.equal(navButtons[3].attributes['aria-current'],'page');
 assert.equal(focused,navButtons[3]);
 assert.equal(elements['#nv'].innerHTML,'');
});

test('a cancelled swipe restores the original position and returns backdrop control to CSS',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data});await flush();
 const sheet=elements['#sh'],backdrop=elements['#sheet-backdrop'];
 vm.runInContext("openEv('b5')",ctx);
 const touch={isPrimary:true,pointerType:'touch',pointerId:5,clientY:120,target:{closest:()=>null}};
 sheet.listeners.pointerdown({...touch,clientX:60,timeStamp:0});
 sheet.listeners.pointermove({...touch,clientX:138,timeStamp:55});
 assert.equal(sheet.style.transform,'translateX(78px)');
 assert.ok(Math.abs(Number(backdrop.style.opacity)-.432)<.00001);
 assert.equal(backdrop.style.transition,'none');
 sheet.listeners.pointercancel({...touch,type:'pointercancel',timeStamp:65});
 assert.equal(sheet.style.display,'block');
 assert.equal(sheet.style.transform,'');
 assert.equal(backdrop.style.opacity,'');
 assert.equal(backdrop.style.transition,'');
});

test('speaker notes display existing lecture text and edit the same record used by the lecture and export',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data},{'ifm2027:/ifm.github.io/:notes':'{"b5":"Уже есть"}'});
 await flush();
 vm.runInContext("openSp('asi')",ctx);
 assert.match(elements['#sh'].innerHTML,/Мои заметки[\s\S]*id="speaker-note-b5"[\s\S]*Уже есть/);
 const writer=elements['#sh'].innerHTML.match(/id="speaker-note-b5"[^>]+oninput="([^"]+)"/)[1];
 vm.runInContext(writer.replace('this.value',JSON.stringify('Дополнено из спикера')),ctx);
 vm.runInContext("openEv('b5')",ctx);
 assert.match(elements['#sh'].innerHTML,/id="event-note"[\s\S]*Дополнено из спикера/);
 assert.match(vm.runInContext('buildExport()',ctx),/Спикер: Asi Wind[\s\S]*Дополнено из спикера/);
});

test('a settling swipe can be caught and reversed before the card closes',async()=>{
 const {ctx,elements}=app({ok:true,json:async()=>data});await flush();
 const sheet=elements['#sh'],backdrop=elements['#sheet-backdrop'];
 const frames=new Map();
 let nextFrame=0;
 ctx.window.requestAnimationFrame=fn=>{frames.set(++nextFrame,fn);return nextFrame};
 ctx.window.cancelAnimationFrame=id=>frames.delete(id);
 const tick=time=>{const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time))};
 vm.runInContext("openEv('b5')",ctx);
 const send=(type,x,time,options={})=>sheet.listeners[type]({
  type,isPrimary:true,pointerType:'touch',pointerId:5,clientX:x,clientY:120,
  target:{closest:()=>null},timeStamp:time,...options
 });
 send('pointerdown',60,0);
 send('pointermove',142,60);
 send('pointerup',142,65);
 tick(70);tick(102);
 const inFlight=parseFloat(sheet.style.transform.split('(')[1]);
 assert.ok(inFlight>82 && inFlight<390);
 send('pointerdown',200,105);
 assert.equal(frames.size,0);
 assert.equal(parseFloat(sheet.style.transform.split('(')[1]),inFlight);
 send('pointermove',72,142);
 tick(150);
 assert.ok(parseFloat(sheet.style.transform.split('(')[1])<inFlight);
 send('pointerup',72,151);
 for(let t=165;t<1050;t+=16)tick(t);
 assert.equal(sheet.style.display,'block');
 assert.equal(sheet.style.transform,'');
 assert.equal(backdrop.style.opacity,'');
 send('pointerdown',65,1100);
 send('pointermove',251,1166);
 send('pointerup',251,1170);
 for(let t=1180;t<1950;t+=16)tick(t);
 assert.equal(sheet.style.display,'none');
 assert.equal(frames.size,0);
});

// Exercise the same plan transaction as the organizer, without a remote write.
async function planFixture(state={},day=0){
 const {ctx}=await live(state);
 const source=fs.readFileSync(path.join(root,'assets/js/plan-editor.js'),'utf8');
 vm.runInContext(source,ctx);
 const api=ctx.window.IFMPlan,s=vm.runInContext('S',ctx),base=api.getDay(s,day);
 return {ctx,s,api,base,rows:base.rows.map(r=>({...r}))};
}
test('plan rejects conflicts, preserves other dates and publishes without a live cue or news',async()=>{
 const {ctx,s,api,base,rows}=await planFixture({live:{a1:{delay:15},b1:{delay:20}},events:{a1:{...data.events[0],desc:'Описание'}}});
 Object.assign(rows[0],{start:600,end:660,clearShift:true});
 assert.throws(()=>api.apply(s,base,rows),/Пересечение/);
 assert.equal(s.live.a1.delay,15);
 Object.assign(rows[1],{start:540,end:585});
 api.apply(s,base,rows);
 assert.equal(s.live.a1,undefined);assert.equal(s.live.b1.delay,20);
 assert.equal(s.events.a1.desc,'Описание');assert.equal(s.news.length,0);
 assert.deepEqual(times(ctx,['a1','a2']),[['a2','09:00','',null],['a1','10:00','',false]]);
});
test('plan preserves overnight events and blocks collisions with the following day',async()=>{
 const {s,api,base,rows}=await planFixture({},1);
 const party=rows.find(r=>r.id==='b6');
 assert.equal(party.end,1500);
 party.end=2100;
 assert.throws(()=>api.apply(s,base,rows),/Пересечение/);
 party.end=1560;api.apply(s,base,rows);
 assert.equal(s.events.b6.d,240);
});
test('plan handles global shift once, allows cancelled overlap and rejects a stale day',async()=>{
 const {ctx,s,api,base,rows}=await planFixture({shift:15,off:{a2:true}});
 Object.assign(rows[0],{start:600,end:660});
 s.live.a1={delay:5};
 assert.throws(()=>api.apply(s,base,rows),/изменилось/);
 delete s.live.a1;
 api.apply(s,base,rows);
 assert.equal(s.off.a2,true);assert.equal(s.shift,15);
 assert.deepEqual(times(ctx,['a1']),[['a1','10:00','',null]]);
});

test('rename and remove an individual schedule shift without erasing history or neighbours',async()=>{
 const {s,api,base,rows}=await planFixture({shift:5,live:{a1:{start:'09:15',delay:3,started:1800382500000,ended:1800388800000},a2:{delay:8},b1:{delay:4}}});
 rows[0].title='  Новое название  ';
 api.apply(s,base,rows);
 assert.equal(s.events.a1.title,'Новое название');assert.equal(s.events.a1.id,'a1');
 assert.equal(s.live.a1.delay,3);assert.equal(s.live.a2.delay,8);assert.equal(s.live.b1.delay,4);
 const second=api.getDay(s,0),edit=second.rows.map(r=>({...r}));
 assert.equal(edit[0].ownShift,true);
 edit[0].clearShift=true;
 api.apply(s,second,edit);
 assert.deepEqual(JSON.parse(JSON.stringify(s.live.a1)),{started:1800382500000,ended:1800388800000});
 assert.equal(s.live.a2.delay,8);assert.equal(s.live.b1.delay,4);assert.equal(s.shift,5);
 const next=api.getDay(s,0);
 assert.equal(next.rows[0].ownShift,false);
 next.rows[0].title='  ';assert.throws(()=>api.apply(s,next,next.rows),/название/);
});
