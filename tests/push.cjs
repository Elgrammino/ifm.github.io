const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {normalizeSubscription,createHandler}=require('../firebase/push/core.cjs');
const client=require('../assets/js/push');

const enrollmentCode='private-pilot-test-code';
const origin='https://ifm.example.org';
const key=Buffer.concat([Buffer.from([4]),Buffer.alloc(64,3)]).toString('base64url');
const subscription={endpoint:'https://web.push.apple.com/push/fake-local-test',keys:{p256dh:key,auth:Buffer.alloc(16,4).toString('base64url')}};
function harness(){
 const messages=[], stored=new Map();
 let previous;
 const store={async put(id,value){stored.set(id,value);return true},async remove(id){stored.delete(id)},
   async list(){return [...stored]},async reserve(now){if(previous)return false;previous=now;return true}};
 const handler=createHandler({origin,enrollmentCode,organizers:()=>new Set(['organizer']),store,
  async verify(token){return {uid:token}},async push(_sub,msg){messages.push(msg)}});
 const req=async(body,token,from=origin)=>{
  const data={};const res={status(code){data.code=code;return this},set(){},json(b){data.body=b}};
  await handler({body,method:'POST',is:()=>true,get:name=>name==='Origin'?from:name==='Authorization'&&token?'Bearer '+token:undefined},res);
  return data;
 };
 return {req,messages,stored};
}
test('push endpoints must use an allowed HTTPS provider',()=>{
 assert.ok(normalizeSubscription(subscription));
 assert.equal(normalizeSubscription({...subscription,endpoint:'https://example.org/push'}),null);
 assert.equal(normalizeSubscription({...subscription,keys:{auth:'bad',p256dh:key}}),null);
});
test('pilot subscription is gated and an ordinary user cannot send',async()=>{
 const {req,stored,messages}=harness();
 assert.equal((await req({action:'subscribe',subscription})).code,403);
 assert.equal((await req({action:'subscribe',subscription,code:enrollmentCode},undefined,'https://other.example')).code,403);
 assert.equal((await req({action:'subscribe',subscription,code:enrollmentCode})).code,200);
 assert.equal(stored.size,1);
 assert.equal((await req({action:'send',text:'Notice'})).code,401);
 assert.equal((await req({action:'send',text:'Notice'},'visitor')).code,403);
 assert.equal(messages.length,0);
});
test('authorized organizer sends a bounded event notification with a cooldown and opt-out',async()=>{
 const {req,stored,messages}=harness();
 await req({action:'subscribe',subscription,code:enrollmentCode});
 assert.equal((await req({action:'send',text:'Notice',eventId:'not a valid id'},'organizer')).code,400);
 assert.deepEqual((await req({action:'send',text:'Проходите в главный зал',eventId:'a1'},'organizer')).body,{accepted:1,failed:0,expired:0});
 assert.deepEqual(messages,[{title:'МФИ 2027',body:'Проходите в главный зал',eventId:'a1'}]);
 assert.equal((await req({action:'send',text:'Again'},'organizer')).code,429);
 assert.equal((await req({action:'unsubscribe',subscription})).code,200);
 assert.equal(stored.size,0);
});
test('subscription starts in the gesture and uses no network if permission is denied',async()=>{
 let asks=0,http=0,gesture=false;
 const pushManager={getSubscription:async()=>null,subscribe:()=>{
  assert.equal(gesture,true);asks++;env.Notification.permission='denied';
  return Promise.reject(Object.assign(Error('Permission denied'),{name:'NotAllowedError'}));
 }};
 const env={atob,PushManager:function(){},navigator:{serviceWorker:{ready:Promise.resolve({pushManager})}},
  Notification:{permission:'default'},fetch:async()=>{http++}};
 const push=client({endpoint:'https://functions.example.org/push',publicKey:key},env);
 await push.prepare();
 assert.equal(asks,0);
 gesture=true;
 const attempt=push.subscribe(enrollmentCode);
 gesture=false;
 assert.equal(await attempt,'denied');
 assert.equal(asks,1);assert.equal(http,0);
});
test('browser keeps one subscription and removes it locally even if cleanup cannot reach the server',async()=>{
 const calls=[];let stopped=0;
 const existing={toJSON:()=>subscription,unsubscribe:async()=>{stopped++;return true}};
 const env={atob,PushManager:function(){},Notification:{permission:'granted'},
   navigator:{serviceWorker:{ready:Promise.resolve({pushManager:{getSubscription:async()=>existing,subscribe:async()=>existing}})}},
   async fetch(_url,options){const data=JSON.parse(options.body);calls.push(data);return {ok:data.action==='subscribe'}}};
 const push=client({endpoint:'https://functions.example.org/push',publicKey:key},env);
 await push.prepare();
 assert.equal(await push.subscribe(enrollmentCode),'subscribed');
 assert.equal(calls[0].code,enrollmentCode);
 assert.equal(await push.unsubscribe(),'unsubscribed');
 assert.equal(stopped,1);
 assert.equal(calls[1].action,'unsubscribe');
});
test('inactive configuration is idle and an invalid invitation rolls back a new subscription',async()=>{
 let warmups=0,stopped=0,requests=0;
 const created={toJSON:()=>subscription,unsubscribe:async()=>{stopped++;return true}};
 const pushManager={getSubscription:async()=>{warmups++;return null},subscribe:async()=>created};
 const env={atob,PushManager:function(){},Notification:{permission:'default'},
  navigator:{serviceWorker:{ready:Promise.resolve({pushManager})}},
  fetch:async()=>{requests++;return {status:403,ok:false}}};
 const disabled=client({},env);
 await disabled.prepare();
 assert.equal(await disabled.subscribe(enrollmentCode),'unsupported');
 assert.equal(warmups,0);
 const push=client({endpoint:'https://functions.example.org/push',publicKey:key},env);
 await push.prepare();
 assert.equal(await push.subscribe('too-short'),'invalid-code');
 assert.equal(requests,0);
 assert.equal(await push.subscribe(enrollmentCode),'invalid-code');
 assert.equal(requests,1);
 assert.equal(stopped,1);
});
test('service worker shows a notification and opens only a validated event in the IFM scope',async()=>{
 const listeners={},notices=[],windows=[];
 const scope='https://ifm.example.org/ifm.github.io/';
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../sw.js'),'utf8'),{URL,self:{
  addEventListener:(name,cb)=>listeners[name]=cb,registration:{scope,showNotification:async(...a)=>notices.push(a)},
  clients:{openWindow:async url=>windows.push(url)}
 }});
 let wait;
 listeners.push({data:{json:()=>({body:'Задержка до 17:20',eventId:'b1'})},waitUntil:p=>wait=p});
 await wait;assert.equal(notices.length,1);assert.equal(notices[0][1].data.id,'b1');
 let closed=0;
 listeners.notificationclick({notification:{close(){closed++},data:notices[0][1].data},waitUntil:p=>wait=p});
 await wait;assert.equal(closed,1);
 assert.equal(windows[0],scope+'index.html?app=1&pushEvent=b1');
 listeners.notificationclick({notification:{close(){},data:{id:'https://other.example/'}},waitUntil:p=>wait=p});
 await wait;assert.equal(windows[1],scope+'index.html?app=1&pushNews=1');
});
test('the organizer ID token is sent in an Authorization header only after sign-in',async()=>{
 const remote=require('../assets/js/remote');
 const calls=[];
 const app=remote({databaseURL:'https://test.firebaseio.com',apiKey:'public-test'},async(url,opts)=>{
  calls.push({url,opts});
  if(url.includes('signInWithPassword'))return {ok:true,json:async()=>({idToken:'fake-test-token',localId:'organizer',expiresIn:3600})};
  return {ok:true,json:async()=>({accepted:1,failed:0,expired:0})};
 });
 const target='https://functions.example.org/push';
 await assert.rejects(app.sendPush(target,{text:'Notice'}),/Login required/);
 assert.equal(calls.length,0);
 await app.login('test@example.org','test-only');
 await assert.rejects(app.sendPush('http://functions.example.org/push',{text:'Notice'}),/Invalid push endpoint/);
 const result=await app.sendPush(target,{text:'Notice',eventId:'a1'});
 assert.equal(result.accepted,1);
 assert.equal(calls[1].url,target);
 assert.equal(calls[1].opts.headers.Authorization,'Bearer fake-test-token');
 assert.deepEqual(JSON.parse(calls[1].opts.body),{text:'Notice',eventId:'a1',action:'send'});
});
test('a cold launch holds the selected event until the IFM splash is gone',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8').replace(/\r\n/g,'\n');
 const body=html.split('function startApp(){\n')[1].split('\nasync function retireDemo()')[0];
 const opened=[];
 const ctx=vm.createContext({
  URL,location:{href:'https://ifm.example.org/ifm.github.io/index.html?app=1&pushEvent=a1'},history:{replaceState(){}},
  openEv:id=>opened.push(id),clearTimeout(){},setTimeout,setInterval(){},loadDeadline:0,launchOffline:false,previewLecture:false,
  sessionStorage:{getItem:()=>true},pushClient:{enabled:true},render(){},tickKey(){},tick(){},finishLoading(){},sync(){},EV:()=>[{id:'a1',day:0}],
  document:{body:{classList:{contains:()=>false}},addEventListener(){}},$:()=>({style:{display:'none'}})
 });
 vm.runInContext("let tab='home',day,lastTick,resumeOffer,openPushAfterReveal;const params=new URL(location.href).searchParams;function startApp(){"+body+";startApp()",ctx);
 assert.equal(opened.length,0);
 vm.runInContext('openPushAfterReveal()',ctx);
 assert.deepEqual(opened,['a1']);
 assert.equal(vm.runInContext('tab',ctx),'prog');
});
