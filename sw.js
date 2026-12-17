const PREFIX = 'ifm2027:' + self.registration.scope + ':';
const DEMO_PREFIX = 'ifm2027:' + new URL('./demo/', self.registration.scope).href + ':';
const CACHE = PREFIX + 'app-138';
const ASSETS = [
 './assets/onboarding/guide.js','./assets/onboarding/guide.css','./assets/onboarding/scenes.js','./assets/onboarding/scenes.css',
 './assets/onboarding/media/cat-1.webp',
 './assets/onboarding/media/cat-10.webp',
 './assets/onboarding/media/cat-11.webp',
 './assets/onboarding/media/cat-12.webp',
 './assets/onboarding/media/cat-13.webp',
 './assets/onboarding/media/cat-14.webp',
 './assets/onboarding/media/cat-15.webp',
 './assets/onboarding/media/cat-16.webp',
 './assets/onboarding/media/cat-2.webp',
 './assets/onboarding/media/cat-3.webp',
 './assets/onboarding/media/cat-4.webp',
 './assets/onboarding/media/cat-5.webp',
 './assets/onboarding/media/cat-6.webp',
 './assets/onboarding/media/cat-7.webp',
 './assets/onboarding/media/cat-8.webp',
 './assets/onboarding/media/cat-9.webp',
 './','./index.html','./data.json','./manifest.json','./tokens.css','./motion.css','./motion.js',
 './assets/css/tailwind.css','./assets/css/components.css',
 './assets/games/catoff.html','./assets/games/myra.html','./assets/games/pawlevov.html','./assets/games/pawlevov-atlas.png',
 './assets/install/particles.js',
 './assets/js/schedule-deck.js',
 './assets/js/tab-gestures.js','./assets/js/launch.js','./assets/js/countdown.js','./assets/js/speaker-deck.js','./assets/js/content-editor.js','./assets/js/plan-editor.js','./assets/js/portrait-editor.js','./assets/vendor/moveable/moveable.min.js','./assets/js/transitions.js','./assets/js/delight.js','./assets/js/card-surfaces.js',
 './assets/js/storage.js','./assets/js/firebase-config.js','./assets/js/remote.js','./assets/js/push-config.js','./assets/js/push.js',
 './assets/icons/icon-180.png','./assets/icons/icon-192.png','./assets/icons/icon-512.png','./assets/install/ifm-logo.svg','./assets/install/ifm-ring.svg','./assets/install/mist.js',
 './assets/fonts/ifm-fonts.css','./assets/fonts/literata-cyrillic.woff2','./assets/fonts/literata-latin.woff2',
 './assets/fonts/onest-cyrillic.woff2','./assets/fonts/onest-latin.woff2',
 './assets/participants/ifm-background.webp','./assets/participants/asi.webp','./assets/participants/blake.webp',
 './assets/participants/mind.webp','./assets/participants/umid.webp','./assets/participants/duo.webp','./assets/participants/artak.webp'
];
const urls = new Set(ASSETS.map(file => new URL(file,self.registration.scope).href));
self.addEventListener('install', event => event.waitUntil((async()=>{
 const previous = await caches.keys();
 const cache = await caches.open(CACHE);
 await cache.addAll(ASSETS.map(file => new Request(new URL(file,self.registration.scope),{cache:'reload'})));
 // app-15 has no update button. v35–v40 hide it on the install guide.
 if(previous.includes(PREFIX+'app-15') && !previous.includes(PREFIX+'app-22')){
  await self.skipWaiting();
  return;
 }
 if(previous.some(key=>key.startsWith(PREFIX) && /^app-(3[5-9]|40)$/.test(key.slice(PREFIX.length)))){
  const scope=self.registration.scope;
  const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(client=>client.url.startsWith(scope));
  // Repair the browser entry point without switching workers under an open app or notes editor.
  if(windows.length && windows.every(client=>client.url.split('#')[0]===scope)) await self.skipWaiting();
 }
})()));
self.addEventListener('message', event => {
 if(event.data?.type === 'IFM_ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith(PREFIX) && key !== CACHE) || key.startsWith(DEMO_PREFIX)).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
 const request=event.request,url=new URL(request.url);url.search='';
 if(request.method!=='GET'||!urls.has(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  // Keep the interface tied to its active cache while an update waits.
  if(url.href !== new URL('./data.json',self.registration.scope).href){
   const stored=await cache.match(url.href);
   if(stored)return stored;
  }
  try{
   const response=await fetch(request);if(!response.ok)throw Error('HTTP '+response.status);
   try{await cache.put(url.href,response.clone())}catch{}
   return response;
  }catch{
   const stored=await cache.match(url.href);if(stored)return stored;
   if(request.mode==='navigate'){const page=await cache.match(new URL('./index.html',self.registration.scope).href);if(page)return page}
   return new Response('Offline asset unavailable',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});

self.addEventListener('push',event=>{
 let msg;
 try{msg=event.data?.json()}catch{return}
 if(typeof msg?.body!=='string'||!msg.body.trim()||[...msg.body].length>140||/[\x00-\x1f\x7f]/.test(msg.body))return;
 const id=typeof msg.eventId==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(msg.eventId)?msg.eventId:'';
 event.waitUntil(self.registration.showNotification('МФИ 2027',{
  body:msg.body,icon:new URL('assets/icons/icon-192.png',self.registration.scope).href,
  tag:id?'ifm-event-'+id:'ifm-important',data:{id}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL('index.html',self.registration.scope);
 target.searchParams.set('app','1');
 const id=event.notification.data?.id;
 if(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id))target.searchParams.set('pushEvent',id);
 else target.searchParams.set('pushNews','1');
 event.waitUntil(self.clients.openWindow(target.href));
});
