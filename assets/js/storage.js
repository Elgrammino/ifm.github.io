/* Local visitor data, shared validation and regression helpers. */
(function (root) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const record = (value, check) => Object.fromEntries(Object.entries(object(value) ? value : {}).filter(([key, item]) => /^[a-zA-Z0-9_-]+$/.test(key) && check(item)));
  const validEvent = e => object(e) && /^[a-zA-Z0-9_-]+$/.test(e.id) && Number.isInteger(e.day) && e.day >= 0 && e.day <= 2 && typeof e.t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.t) && Number.isInteger(e.d) && e.d > 0 && e.d <= 1440 && ['lec','con','show','party','dealer','brk'].includes(e.type) && typeof e.title === 'string';
  const fin = Number.isFinite;
  const validLive = l => object(l) && (l.started === undefined || fin(l.started)) && (l.ended === undefined || fin(l.ended)) && (l.delay === undefined || (Number.isInteger(l.delay) && l.delay >= 0 && l.delay <= 720)) && (l.start === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(l.start));
  const validProd = p => object(p) && /^[a-zA-Z0-9_-]+$/.test(p.id) && /^[a-zA-Z0-9_-]+$/.test(p.sp) && typeof p.n === 'string' && p.n.trim() && object(p.shop) && typeof p.shop.n === 'string' && /^https:\/\//.test(p.shop.u) && (p.after === undefined || p.after === null || (Number.isInteger(p.after) && p.after >= 0 && p.after <= 1440)) && fin(p.ts);
  const safePhoto = value => typeof value === 'string' && value.length <= 350000 && (value === '' || /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value) || /^https:\/\//.test(value) || (/^[a-zA-Z0-9_./-]+$/.test(value) && !value.includes('..')));
  const validSpeaker = value => object(value) && typeof value.name === 'string' && value.name.trim() && typeof value.bio === 'string' && typeof value.role === 'string' && safePhoto(value.photo || '');
  function portraitLayout(value){
    const layer = input => ({
      x: fin(input?.x) ? Math.max(-100,Math.min(100,input.x)) : 0,
      y: fin(input?.y) ? Math.max(-100,Math.min(100,input.y)) : 0,
      scale: fin(input?.scale) ? Math.max(.2,Math.min(3,input.scale)) : 1
    });
    return {text:layer(value?.text),photo:layer(value?.photo),name:layer(value?.name),surname:layer(value?.surname)};
  }
  const state = value => {
    const s = object(value) ? value : {};
    return {
      ...(s.mode === 'live' ? {mode:'live'} : {}),
      ...(s.speakers ? { speakers: record(s.speakers, validSpeaker) } : {}),
      ...(object(s.forum) ? {forum:{links:(Array.isArray(s.forum.links)?s.forum.links:[]).filter(x=>object(x)&&typeof x.n==='string'&&typeof x.u==='string'&&/^https:\/\//.test(x.u)),dealers:(Array.isArray(s.forum.dealers)?s.forum.dealers:[]).filter(x=>object(x)&&typeof x.n==='string'&&typeof x.u==='string'&&/^https:\/\//.test(x.u))}} : {}),
      ...(s.events ? { events: record(s.events, validEvent) } : {}),
      shift: Number.isFinite(s.shift) && Math.abs(s.shift) <= 1440 ? s.shift : 0,
      off: record(s.off, x => typeof x === 'boolean'),
      add: Array.isArray(s.add) ? s.add.filter(validEvent) : [],
      live: record(s.live, validLive),
      prod: Array.isArray(s.prod) ? s.prod.filter(validProd).map(p => ({ id: p.id, sp: p.sp, n: p.n, d: typeof p.d === 'string' ? p.d : '', shop: { n: p.shop.n, u: p.shop.u }, after: Number.isInteger(p.after) ? p.after : null, ts: p.ts })) : [],
      news: Array.isArray(s.news) ? s.news.filter(n => object(n) && typeof n.t === 'string' && typeof n.x === 'string' && Number.isFinite(n.ts)) : []
    };
  };
  function storage(backend, scope, warn = () => {}, { migrateLegacy = true } = {}) {
    const memory = new Map();
    let warned = false;
    return (key, value) => {
      const name = 'ifm2027:' + scope + ':' + key;
      if (value === undefined) {
        if (memory.has(name)) return memory.get(name);
        try {
          const current = backend.getItem(name);
          if (current !== null) return JSON.parse(current);
          if (!migrateLegacy) return null;
          const old = JSON.parse(backend.getItem('d') || 'null');
          if (old && Array.isArray(old.events) && old.events.some(e => e.id === 'a1' && e.title === 'Регистрация участников') && old.events.some(e => e.id === 'c4' && e.title === 'Гала-шоу МФИ')) {
            const previous = JSON.parse(backend.getItem(key) || 'null');
            if (previous !== null) { memory.set(name, previous); backend.setItem(name, JSON.stringify(previous)); }
            return previous;
          }
          return null;
        }
        catch { return null; }
      }
      memory.set(name, value);
      try { backend.setItem(name, JSON.stringify(value)); }
      catch { if (!warned) { warned = true; warn(); } }
      return value;
    };
  }
  const api = { portraitLayout, safePhoto, state, record, validEvent, storage };
  if (typeof module !== 'undefined') module.exports = api;
  else root.IFM = api;
})(globalThis);
