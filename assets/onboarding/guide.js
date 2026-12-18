/* Admin preview. The rehearsal runs in a separate instance of the real app. */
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
    dialog.setAttribute('aria-label', 'Предпросмотр обучения с Муром');
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'btn g mur-preview-exit';
    exit.textContent = 'Пропустить';
    const frame = document.createElement('iframe');
    frame.title = 'Выход Мура из портала';
    frame.src = new URL('portal.html', root);
    dialog.append(exit, frame);
    dialog.addEventListener('close', () => {
      active = null;
      dialog.remove();
      origin?.focus({preventScroll:true});
    }, {once:true});
    exit.onclick = () => dialog.close();
    document.body.append(dialog);
    active = {dialog, frame, stage:'portal'};
    dialog.showModal();
    frame.focus();
    return true;
  }
  window.IFMGuide = {
    replay,
    advance(source) {
      if (active?.stage !== 'portal' || active.frame.contentWindow !== source) return;
      active.stage = 'app';
      active.frame.title = 'Обучение на экранах МФИ 2027';
      active.frame.src = new URL('../../index.html?mur-preview=1', root);
      active.frame.focus();
    },
    previewData(source) {
      if (!adm || active?.stage !== 'app' || active.frame.contentWindow !== source) return null;
      return JSON.parse(JSON.stringify({program:D,state:S}));
    },
    finish(source) {
      if (active?.frame.contentWindow === source) active.dialog.close();
    }
  };

  function rehearse() {
    const panel = document.createElement('aside');
    panel.className = 'mur-coach';
    panel.innerHTML = '<canvas aria-hidden="true"></canvas><div><strong>Мур Атаев</strong><p role="status"></p><div class="mur-coach-actions"></div></div>';
    const speech = panel.querySelector('p');
    const actions = panel.querySelector('.mur-coach-actions');
    const art = document.createElement('script');
    art.src = new URL('mur-ataev.js',root);
    art.onload = () => {
      const cat = window.MurAtaev.create(panel.querySelector('canvas'), {scale:1});
      cat.drawAt(.6,{gazeX:.4});
    };
    document.head.append(art);
    let highlighted = [], targetSelector = '', nextStep, eventId, cancelWait;
    const close = () => parent.IFMGuide.finish(window);
    const scroller = document.querySelector('#app-scroll');
    const sheet = document.querySelector('#sh');
    scroller.dataset.noTabSwipe = '';
    // Keep using the actual buttons and their handlers. Only the current
    // action and the field for practice can be used during this rehearsal.
    document.addEventListener('click', event => {
      if (panel.contains(event.target) || event.target.closest('#event-note')) return;
      const target = targetSelector && event.target.closest(targetSelector);
      if (!target || !nextStep) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const advance = nextStep;
      nextStep = null;
      requestAnimationFrame(() => advance(target));
    },true);
    document.addEventListener('keydown',event => {
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();}
    },true);
    function place() {
      const inSheet = sheet.style.display === 'block';
      panel.classList.toggle('mur-coach-sheet',inSheet);
      if(inSheet) {
        if(panel.parentElement!==sheet) sheet.prepend(panel);
      } else if(panel.parentElement!==document.body) {
        document.querySelector('.tab-viewport').before(panel);
      }
    }
    function clear() {
      highlighted.forEach(node => node.classList.remove('mur-guide-target'));
      highlighted = [];
    }
    function mark(reveal = false) {
      const nodes = targetSelector ? [...document.querySelectorAll(targetSelector)] : [];
      if (nodes.length === highlighted.length && nodes.every((node,i)=>node===highlighted[i])) return;
      clear();
      highlighted = nodes;
      highlighted.forEach(node => node.classList.add('mur-guide-target'));
      if (reveal && highlighted.length === 1 && !highlighted[0].closest('#nv')) {
        highlighted[0].scrollIntoView({block:'center',inline:'nearest'});
      }
    }
    function action(label, run) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn g';
      button.textContent = label;
      button.onclick = run;
      actions.append(button);
      return button;
    }
    function show(text, selector = '', onTap) {
      cancelWait?.();
      place();
      speech.textContent = text;
      actions.replaceChildren();
      targetSelector = selector;
      nextStep = onTap;
      mark(true);
    }
    function when(selector, run) {
      cancelWait?.();
      let timer;
      const observer = new MutationObserver(check);
      cancelWait = () => {observer.disconnect();clearTimeout(timer);cancelWait=null;};
      function check() {
        const node = document.querySelector(selector);
        if (!node) return;
        cancelWait();
        run(node);
      }
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-pressed']});
      timer = setTimeout(() => {
        show('Не получилось открыть этот шаг. Можно начать знакомство заново.');
        action('Сначала',()=>location.reload());
      },4500);
      check();
    }
    function dates() {
      show('На какой день собираешься? Выбери дату.', '.schedule-view .schedule-day', chooseDate);
    }
    function chooseDate(button) {
        const index = Number(button.dataset.filterKey.split('-').at(-1));
        const events = EV().filter(item => item.day === index && !S.off[item.id]);
        const event = events.find(item => item.type === 'lec') || events[0];
        if (!event) {
          show('На этот день пока нет событий. Выбери другую дату.', '.schedule-view .schedule-day', chooseDate);
          return;
        }
        eventId = event.id;
        when('.schedule-content:not(.schedule-turning) button[data-event-id='+CSS.escape(eventId)+']',save);
    }
    function save() {
      show('Хочешь попасть на это событие? Нажми звезду рядом.', '.schedule-content button[data-event-id='+CSS.escape(eventId)+']', () => {
        show('Теперь найдём его в твоём плане. Открой «Заметки».', '#nv [data-view="notes"]', () => {
          when('.notes-view .subview', () => {
            show('Нажми «Моё расписание».', '.notes-view .subview button:nth-child(2)', () => {
              when('.saved-day [data-open-event='+CSS.escape(eventId)+']', () => {
                show('Вот оно. Открой событие, покажу, где сделать запись.', '.saved-day [data-open-event='+CSS.escape(eventId)+']', () => {
                  when('#sh #event-note', field => {
                    show('Услышал идею? Запиши её здесь. Потом вспомнишь и мысль, и у кого её услышал.', '#sh #event-note');
                    field.scrollIntoView({block:'center'});
                    action('Дальше', () => { closeSh(false,false); commitTab('home'); finishScene(); });
                  });
                });
              });
            });
          });
        });
      });
    }
    function finishScene() {
      show('Во время форума открывай «Сейчас». Здесь видно, что идёт и что будет дальше.', '.home-view .ann');
      action('Готово',close).focus({preventScroll:true});
      const speakerWithProps = speakers().find(person => prods(person));
      if (speakerWithProps) action('Где искать реквизит', () => {
        openSp(speakerWithProps.id);
        when('#sh .product-card', () => {
          show('Реквизит ищи в профиле спикера, ниже выступлений. У предмета здесь будут описание и ссылки, если они уже открыты.', '#sh .product-card:first-of-type');
          document.querySelector('#sh .product-card').scrollIntoView({block:'center'});
          action('Готово',close);
        });
      });
    }
    const observer = new MutationObserver(() => mark());
    when('body.app-ready .home-view', () => {
      observer.observe(document.querySelector('#v'),{subtree:true,childList:true});
      show('Пойдём найдём лекцию. Открой «Расписание».', '#nv [data-view="prog"]', () => {
        when('.schedule-view .schedule-days', dates);
      });
    });
  }
})();
