const { createHash, timingSafeEqual } = require('node:crypto');

const PUSH_HOSTS = new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com']);
const asKey = (value, n) => typeof value === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(value) && Buffer.from(value,'base64url').length === n;
function normalizeSubscription(value){
  if(typeof value?.endpoint!=='string'||value.endpoint.length>1600||/[\s\\]/.test(value.endpoint))return null;
  let url;
  try {url=new URL(value.endpoint)}catch{return null}
  const host=url.hostname;
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||url.pathname==='/'||
     !(PUSH_HOSTS.has(host)||host.endsWith('.push.apple.com')))return null;
  const {p256dh,auth}=value.keys||{};
  if(!asKey(p256dh,65)||Buffer.from(p256dh,'base64url')[0]!==4||!asKey(auth,16))return null;
  return {endpoint:url.href,keys:{p256dh,auth}};
}
const digest = value => createHash('sha256').update(value).digest('hex');
const deviceId = sub => digest(JSON.stringify(sub));
const eventId = id => typeof id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id) ? id : '';
function announcement(body){
  const text=typeof body?.text==='string'?body.text.trim():'';
  const event=eventId(body?.eventId);
  if(!text||[...text].length>140||/[\x00-\x1f\x7f]/.test(text)||(body.eventId&&!event))return null;
  return { title:'МФИ 2027',body:text,eventId:event };
}
function createHandler({origin,verify,organizers,store,push,enrollmentCode,now=Date.now}){
  return async (req,res)=>{
    const end=(status,body)=>res.status(status).json(body);
    if(!origin||req.get('Origin')!==origin)return end(403,{error:'origin'});
    res.set('Access-Control-Allow-Origin',origin);
    res.set('Vary','Origin');
    res.set('Cache-Control','no-store');
    if(req.method==='OPTIONS'){
      res.set('Access-Control-Allow-Methods','POST, OPTIONS');
      res.set('Access-Control-Allow-Headers','Content-Type, Authorization');
      return res.status(204).end();
    }
    const raw=req.rawBody;
    if(req.method!=='POST'||!req.is('application/json'))return end(405,{error:'method'});
    if(raw?.length>4096)return end(413,{error:'size'});
    try{
      const data=req.body;
      if(data?.action==='subscribe'||data?.action==='unsubscribe'){
        const sub=normalizeSubscription(data.subscription);
        if(!sub)return end(400,{error:'subscription'});
        if(data.action==='subscribe'){
          const supplied=typeof data.code==='string'&&data.code.length<=128?data.code:'';
          if(typeof enrollmentCode!=='string'||enrollmentCode.length<16||
             !timingSafeEqual(Buffer.from(digest(supplied),'hex'),Buffer.from(digest(enrollmentCode),'hex')))return end(403,{error:'enrollment'});
        }
        const id=deviceId(sub);
        if(data.action==='unsubscribe')await store.remove(id);
        else if(!await store.put(id,{...sub,updatedAt:now()}))return end(429,{error:'capacity'});
        return end(200,{ok:true});
      }
      if(data?.action!=='send')return end(400,{error:'action'});
      const token=/^Bearer ([\w.-]{5,4096})$/.exec(req.get('Authorization')||'')?.[1];
      if(!token)return end(401,{error:'authorization'});
      const identity=await verify(token).catch(()=>null);
      if(!identity)return end(401,{error:'authorization'});
      if(!organizers().has(identity.uid))return end(403,{error:'organizer'});
      const message=announcement(data);
      if(!message)return end(400,{error:'message'});
      if(!await store.reserve(now()))return end(429,{error:'cooldown'});
      const rows=await store.list();
      let accepted=0,failed=0,expired=0;
      for(let i=0;i<rows.length;i+=20){
        await Promise.all(rows.slice(i,i+20).map(async ([id,record])=>{
          const sub=normalizeSubscription(record);
          if(!sub){failed++;return}
          try{await push(sub,message);accepted++}
          catch(error){
            if(error?.statusCode===404||error?.statusCode===410){
              expired++;
              await store.remove(id).catch(()=>{});
            }else failed++;
          }
        }));
      }
      return end(200,{accepted,failed,expired});
    }catch{
      return end(503,{error:'unavailable'});
    }
  };
}
module.exports={normalizeSubscription,announcement,createHandler};
