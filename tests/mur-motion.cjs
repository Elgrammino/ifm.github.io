const {test}=require('node:test');
const assert=require('node:assert/strict');
const motion=import('../assets/onboarding/mur-finale.mjs');

function boot(p,side){
  const [hip,knee,ankle]=side==='near'
    ? [[180,212],[160,255],[151,285]] : [[205,212],[201,255],[200,285]];
  let [x,y]=ankle;
  for(const [[cx,cy],joint] of [[knee,'Knee'],[hip,'Hip']]){
    const a=p.pose[side+joint]*Math.PI/180,dx=x-cx,dy=y-cy;
    x=cx+dx*Math.cos(a)-dy*Math.sin(a);
    y=cy+dx*Math.sin(a)+dy*Math.cos(a);
  }
  return {x:x-ankle[0],y:y-ankle[1]+2*p.rootY};
}

test('small steps transfer weight between two planted boots in both directions',async()=>{
  const {stepPose}=await motion;
  for(const distance of [-42,-16,16,42]){
    for(let i=0;i<=60;i++){
      const u=i/60,q=stepPose(distance,u),x=distance*u*u*(3-2*u);
      const side=(distance>0)===(u<.5)?'far':'near';
      const foot=boot(q,side);
      assert.ok(Math.abs(foot.x+x-(u<.5?0:distance))<.001);
      assert.ok(Math.abs(foot.y)<.001);
    }
  }
});

test('both soles return to the floor as knees absorb the landing',async()=>{
  const {hopPose}=await motion;
  for(const side of ['near','far']){
    assert.ok(boot(hopPose(.5),side).y < -8);
    assert.ok(hopPose(.83).rootY>3);
    for(const t of [0,.83,.94,1]){
      const foot=boot(hopPose(t),side);
      assert.ok(Math.hypot(foot.x,foot.y)<.001);
    }
  }
});

test('phone finale stays within joint speed limits at 60 fps',async()=>{
  const {finale}=await motion;
  for(const width of [.59,.77,.86]){
    let prev=finale(0,width);
    for(let i=1;i<480;i++){
      const q=finale(i/60,width);
      for(const side of ['near','far']){
        for(const [joint,limit] of [['Knee',23],['Elbow',15],['Shoulder',10]]){
          const key=side+joint;
          const angle=(q.pose[key]||0)-(prev.pose[key]||0);
          assert.ok(Math.abs((angle+540)%360-180)<limit,key+' at '+i);
        }
      }
      prev=q;
    }
  }
});
