/* IFM 2027 · Мур Атаев. Trusted static templates only. No app stores or app actions. */
(() => {
  'use strict';
  const baseURL = new URL('./', document.currentScript?.src || document.baseURI);
  const title = 'Мастер-класс: работа с картами';
  const sample = 'Проверить этот приём с выбранной картой';
  const people = [
    ['blake', 'Blake Vogt', 'Хедлайнер IX форума, США'],
    ['asi', 'Asi Wind', 'Приглашённый спикер МФИ'],
    ['mind', 'Mind Cafe', 'Приглашённые спикеры']
  ];
  const star = '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 2 3.1 6.4 7.1 1-5.1 5 .9 7.1-6-3.3-6 3.3.9-7.1-5.1-5 7.1-1z"/></svg>';
  const dates = '<div class="mur-dates"><span>19 января<small>Вторник</small></span><span class="mur-on">20 января<small>Среда</small></span><span>21 января<small>Четверг</small></span></div>';
  const tabs = '<div class="mur-tabs"><span>Записи</span><span>Моё расписание</span></div>';
  const lecture = `<div class="mur-live"><span>Идёт сейчас</span><span class="mur-timer"><b>01</b>:<b>20</b>:<b>00</b></span></div>
    <div class="mur-time">17:00–18:30 <small>Главный зал</small></div>
    <div class="mur-session"><div><strong>${title}</strong><span>Asi Wind</span></div><img data-person="asi" alt=""></div>`;
  const schedule = `<div class="mur-line"><div><b>17:00</b><small>до 18:30</small></div><div><b>${title}</b><small>Лекция · Asi Wind</small></div>
    <button class="mur-star" type="button" aria-pressed="false" aria-label="Учебная звезда: добавить в моё расписание">${star}</button></div>`;
  const book = '<i class="mur-book"><i></i></i>';
  const dial = '<i class="mur-watch"><i></i><b></b></i>';
  const ace = '<i class="mur-ace"><i>A<br>♥</i>♥</i>';
  const times = [5800,4800,5600,5000,5600,5500,5800,4800,5800,6000];

  // Props are small CSS objects, not extracted or painted-over storyboard cells.
  const scenes = [
    {
      say: ['Поздравляю! Теперь ты волшебник, Гарри!', 'Хотя погоди… Ты же не Гарри?', 'Я Мур Атаев. Давай покажу, как здесь всё устроено!'],
      ui: ''
    },
    {
      say: ['Здесь ты увидишь, что происходит прямо сейчас и что будет дальше.', 'Даже если немного потерялся во времени. С фокусниками такое бывает.'],
      ui: `<div class="mur-card">${lecture}</div>`
    },
    {
      say: ['А это наши волшебники!', 'Нажми на любого, чтобы познакомиться поближе.', 'А карточки можно листать в обе стороны.'],
      ui: `<div class="mur-deck">${people.map(([id,n])=>`<button type="button" class="mur-person" aria-label="${n}"><img data-person="${id}" alt=""></button>`).join('')}</div>
           <div class="mur-dots" aria-hidden="true"><i></i><i></i><i></i></div><strong class="mur-name"></strong><small class="mur-role"></small>`,
      props: ace
    },
    {
      say: ['Понравилась идея на лекции?', 'Запиши её прямо здесь, пока она не исчезла!'],
      ui: `<div class="mur-card mur-lecture">${lecture}<button type="button" class="mur-note-open">Записать заметку</button></div>
        <div class="mur-editor mur-card" hidden><label><strong>Заметка к лекции</strong><textarea class="mur-ink" rows="3" maxlength="160" spellcheck="false" autocorrect="off" autocomplete="off"></textarea></label>
        <div class="mur-editor-bottom"><small>Учебная запись.<br>Не сохраняется.</small><button type="button" class="mur-note-done">Готово</button></div></div>`,
      props: book + '<i class="mur-pencil"></i>'
    },
    {
      say: ['Все твои записи сохраняются на этом телефоне.', 'Когда форум закончится, забери все секреты с собой!', 'Текст для чтения. Резервная копия для восстановления.'],
      ui: `${tabs}<div class="mur-search"><span>Поиск</span><b>＋ Новая запись</b></div>${dates}
        <div class="mur-card mur-sample"><b>${title}</b><small>Asi Wind · 20 января</small><span></span></div>
        <div class="mur-card mur-export"><b>Экспорт и резервная копия</b><small>МФИ 2027 — заметки.txt</small><small>Резервная копия.json</small></div>`,
      props: book + '<i class="mur-page"></i>'.repeat(3)
    },
    {
      say: ['Не хочешь пропустить лекцию? Нажми на звёздочку!', 'Отлично! Теперь у тебя есть собственное расписание.'],
      ui: `<div class="mur-program"><strong>Расписание</strong>${tabs}${dates}${schedule}<small class="mur-state" aria-live="polite"></small></div>`,
      props: dial
    },
    {
      say: ['Если что-то задержится, расписание обновится прямо здесь.', 'Я надеюсь…', 'Мы вообще-то впервые это делаем.'],
      ui: `<div class="mur-program">${tabs}${dates}${schedule.replace(/<button.*?<\/button>/,`<i>${star}</i>`)}
        <div class="mur-line"><div><b>22:00</b><small>до 01:00</small></div><div><b>After-party</b><small>Вечеринка</small></div><i>${star}</i></div>
        <div class="mur-delta">Пример: +15 минут</div></div>`,
      props: dial
    },
    {
      say: ['Изменилось время лекции?', 'Появилось важное объявление?', 'Загляни сюда, чтобы ничего не пропустить!'],
      ui: `<div class="mur-card mur-news"><small>20 января в 17:10 · Пример</small><strong>Начало мастер-класса перенесено на 18:45</strong>
        <small>Обновление программы</small></div><div class="mur-nav" aria-hidden="true"></div>`,
      props: '<i class="mur-spark"></i>'
    },
    {
      say: ['И куда же без новых игрушек?', 'В разделе «О форуме» ты найдёшь наших дилеров.', 'А этим ребятам отдельное спасибо. Они помогли создать приложение, по которому мы сейчас гуляем!'],
      ui: `<div class="mur-about"><small>О форуме</small><strong>Дилерская зона</strong><div class="mur-card">Список магазинов появится здесь.</div>
        <b>Ссылки</b><div class="mur-card mur-links"><span>Сайт форума</span><span>Telegram</span><span>ВКонтакте</span></div></div>`,
      props: '<i class="mur-case"><i></i></i>' + ace + '<i class="mur-coin"></i><i class="mur-wand"></i><i class="mur-ticket">V Magic</i>'
    },
    {
      say: ['Ну вот, теперь ты знаешь достаточно!', 'Желаю тебе невероятного форума и побольше настоящей магии!'],
      ui: '',
      props: '<i class="mur-cloth"><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i></i><i class="mur-bang">!</i><i class="mur-spark"></i>'
    }
  ];

  function mount(stage, {assetBase = baseURL, reducedMotion = false} = {}) {
    const base = new URL(assetBase, document.baseURI);
    const sprites = Array.from({length:16}, (_,i) => {
      const img = new Image();
      img.src = new URL('media/cat-'+(i+1)+'.webp', base).href;
      img.alt = '';
      img.draggable = false;
      return img;
    });
    let dispose, note = sample;
    function destroy() {
      dispose?.();
      note = sample;
    }
    function play(index, options = {}) {
      dispose?.();
      const {signal, reducedMotion:reduced = reducedMotion} = options;
      if (signal?.aborted) return Promise.resolve();
      const spec = scenes[index];
      const root = document.createElement('div');
      root.className = 'mur-world mur-s'+(index+1)+(reduced?' mur-still':'');
      root.innerHTML = `<div class="mur-say" role="status" aria-atomic="true"></div>
        <div class="mur-ui"><div class="mur-pane">${spec.ui}</div></div>
        <div class="mur-actor" aria-hidden="true"><div class="mur-body"></div>${spec.props||''}</div>`;
      const one = selector => root.querySelector(selector);
      const all = selector => [...root.querySelectorAll(selector)];
      const actor = one('.mur-actor'), body = one('.mur-body'), ui = one('.mur-ui');
      const pane = one('.mur-pane'), bubble = one('.mur-say');
      for (const img of all('[data-person]')) {
        img.src = new URL('../participants/'+img.dataset.person+'.webp',base).href;
        img.draggable = false;
      }
      stage.replaceChildren(root);
      let active = true, settled = false, raf = 0, start, finish, fail;
      const done = new Promise((resolve,reject) => {finish = resolve;fail = reject;});
      const cues = [], painters = [], cleanup = [];
      function on(node,event,fn,opts) {
        node.addEventListener(event,fn,opts);
        cleanup.push(()=>node.removeEventListener(event,fn,opts));
      }
      function fit() {
        const h = stage.clientHeight, w = stage.clientWidth;
        root.classList.toggle('mur-short',h<560);
        root.classList.toggle('mur-flat',h<365);
        root.style.setProperty('--mur-c',Math.round(Math.min(w*.82,h*(index===0?.52:.35)))+'px');
        root.style.setProperty('--mur-w',Math.round(w)+'px');
        root.style.setProperty('--mur-h',Math.round(h)+'px');
        root.style.setProperty('--mur-pic',Math.round(Math.min(w*.54,h*.325))+'px');
      }
      fit();
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(fit);
        ro.observe(stage);
        cleanup.push(()=>ro.disconnect());
      } else on(window,'resize',fit);
      dispose = () => {
        if (!active) return;
        active = false;
        cancelAnimationFrame(raf);
        signal?.removeEventListener('abort',dispose);
        cleanup.forEach(fn=>fn());
        root.remove();
        finish();
      };
      signal?.addEventListener('abort',dispose,{once:true});
      const controls = all('button,textarea');
      controls.forEach(n=>{n.disabled=true;});
      const at = (ms,fn) => cues.push([ms,fn]);
      const pose = n => body.replaceChildren(sprites[n-1]);
      const say = n => {bubble.textContent = spec.say[n]||'';};
      const walk = (ms,n,step=145) => {
        for(let i=0;i<n;i++) at(ms+i*step,()=>pose(1+i%2));
      };
      // Commit final styles before starting the transient animation. No sticky
      // forwards fills, sleeps, or async completion races when a scene aborts.
      const move = (target,frames,ms,easing='cubic-bezier(.22,.7,.25,1)') => {
        const node = typeof target==='string'?one(target):target;
        const final = {...frames[frames.length-1]};
        delete final.offset;
        Object.assign(node.style,final);
        if (!reduced && node.animate) node.animate(frames,{duration:ms,easing});
      };
      const path = (target,ms,...transforms) => move(target,transforms.map(transform=>({transform})),ms,'ease-in-out');
      const enter = (target,ms=420) => move(target,[{opacity:0,transform:'translateY(14px) scale(.93)'},{opacity:1,transform:'none'}],ms);
      const hide = (target,ms=240) => move(target,[{opacity:1},{opacity:0}],ms);
      const show = () => enter(pane);
      const glow = (target,ms=560) => {
        if(!reduced) target.animate?.([{filter:'brightness(1)'},{filter:'brightness(1.6) drop-shadow(0 0 8px #ffc949)'},{filter:'brightness(1)'}],{duration:ms});
      };
      const dust = (x,y,n=14) => {
        if (reduced) return;
        for(let i=0;i<n;i++) {
          const dot = document.createElement('i');
          dot.className = 'mur-dust';
          dot.style.left = x+'%'; dot.style.top = y+'%';
          root.append(dot);
          const angle = 2*Math.PI*i/n, d=22+(i*19)%53;
          move(dot,[{opacity:0,transform:'scale(.4)'},{opacity:1,offset:.12},
            {opacity:0,transform:`translate(${Math.cos(angle)*d}px,${Math.sin(angle)*d}px) scale(.1)`}],400+35*(i%7));
        }
      };
      // Native painter operates on our private canvas. No launch or navigation
      // state is touched. Use the actual IFM vector ring if painter is absent.
      function portal(from, to, kind, draw) {
        if (reduced) return;
        const ring = document.createElement('div');
        ring.className = 'mur-portal mur-'+kind;
        ring.setAttribute('aria-hidden','true');
        const canvas = document.createElement('canvas');
        ring.append(canvas);
        root.append(ring);
        let paint;
        try { paint = window.IFMParticles?.noticePainter?.(canvas,400,400); } catch { /* SVG fallback */ }
        if (!paint) ring.classList.add('mur-vector');
        painters.push((ms,now)=>{
          if(ms<from || ms>=to) {ring.hidden=true;return;}
          ring.hidden=false;
          const t=(ms-from)/(to-from);
          const [x,y,size,opacity,aspect=1]=draw(t);
          ring.style.left=x+'%';ring.style.top=y+'%';
          if (kind==='dock') {
            const rect=document.getElementById('nv')?.getBoundingClientRect();
            if (rect) {
              ring.style.left=rect.left+rect.width*x/100+'px';
              ring.style.top=rect.top+rect.height*.42+'px';
            }
          }
          ring.style.opacity=opacity;
          ring.style.transform=`translate(-50%,-50%) scale(${size})`;
          if (paint) {
            try { paint(Math.min(1,t*5+.05),136,1,now,aspect); }
            catch { paint=null;ring.classList.add('mur-vector'); }
          }
          if (!paint) canvas.style.transform='scaleX('+aspect+')';
        });
        ring.hidden = true;
      }
      const person = n => {
        const center = (n+3)%3;
        all('.mur-person').forEach((el,i)=>{
          const side = (i-center+4)%3-1;
          el.dataset.side=side;
          el.setAttribute('aria-pressed',String(!side));
          all('.mur-dots i')[i].classList.toggle('mur-on',!side);
        });
        one('.mur-name').textContent=people[center][1];
        one('.mur-role').textContent=people[center][2];
        return center;
      };
      const addNav = (selected) => {
        const nav = one('.mur-nav');
        for (const el of document.querySelectorAll('#nv button[data-view]')) {
          const tag=document.createElement('span');
          const icon=el.querySelector('svg');
          if (icon) tag.append(icon.cloneNode(true));
          tag.append(el.textContent.trim());
          if(el.dataset.view===selected) tag.className='mur-on';
          nav.append(tag);
        }
      };
      pose(8);
      say(0);
      switch (index) {
        case 0: {
          // A moving crop reveals the ears then head of the original full body.
          say(-1);
          actor.style.opacity='0';
          portal(0,3560,'round',t=>[50,38,Math.min(1,.75+t*2),Math.min(1,(1-t)*5)]);
          at(560,()=>{
            actor.style.opacity='1';
            pose(3);
            move(actor,[
              {transform:'translateY(calc(-.62 * var(--mur-h) + 108%)) scale(.61)',clipPath:'inset(0 0 94% 0)'},
              {transform:'translateY(calc(-.62 * var(--mur-h) + 92%)) scale(.61)',clipPath:'inset(0 0 78% 0)',offset:.38},
              {transform:'translateY(calc(-.62 * var(--mur-h) + 75%)) scale(.61)',clipPath:'inset(0 0 47% 0)'}
            ],940,'ease-in-out');
          });
          at(1270,()=>pose(16));
          at(1580,()=>say(0));
          at(2090,()=>{
            pose(9);
            move(actor,[
              {transform:'translateY(calc(-.62 * var(--mur-h) + 75%)) scale(.61)',clipPath:'inset(0 0 47% 0)'},
              {transform:'translate(-6%,-48%) scale(.75) rotate(-8deg)',clipPath:'inset(0)',offset:.34},
              {transform:'translateY(0) scale(1)',clipPath:'inset(0)'}
            ],1080,'ease-in-out');
          });
          at(3110,()=>{say(1);pose(11);dust(50,90);path(actor,440,'scale(1)','scale(1.06,.87)','scale(.98,1.04)','none');});
          at(3420,()=>pose(12));
          at(3690,()=>pose(3));
          at(4000,()=>{pose(8);say(2);root.classList.add('mur-welcome');});
          at(4740,()=>pose(5));
          at(5430,()=>pose(8));
          break;
        }
        case 1: {
          at(350,()=>pose(3));
          walk(580,8,152);
          at(580,()=>{
            path(actor,1230,'none','translate(5%,-2%)','translate(10%,0)','translate(15%,-2%)','translate(20%,0)','translate(26%,-1%)','translate(30%,0)');
          });
          [730,1050,1390,1700].forEach((ms,i)=>at(ms,()=>dust(44+i*4,93,6)));
          portal(1210,2670,'round',t=>[50,39,Math.min(1,.1+t*1.65),Math.min(1,(1-t)*3)]);
          at(1800,()=>{pose(3);body.style.transform='scaleX(-1)';});
          at(2000,show);
          at(2700,()=>pose(4));
          at(3000,()=>{
            const ticks=all('.mur-timer b').slice(1);
            ticks.forEach(d=>move(d,[{transform:'rotateX(0)'},{transform:'rotateX(-90deg)'}],155,'ease-in'));
          });
          at(3155,()=>{
            all('.mur-timer b').slice(1).forEach((d,i)=>{
              d.textContent=i?'59':'19';
              move(d,[{transform:'rotateX(90deg)'},{transform:'rotateX(0)'}],230);
            });
            say(1);
          });
          at(3850,()=>pose(8));
          break;
        }
        case 2: {
          let current=person(1), from=null, dragged=false;
          const deck=one('.mur-deck');
          actor.style.transform='translateX(30%)';
          body.style.transform='scaleX(-1)';
          pose(4);
          path(actor,740,'translateX(30%)','none');
          at(570,()=>{pose(6);body.style.transform='';});
          at(720,()=>{
            pose(9);
            move('.mur-ace',[
              {opacity:1,transform:'translate(0,0) rotate(-15deg)'},
              {transform:'translate(-54%,calc(-.30 * var(--mur-h))) rotateY(90deg) scale(2)',offset:.4},
              {opacity:1,transform:'translate(-85%,calc(-.41 * var(--mur-h))) rotateY(180deg) scale(3.2)',offset:.65},
              {transform:'translate(-95%,calc(-.48 * var(--mur-h))) rotateY(270deg) scale(4)',opacity:0}
            ],1530,'ease-in-out');
          });
          at(1000,()=>pose(8));
          at(1510,()=>one('.mur-ace').classList.add('mur-back'));
          at(2100,()=>{
            dust(50,36);say(1);
            move(pane,[{opacity:0,transform:'perspective(700px) rotateY(-90deg)'},{opacity:1,transform:'none'}],520);
            for (const n of all('.mur-person:not([data-side="0"])')) n.style.opacity='0';
          });
          at(2920,()=>{
            for(const n of all('.mur-person:not([data-side="0"])')){
              n.style.opacity='';
              if(!reduced)n.animate?.([{opacity:0,transform:'translateX(0) scale(.8)'},{opacity:.75,transform:'translateX('+(Number(n.dataset.side)*105)+'%) scale(.82)'}],{duration:480});
            }
          });
          at(3350,()=>pose(4));
          at(3830,()=>{say(2);current=person(2);});
          at(4620,()=>{current=person(1);pose(8);});
          on(deck,'pointerdown',e=>{
            if(!settled||!e.isPrimary)return;
            dragged=false;
            from={x:e.clientX,y:e.clientY,id:e.pointerId};
            try{e.target.setPointerCapture(e.pointerId);}catch{}
          });
          on(deck,'pointercancel',()=>{from=null;});
          on(deck,'pointerup',e=>{
            if(from?.id!==e.pointerId)return;
            const x=e.clientX-from.x,y=e.clientY-from.y;
            from=null;
            dragged=Math.abs(x)>28&&Math.abs(x)>Math.abs(y)*1.25;
            if(dragged) current=person(current-Math.sign(x));
          });
          all('.mur-person').forEach((n,i)=>on(n,'click',e=>{
            if(settled&&(!dragged||!e.detail)) {
              if(i!==current) current=person(i);
              else {
                const topic=['Лекция хедлайнера: визуальная магия',title,'Как убрать трюки и оставить магию'][i];
                const role=one('.mur-role');
                role.textContent=role.textContent===topic?people[i][2]:topic;
              }
            }
            dragged=false;
          }));
          break;
        }
        case 3: {
          const field=one('.mur-ink'), editor=one('.mur-editor'), preview=one('.mur-lecture'), btn=one('.mur-note-open');
          const edit=show=>{
            preview.hidden=show;editor.hidden=!show;
            root.classList.toggle('mur-edit',show);
            if(show)field.value=note;
          };
          pose(8);show();
          at(570,()=>{pose(16);enter('.mur-book');});
          at(1180,()=>{pose(4);enter('.mur-pencil');glow(btn,850);});
          at(1950,()=>{edit(true);field.value='';enter(editor);say(1);});
          at(2350,()=>{pose(7);path('.mur-pencil',1450,'rotate(-12deg)','rotate(14deg)','rotate(-8deg)','rotate(9deg)','rotate(-8deg)','rotate(0)');});
          Array.from(sample).forEach((_,i)=>at(2420+i*37,()=>{field.value=sample.slice(0,i+1);}));
          at(3850,()=>{hide('.mur-pencil');pose(5);});
          at(4210,()=>{edit(false);enter(preview);pose(13);});
          on(btn,'click',()=>{if(settled){edit(true);field.focus({preventScroll:true});}});
          on(field,'input',()=>{if(settled)note=field.value;});
          on(one('.mur-note-done'),'click',()=>{edit(false);btn.focus({preventScroll:true});});
          break;
        }
        case 4: {
          pose(13);
          one('.mur-sample span').textContent=note.trim()||'';
          one('.mur-book').style.opacity='1';
          at(550,()=>{
            pose(9);
            move('.mur-book',[{opacity:1,transform:'none'},{opacity:1,transform:'translate(-5vw,-23vh) rotate(-25deg) scale(1.4)'},{opacity:0,transform:'translate(-6vw,-29vh) rotate(34deg)'}],1040);
          });
          at(1040,()=>{pose(6);dust(50,58);});
          all('.mur-page').forEach((el,i)=>at(1050+i*125,()=>{
            move(el,[
              {opacity:0,transform:'translate(0,-14vh)'},
              {opacity:1,transform:`translate(${(i-1)*25}vw,-31vh) rotate(${i*40-42}deg)`},
              {opacity:0,transform:`translate(-8vw,${-45+i*6}vh) rotate(0)`}
            ],1170,'ease-in-out');
          }));
          at(2020,()=>{show();pose(8);say(1);});
          at(3220,()=>{enter('.mur-export');pose(4);});
          at(3720,()=>{say(2);glow(one('.mur-export'));});
          at(4160,()=>{
            pose(6);
            const page=one('.mur-page');
            move(page,[{opacity:0,transform:'translate(0,-17vh) scale(.45)'},{opacity:1,transform:'translate(8%,0) rotate(-7deg) scale(1.12)'}],450);
            dust(57,82,8);
          });
          break;
        }
        case 5: {
          const button=one('.mur-star');
          let saved=false;
          function toggle(value) {
            saved=value;
            button.setAttribute('aria-pressed',String(saved));
            button.setAttribute('aria-label','Учебная звезда: '+(saved?'убрать из моего расписания':'добавить в моё расписание'));
            root.classList.toggle('mur-saved',saved);
            one('.mur-state').textContent=saved?'Заметки → Моё расписание':'В избранное не добавлено';
            say(saved?1:0);
            if (!saved || reduced) return;
            const from=button.getBoundingClientRect(),to=one('.mur-tabs span:last-child').getBoundingClientRect();
            const dx=to.left+to.width/2-from.left-from.width/2,dy=to.top+to.height/2-from.top-from.height/2;
            const copy=button.querySelector('svg').cloneNode(true);
            button.append(copy);
            move(copy,[{opacity:1,transform:'none'},{opacity:1,transform:`translate(${dx-60}px,${dy/2}px) scale(1.35) rotate(-18deg)`},{opacity:0,transform:`translate(${dx}px,${dy}px) scale(.5)`}],650,'ease-in-out');
            const flight=copy.getAnimations?.()[0];
            if(flight)flight.onfinish=()=>copy.remove();else copy.remove();
          }
          pose(4);
          enter('.mur-watch');
          at(570,()=>{one('.mur-watch').classList.add('mur-open');glow(one('.mur-watch'));});
          at(1150,()=>{pose(9);move('.mur-watch',[{opacity:1,transform:'none'},{opacity:.8,transform:'translate(-13vw,-32vh) scale(3)'},{opacity:0,transform:'translate(-13vw,-37vh) scale(4)'}],650);});
          at(1490,()=>{show();pose(8);});
          [0,1,2,1].forEach((day,i)=>at(1950+i*255,()=>{
            all('.mur-dates span').forEach((n,j)=>n.classList.toggle('mur-on',day===j));
            const row=one('.mur-line');
            const entry = [
              ['15:45','до 17:15','Как убрать трюки и оставить магию','Лекция · Mind Cafe'],
              ['17:00','до 18:30',title,'Лекция · Asi Wind'],
              ['10:00','до 12:00','Лекция хедлайнера: визуальная магия','Лекция · Blake Vogt']
            ][day];
            row.querySelectorAll('b,small').forEach((el,k)=>el.textContent=entry[k]);
            const point=one('.mur-dates .mur-on');
            path(point,225,'translateY(0)','translateY(-7px)','none');
          }));
          at(2810,()=>{pose(4);glow(button,740);});
          at(3550,()=>{toggle(true);dust(81,45,9);});
          at(4100,()=>pose(14));
          at(4750,()=>pose(8));
          on(button,'click',()=>{if(settled)toggle(!saved);});
          break;
        }
        case 6: {
          pose(4);show();enter('.mur-watch');one('.mur-watch').classList.add('mur-open');
          at(740,()=>{enter(all('.mur-line')[1]);pose(3);});
          at(1520,()=>{enter('.mur-delta');pose(16);});
          at(2140,()=>{
            all('.mur-line').forEach((row,i)=>{
              const time=row.firstElementChild;
              time.querySelector('b').textContent=i?'22:15':'17:15';
              time.querySelector('small').textContent=i?'до 01:15':'до 18:45';
              move(time,[{transform:'translateY(-8px)',opacity:0},{transform:'none',opacity:1}],320);
              glow(time);
            });
          });
          at(3010,()=>pose(3));
          at(3440,()=>{say(1);pose(16);});
          at(4630,()=>{say(2);pose(14);path('.mur-watch',680,'translate(0)','translate(35%,60%) rotate(-24deg)','translate(5%,60%) rotate(9deg)','translate(10%,60%) rotate(-4deg)');});
          at(4870,()=>pose(15));
          at(5100,()=>pose(14));
          at(5400,()=>pose(8));
          break;
        }
        case 7: {
          addNav('news');
          at(430,()=>{pose(16);enter('.mur-spark');});
          at(1050,()=>{hide('.mur-spark');say(1);});
          portal(1040,2700,'vertical',t=>[6+88*t,39,.63,Math.min(1,(1-t)*4),.065+.1*Math.sin(t*Math.PI)]);
          at(1170,()=>{
            pane.style.opacity='1';
            move('.mur-news',[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],1380,'linear');
          });
          at(2470,()=>{
            pose(7);
            path('.mur-news',1270,'none','translateY(calc(.39 * var(--mur-h))) scale(.39) rotate(-4deg)','translate(8%,-10%) scale(.87) rotate(4deg)','none');
          });
          at(2910,()=>{say(2);pose(9);});
          at(3420,()=>{enter('.mur-nav');pose(8);});
          break;
        }
        case 8: {
          walk(0,5);
          path(actor,1040,'translate(-135%) rotate(-10deg)','translate(-42%,-1%) rotate(-7deg)','translate(12%)');
          at(770,()=>{pose(5);glow(one('.mur-case'));});
          at(1320,()=>{pose(11);one('.mur-case').classList.add('mur-open');});
          at(1810,()=>{pose(16);dust(38,77);});
          all('.mur-ace,.mur-coin,.mur-wand').forEach((item,i)=>at(1930+i*155,()=>{
            move(item,[
              {opacity:0,transform:'none'},
              {opacity:1,transform:`translate(${(i-1)*19+9}vw,-30vh) scale(1.4) rotate(${(i-1)*41}deg)`,offset:.46},
              {opacity:0,transform:'translate(6vw,-46vh) scale(.8) rotate(180deg)'}
            ],1270,'ease-out');
          }));
          at(2160,()=>{pose(8);say(1);});
          at(3080,()=>{hide('.mur-case');show();});
          at(3850,()=>{pose(4);say(2);});
          at(4310,()=>{pose(7);path(actor,530,'translateX(12%)','scale(1.1)');enter('.mur-ticket');});
          at(4920,()=>glow(one('.mur-ticket')));
          break;
        }
        case 9: {
          // The last two wipes expose the actual live page below the modal.
          // Inertness and the engine's gesture lock stay in place until exit.
          const page = document.body;
          cleanup.push(()=>page.classList.remove('mur-reveal','mur-dock'));
          if (reduced) break;
          const cloth=one('.mur-cloth');
          pose(7);
          path(actor,740,'none','scaleY(.9) rotate(4deg)','none');
          at(740,()=>{
            pose(6);
            path(cloth,420,'none','translateY(45%) scale(.9,.76)','translateY(74%) scale(1.05,.14)');
          });
          at(1160,()=>{pose(16);enter('.mur-bang',180);});
          at(1780,()=>{hide('.mur-bang',140);pose(11);say(1);path(actor,690,'none','scaleY(.88) rotate(5deg)','none');});
          at(2220,()=>{
            pose(5);
            path(cloth,490,'translateY(74%) scale(1.05,.14)','translate(20%,38%) scale(.52,.46)','translate(18%,12%) scale(.34,.79) rotate(-8deg)');
          });
          at(2670,()=>pose(3));
          walk(2990,8,121);
          at(2990,()=>{
            path(actor,930,'none','translate(28%,-1.5%)','translate(60%,0)','translate(95%,-2%)','translate(130%,0)','translate(calc(.55 * var(--mur-w) + 60%),0)');
          });
          at(3960,()=>{say(-1);cloth.style.opacity='0';});
          // Only the existing pinching forearm is visible, not invented fingers.
          at(4040,()=>{
            pose(4);
            body.classList.add('mur-wrist');
            path(actor,225,'translate(calc(.5 * var(--mur-w) + 40%),-38%)','translate(calc(.5 * var(--mur-w) - 1%),-38%)');
          });
          at(4280,()=>{
            dust(83,68);
            path(actor,250,'translate(calc(.5 * var(--mur-w) - 1%),-38%)','translate(calc(.5 * var(--mur-w) + 40%),-35%)');
            const spark=one('.mur-spark');
            root.append(spark);
            move(spark,[
              {opacity:1,transform:'translate(32vw,18vh) scale(1.8)'},
              {opacity:1,transform:'translate(6vw,2vh) scale(.8)'},
              {opacity:0,transform:'translate(0,39vh) scale(.35)'}
            ],415,'ease-in');
          });
          at(4650,()=>{actor.hidden=true;page.classList.add('mur-reveal');dust(50,91);});
          portal(4650,5330,'horizontal',t=>[50,101-115*t,1.3,Math.min(1,(1-t)*6),.065]);
          at(5300,()=>page.classList.add('mur-dock'));
          portal(5300,5730,'dock',t=>[-3+t*106,98,.34,Math.min(1,(1-t)*5),.09]);
          break;
        }
      }

      cues.sort((a,b)=>a[0]-b[0]);
      function tick(now) {
        try { advance(now); } catch(error) { fail(error); dispose(); }
      }
      function advance(now) {
        if (!active) return;
        start ??= now;
        const ms = reduced ? times[index] : now-start;
        while (cues.length && cues[0][0]<=ms) cues.shift()[1]();
        for (const render of painters) render(ms,now);
        if (ms<times[index]) {
          raf=requestAnimationFrame(tick);
        } else {
          settled=true;
          controls.forEach(n=>{n.disabled=false;});
          root.classList.add('mur-ready');
          if (reduced && index!==9) {
            bubble.textContent=[spec.say[2],spec.say[0],spec.say[2],spec.say[1],spec.say[2],spec.say[0],spec.say[0],
              'Важные объявления ищи в разделе «Новости».',spec.say[1]][index];
          }
          finish();
        }
      }
      if (reduced) tick(performance.now());
      else raf=requestAnimationFrame(tick);
      return done;
    }
    return {play,destroy};
  }
  window.IFMOnboardingScenes=Object.freeze({mount});
})();
