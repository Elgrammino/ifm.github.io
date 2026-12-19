/* Admin preview launches a private instance of the attendee app. */
(() => {
  const root = new URL('./', document.currentScript.src);
  if (murPreview) {
    rehearse();
    return;
  }
  let active;
  function replay() {
    if (active || !adm || !document.querySelector('#admin-editor')) return false;
    const origin = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'mur-preview';
    dialog.setAttribute('aria-label','Предпросмотр обучения с Муром');
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'btn g mur-preview-exit';
    exit.textContent = 'Пропустить';
    const frame = document.createElement('iframe');
    frame.title = 'Обучение на экранах МФИ 2027';
    frame.src = new URL('../../index.html?mur-preview=1', root);
    dialog.append(frame,exit);
    dialog.addEventListener('close', () => {
      active = null;
      dialog.remove();
      origin?.focus({preventScroll:true});
    }, {once:true});
    exit.onclick = () => dialog.close();
    document.body.append(dialog);
    active = {dialog, frame, exit};
    dialog.showModal();
    frame.focus();
    return true;
  }
  window.IFMGuide = {
    replay,
    previewData(source) {
      if (!adm || active?.frame.contentWindow !== source) return null;
      const style = getComputedStyle(active.dialog);
      return JSON.parse(JSON.stringify({program:D,state:S,
        safeTop:style.getPropertyValue('--mur-parent-top'),safeBottom:style.getPropertyValue('--mur-parent-bottom')}));
    },
    guiding(source) {
      if(active?.frame.contentWindow===source)active.exit.hidden=true;
    },
    completed(source) {
      if(active?.frame.contentWindow!==source)return;
      active.exit.textContent='В редактор';
      active.exit.hidden=false;
    },
    finish(source) {
      if (active?.frame.contentWindow === source) active.dialog.close();
    }
  };

  function rehearse() {
    const panel = document.createElement('aside');
    panel.className = 'mur-coach';
    panel.innerHTML = '<p role="status"></p><div class="mur-coach-actions"></div>';
    panel.hidden=true;
    const skip = document.createElement('button');
    skip.className='mur-coach-skip';
    skip.textContent='Пропустить';
    document.body.append(panel);
    const speech = panel.querySelector('p');
    const actions = panel.querySelector('.mur-coach-actions');
    const art = import(new URL('mur-ataev.js',root)).then(() => import(new URL('mur-stage.mjs',root)))
      .then(module => window.IFMMurStage = module.createMurStage()).catch(error => console.error('Мур',error));
    let highlighted = [], targetSelector = '', aimSelector = '', nextStep, eventId, cancelWait, actor, complete = false, pose = 'home';
    const close = () => parent.IFMGuide.finish(window);
    skip.onclick=close;
    const scroller = document.querySelector('#app-scroll');
    const sheet = document.querySelector('#sh');
    scroller.dataset.noTabSwipe = '';
    function pick(event) {
      if (complete || event.target===skip || panel.contains(event.target) || event.target.closest('#event-note')) return;
      const target = targetSelector && event.target.closest(targetSelector);
      if (!target || !nextStep) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const advance=nextStep;
      nextStep=null;
      requestAnimationFrame(() => advance(target));
    }
    document.addEventListener('click',pick,true);
    document.addEventListener('keydown',event => {
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();}
    },true);
    function clear() {
      highlighted.forEach(node => node.classList.remove('mur-guide-target'));
      highlighted = [];
    }
    // A visual preview can match a tutorial selector before the real control
    // is interactive. Never point into a moving, inert copy of the page.
    const liveTargets=selector=>[...document.querySelectorAll(selector)].filter(node=>!node.closest('[inert]'));
    function mark(reveal = false) {
      const nodes = aimSelector ? liveTargets(aimSelector) : [];
      if (nodes.length === highlighted.length && nodes.every((node,i)=>node===highlighted[i])) return;
      clear();
      highlighted = nodes;
      highlighted.forEach(node => node.classList.add('mur-guide-target'));
      if (reveal && highlighted.length === 1 && !highlighted[0].closest('#nv,.schedule-picker')) {
        highlighted[0].scrollIntoView({block:'center',inline:'nearest'});
      }
      if (!reveal) actor?.point(highlighted[0],pose);
    }
    function action(label, run) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn g';
      if(label==='Дальше')label+=' →';
      button.textContent = label;
      button.onclick = run;
      actions.append(button);
      return button;
    }
    function show(text, {selector='', tap, next, label='Дальше', stance='home'}={}) {
      cancelWait?.();
      panel.hidden=false;
      panel.classList.toggle('mur-greeting',stance==='greet');
      document.body.classList.toggle('mur-aside',stance==='sheet'||stance==='right');
      panel.classList.toggle('mur-compact',!!selector);

      speech.textContent = text;
      actions.replaceChildren();
      targetSelector = aimSelector = selector;
      nextStep = tap;
      pose = stance;
      mark(true);
      actor?.point(highlighted[0],pose);
      if(next)action(label,next);
    }
    function when(selector, run) {
      cancelWait?.();
      let timer;
      const observer = new MutationObserver(check);
      cancelWait = () => {observer.disconnect();clearTimeout(timer);cancelWait=null;};
      function check() {
        const node = liveTargets(selector)[0];
        if (!node) return;
        cancelWait();
        run(node);
      }
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
      timer = setTimeout(() => {
        show('Не получилось открыть этот шаг.',{label:'Сначала',next:()=>location.reload()});
      },8500);
      check();
    }
    function calendar() {
      document.body.classList.remove('mur-before-calendar');
      show('Нажми на 19, 20 или 21 января, чтобы посмотреть лекции на этот день.',
        {selector:'.schedule-view .schedule-days',stance:'calendar'});
      // Dates remain selectable while Mur explains the calendar.
      targetSelector='.schedule-view .schedule-day';
      const browseDate = () => {nextStep=browseDate;};
      nextStep=browseDate;
      action('Дальше',()=>chooseDate(document.querySelector('.schedule-day[aria-pressed=true]')));
    }
    function chooseDate(button) {
      const index = Number(button?.dataset.filterKey.split('-').at(-1));
      const events = EV().filter(item => item.day === index && !S.off[item.id]);
      const event = events.find(item => item.type === 'lec') || events[0];
      if (!event) {
        show('На этот день пока нет событий. Выбери другую дату.',
          {selector:'.schedule-view .schedule-day',tap:chooseDate,stance:'calendar'});
        return;
      }
      eventId = event.id;
      savedEvent='.saved-day [data-open-event='+CSS.escape(eventId)+']';
      const selector='.schedule-content button[data-event-id='+CSS.escape(eventId)+']';
      when('.schedule-content:not(.schedule-turning) button[data-event-id='+CSS.escape(eventId)+']', () => {
        show('Хочешь попасть на эту лекцию? Нажми на звёздочку вот здесь.',{selector,tap:savedTab,stance:'star'});
      });
    }
    function savedTab() {
      show('Лекция добавлена. Нажми «Моё расписание», чтобы её увидеть.',
        {selector:'.schedule-view [data-schedule-view="saved"]',tap:()=>when(savedEvent,savedLecture)});
    }
    let savedEvent;
    function savedLecture() {
      show('Вот твоя лекция. Нажми на неё.',
        {selector:savedEvent,tap:()=>when('#sh #event-note',note)});
    }
    function note(field) {
      show('Здесь можно записать мысль с лекции. Потом найдёшь её в «Заметках».',
        {selector:'#sh #event-note',stance:'sheet',next:()=>{
          closeSh(false,false);
          show('Во время форума открывай «Сейчас». Нажми вот сюда.',
            {selector:'#nv [data-view="home"]',stance:'right',tap:()=>when('.home-view',home)});
        }});
      field.scrollIntoView({block:'center'});
    }
    function home() {
      show('Здесь видно, что идёт сейчас и что будет дальше.',{selector:'.home-view .ann',next:props});
    }
    function props() {
      show('А здесь все спикеры форума. Нажми «Спикеры».',
        {selector:'#nv [data-view="sp"]',tap:()=>when('.speaker-grid,.app-view > .cd',speaker)});
    }
    function speaker() {
      const people=speakers();
      const person=people.find(item=>prods(item))||people[0];
      if(!person){goodbye();return;}
      show('Открой этого спикера.',{selector:'.speaker-card[data-open-speaker='+CSS.escape(person.id)+']',tap:()=>{
        when('#sh .speaker-info',info=>{
          const selector=info.querySelector('.product-card')?'#sh .product-card':'#sh .speaker-info';
          show(info.querySelector('.product-card')?
            'Здесь может появиться реквизит спикера. Пробуем это впервые!' :
            'Если у спикера будет реквизит, он появится здесь, под выступлениями.',
          {selector,stance:'sheet',next:goodbye});
          document.querySelector(selector).scrollIntoView({block:'center'});
        });
      }});
    }
    function goodbye() {
      closeSh(false,false);
      show('Всё, красавчик. Надеюсь, приложение пригодится тебе на форуме. А я полетел по своим мур-атаевским делам.',
        {label:'Проводить Муратаева',next:async()=>{
          actions.replaceChildren();
          clear();
          panel.hidden=skip.hidden=true;
          await actor?.farewell();
          skip.remove();
          document.body.classList.add('loading');
          document.body.classList.remove('app-ready','mur-ending');
          commitTab('home');
          document.body.classList.remove('mur-aside');
          document.body.prepend(murSplash);
          await new Promise(resolve=>{
            const done=()=>{revealApp();resolve();};
            const replay=window.IFMLaunch?.(murSplash,done);
            if(replay)replay.ready();else done();
          });
          panel.remove();
          complete=true;
          observer.disconnect();
          delete scroller.dataset.noTabSwipe;
          document.removeEventListener('click',pick,true);
          parent.IFMGuide.completed(window);
          document.querySelector('#v').focus({preventScroll:true});
        }});
    }
    const observer = new MutationObserver(() => mark());
    when('body.app-ready .home-view', async () => {
      actor=await art;
      parent.IFMGuide.guiding(window);
      document.body.append(skip);
      observer.observe(document.querySelector('#v'),{subtree:true,childList:true});
      show('Привет, я Мур Атаев! Сейчас покажу, что можно делать в приложении.',{stance:'greet',next:async()=>{
        panel.hidden=true;
        actions.replaceChildren();
        await actor?.pullNav();
        document.body.classList.replace('mur-opening','mur-before-calendar');
        show('Нажми «Расписание».',{selector:'#nv [data-view="prog"]',tap:()=>when('.schedule-view .schedule-days',calendar)});
      }});
    });
  }
})();
