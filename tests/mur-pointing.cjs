const {test}=require('node:test');
const assert=require('node:assert/strict');

function rotate([x,y],[cx,cy],degrees){
  const a=degrees*Math.PI/180;
  const dx=x-cx,dy=y-cy;
  return [cx+dx*Math.cos(a)-dy*Math.sin(a),cy+dx*Math.sin(a)+dy*Math.cos(a)];
}

test('the drawn fingertip points to real control centers in either facing',async()=>{
  const {aimPoint}=await import('../assets/onboarding/mur-stage.mjs');
  for(const [w,h] of [[320,568],[390,844],[430,932],[844,390]]){
    const size=Math.min(w*.66,h*.32,310);
    const cases=[
      [.76,-1,.1,h-25],  // «Сейчас», from the opposite side.
      [.30,1,.50,h-25],  // «Расписание».
      [.30,1,.30,h-25],  // «Спикеры», almost vertically down.
      [.30,1,.9,h*.31],  // Star button.
      [.76,-1,.5,h*.45], // Notes inside the sheet.
      [.30,1,.5,h*.12],  // Calendar, pointing up.
    ];
    for(const [x,side,tx,y] of cases){
      const at={x:w*x,y:h-56,w:size},goal={x:w*tx,y};
      const {farShoulder,farElbow,farWrist}=aimPoint(at,side,goal);
      const project=point=>{
        point=rotate(point,[229,209],farWrist);
        point=rotate(point,[218,172],farElbow);
        const [u,v]=rotate(point,[209,141],farShoulder);
        return [at.x+at.w*side*((16+u/2)/192-.56),at.y+at.w*((8+v/2-161)/192)];
      };
      const a=project([229,209]),b=project([229,209+.82*44]);
      const dx=b[0]-a[0],dy=b[1]-a[1],gx=goal.x-a[0],gy=goal.y-a[1];
      assert.ok(Math.abs(dx*gy-dy*gx)/Math.hypot(dx,dy)<.01,'ray misses control center');
      assert.ok(dx*gx+dy*gy>0,'paw points away from the control');
    }
  }
});

test('pointing shifts to a clear side and keeps palm and index outside the face and coat',async()=>{
  const {aimPoint,pointingStand}=await import('../assets/onboarding/mur-stage.mjs');
  for(const [w,h] of [[320,568],[390,844],[430,932],[844,390]]){
    const size=Math.min(w*.66,h*.32,310);
    for(const bx of [.30,.76])for(const tx of [.1,.3,.5,.74,.9])for(const ty of [.05,.25,.5,.75,.95]){
      const base={x:w*bx,y:h-56,w:size},goal={x:w*tx,y:h*ty};
      const at=pointingStand(base,goal,w),p=aimPoint(at,at.face,goal);
      const sourceX=q=>(q.x-at.x)*384/(size*at.face)+2*(.56*192-16);
      assert.ok(sourceX(p.wrist)>248,'palm is behind the torso');
      assert.ok(sourceX(p.tip)>248,'index is hidden by the head');
      assert.ok(p.tip.x>=0&&p.tip.x<=w,'index is clipped by the screen');
      const dx=p.tip.x-p.wrist.x,dy=p.tip.y-p.wrist.y;
      const gx=goal.x-p.wrist.x,gy=goal.y-p.wrist.y;
      assert.ok(Math.abs(dx*gy-dy*gx)/Math.hypot(dx,dy)<.01,'pointing ray misses target');
      assert.ok(dx*gx+dy*gy>0,'paw points away from target');
    }
    const home=pointingStand({x:w*.76,y:h-56,w:size},{x:w*.1,y:h-25},w);
    assert.equal(home.face,-1);
    assert.ok(home.x>=w*.65);
  }
});
