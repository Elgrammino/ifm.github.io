const { onRequest }=require('firebase-functions/v2/https');
const { defineSecret }=require('firebase-functions/params');
const { initializeApp }=require('firebase-admin/app');
const { getAuth }=require('firebase-admin/auth');
const { getDatabase }=require('firebase-admin/database');
const webpush=require('web-push');
const { createHandler }=require('./core.cjs');

const vapidPrivate=defineSecret('IFM_VAPID_PRIVATE_KEY');
const enrollKey=defineSecret('IFM_PUSH_ENROLLMENT_CODE');
const CAPACITY=400, RETENTION=90*86400000;
const active=(record,now)=>Number.isFinite(record?.updatedAt)&&record.updatedAt>=now-RETENTION;
let db;
function ref(path){
  if(!db)db=getDatabase(initializeApp({databaseURL:process.env.IFM_PUSH_DATABASE_URL}));
  return db.ref('ifmPushPrivate/'+path);
}

exports.ifmPush=onRequest({region:'asia-southeast1',timeoutSeconds:150,maxInstances:3,secrets:[vapidPrivate,enrollKey]},(req,res)=>{
  const origin=process.env.IFM_PUSH_ORIGIN;
  if(!origin||!process.env.IFM_PUSH_DATABASE_URL||!process.env.IFM_VAPID_PUBLIC_KEY||!process.env.IFM_VAPID_SUBJECT)return res.status(503).json({error:'not_configured'});
  const handler=createHandler({
    origin,enrollmentCode:enrollKey.value(),
    verify:token=>{ref('subscriptions');return getAuth().verifyIdToken(token,true)},
    organizers:()=>new Set((process.env.IFM_PUSH_ORGANIZER_UIDS||'').split(',').map(s=>s.trim()).filter(Boolean)),
    store:{
      async put(id,value){
        const now=Date.now();
        const result=await ref('subscriptions').transaction(current=>{
          const all=current||{};
          // Bound the size and prune abandoned signups older than 90 days.
          for(const [key,record] of Object.entries(all))if(!active(record,now))delete all[key];
          if(!Object.hasOwn(all,id)&&Object.keys(all).length>=CAPACITY)return undefined;
          all[id]=value;
          return all;
        });
        return result.committed;
      },
      remove:id=>ref('subscriptions/'+id).remove(),
      async list(){
        const records=(await ref('subscriptions').once('value')).val()||{};
        const now=Date.now();
        return Object.entries(records).filter(([,record])=>active(record,now)).slice(0,CAPACITY);
      },
      async reserve(now){
        return (await ref('lastSendAt').transaction(previous=>!previous||now-previous>=60000?now:undefined)).committed;
      }
    },
    push:(sub,payload)=>webpush.sendNotification(sub,JSON.stringify(payload),{
      TTL:300,urgency:'high',timeout:5000,
      vapidDetails:{subject:process.env.IFM_VAPID_SUBJECT,publicKey:process.env.IFM_VAPID_PUBLIC_KEY,privateKey:vapidPrivate.value()}
    })
  });
  return handler(req,res);
});
