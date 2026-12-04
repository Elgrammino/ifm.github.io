const PREFIX = 'ifm2027:' + self.registration.scope + ':';
const DEMO_PREFIX = 'ifm2027:' + new URL('./demo/', self.registration.scope).href + ':';
const CACHE = PREFIX + 'app-82';
const ASSETS = [
 './','./index.html','./data.json','./manifest.json','./tokens.css','./motion.css','./motion.js',
 './assets/css/tailwind.css',
 './assets/games/catoff.html','./assets/games/myra.html',
 './assets/install/particles.js',
 './assets/js/tab-gestures.js','./assets/js/launch.js','./assets/js/transitions.js',
 './assets/js/storage.js','./assets/js/firebase-config.js','./assets/js/remote.js',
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
