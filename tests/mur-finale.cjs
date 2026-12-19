const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const mod=import('../assets/onboarding/mur-finale.mjs');
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

test('reference beat order: greet → two-paw cloth → dip → cover → drop → empty',async()=>{
  const {finale,duration}=await mod;
  assert.deepEqual([.2,2.7,3.8,5.4,7.02,7.8,8.5,8.93].map(t=>finale(t).stage),
    ['entrance','greeting','reach','unfold','dip','sweep','drop','empty']);
  near(duration,9.04);
  assert.ok(finale(2.7).pose.openNear>.95);
  assert.equal(finale(4.2).pose.openNear,0);
  assert.equal(finale(1.7).travel,1);
});
test('both hands hold the same authored corners continuously until the throw',async()=>{
  const {finale,grip,silkState}=await mod;
  for(let i=0;i<370;i++){
    const t=4.62+i*(7.58-4.62)/370,p=finale(t).pose,cloth=silkState(t,p,94,58);
    for(const [side,key] of [['near','l'],['far','r']]){
      const hand=grip(p,side);
      near(hand.x,cloth[key].x);near(hand.y,cloth[key].y);
    }
    assert.ok(cloth.r.x>cloth.l.x,'cloth corners must not swap sides');
  }
  const last=7.579999, first=7.580001;
  const a=silkState(last,finale(last).pose,94,58),b=silkState(first,finale(first).pose,94,58);
  for(const key of ['l','r'])for(const axis of ['x','y'])near(a[key][axis],b[key][axis],.005);
});
test('toss precedes disappearance; there is no second reveal of the cat',async()=>{
  const {finale,silkState}=await mod;
  const y=t=>{const c=silkState(t,finale(t).pose,94,58);return (c.l.y+c.r.y)/2};
  assert.ok(y(7.2)>y(6.48)+25);
  assert.ok(y(7.99)<y(7.28)-100);
  assert.ok(y(8.7)>y(8.3)+65);
  assert.equal(finale(7.985).hidden,false);
  for(let t=7.99;t<9.06;t+=.01)assert.equal(finale(t).hidden,true);
  assert.equal(silkState(8.89,finale(8.89).pose,94,58),null);
  const a=silkState(.4,finale(.4).pose,94,58),b=silkState(3.9,finale(3.9).pose,94,58);
  assert.deepEqual(a.l,b.l);assert.deepEqual(a.r,b.r);
  const sw=fs.readFileSync(join(__dirname,'..','sw.js'),'utf8');
  assert.match(sw,/'\.\/assets\/onboarding\/mur-finale\.mjs'/);
});

test('entrance contacts hold the boots still on the same baseline while the body advances',async()=>{
  const {finale}=await mod;
  const rad=Math.PI/180;
  const joints={
    near:[[180,212],[160,255],[151,285]],
    far:[[205,212],[201,255],[200,285]]
  };
  function endpoint(q,side,distance=.77*192*2){
    const [hip,knee,ankle]=joints[side];
    let [x,y]=ankle;
    for(const [[cx,cy],name] of [[knee,'Knee'],[hip,'Hip']]){
      const angle=(q.pose[side+name]??0)*rad,dx=x-cx,dy=y-cy;
      x=cx+Math.cos(angle)*dx-Math.sin(angle)*dy;
      y=cy+Math.sin(angle)*dx+Math.cos(angle)*dy;
    }
    return {s:q.travel*distance,x:x+q.travel*distance,y:y+2*q.rootY};
  }
  const spans=[
    ['near',52,101,222],['near',149,195,318],['near',238,273,408],
    ['far',2,52,224],['far',98,148,319],['far',195,241,415]
  ];
  for(const w of [.60,.77,.82,1.35]){
    const distance=w*192*2,extra=Math.max(0,Math.round((distance-.77*192*2)/96));
    const scale=distance/(.77*192*2+extra*96);
    for(const [side,a,b,anchor] of spans){
      const offset=extra*96;
      const contacts=Array.from({length:166},(_,i)=>endpoint(finale(i*.01,w),side,distance))
        .filter(v=>v.s>=(a+offset)*scale&&v.s<=(b+offset)*scale);
      assert.ok(contacts.length>5);
      for(const {x,y} of contacts){
        near(x,(anchor-joints[side][2][0]+offset)*scale+joints[side][2][0],.17);
        near(y,285,.17);
      }
    }
  }
  const passing=Array.from({length:165},(_,i)=>endpoint(finale(i*.01),'near')).filter(v=>v.s>12&&v.s<41);
  assert.ok(passing.some(v=>v.y<275),'the swing heel must lift off the ground');
  const stop=finale(1.66);
  near(stop.rootY,0);near(stop.travel,1);
  assert.deepEqual(endpoint(stop,'near'),{s:.77*192*2,x:151+.77*192*2,y:285});
});

test('the cloth-grabbing paw draws in front of the coat without changing reach or guide order',async()=>{
  const {finale,grip}=await mod;
  require('../assets/onboarding/mur-ataev.js');
  const actor=globalThis.MurAtaev;
  let raster;
  const canvas={getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:({data})=>{raster=new Uint8ClampedArray(data);}
  })};
  const rig=actor.create(canvas);
  const reach=finale(5.36).pose;
  assert.equal(finale(3.94).pose.farArmFront,0);
  assert.equal(finale(4.15).pose.farArmFront,1);
  assert.equal(finale(7.98).pose.farArmFront,1);
  assert.equal(finale(7.99).pose.farArmFront,0);
  const oldDepth={...reach,farArmFront:0};
  assert.deepEqual(grip(reach,'far'),grip(oldDepth,'far'));
  const anchor=grip(reach,'far');
  const x=Math.round(anchor.x+.56*actor.width),y=Math.round(anchor.y+161);
  const pixel=()=>Array.from(raster.slice(4*(y*actor.width+x),4*(y*actor.width+x)+4));
  rig.renderPose({...oldDepth,finalLook:1});
  assert.deepEqual(pixel(),[25,23,38,255],'regression setup: coat covers the grip');
  rig.renderPose({...reach,finalLook:1});
  assert.deepEqual(pixel(),[239,139,60,255],'grip is painted in front of the coat');
  // Depth changes only color where opaque layers overlap, not the
  // silhouette that must be covered by the cloth at the moment of vanishing.
  for(const time of [4.15,4.58,5.74,7.58,7.90,7.985]){
    const p={...finale(time).pose,finalLook:1};
    rig.renderPose({...p,farArmFront:0});
    const behind=raster;
    rig.renderPose(p);
    for(let i=3;i<raster.length;i+=4)assert.equal(raster[i],behind[i]);
  }
  const guide=actor.idle(1);
  rig.renderPose(guide);
  const guidePixels=raster;
  rig.renderPose({...guide,farArmFront:0});
  assert.deepEqual(raster,guidePixels);
});
