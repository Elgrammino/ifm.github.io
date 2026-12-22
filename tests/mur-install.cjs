const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
test('QR guide reuses original rig, gestures and portal, without arrow',()=>{
 assert.match(source,/import\('\.\/assets\/onboarding\/mur-install\.mjs'\)/);
 assert.match(source,/Мур Атаев<\/strong>Привет/);
 assert.doesNotMatch(source,/id="install-portal"|portal-point|guidePath\(/);
 assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/mur-install\.mjs/);
});
test('actor visibly emerges, settles on the reserved guide stage',async()=>{
 const {portalActor}=await import('../assets/onboarding/mur-install.mjs');
 const g={cx:195,cy:350,r:120},dock={x:192,y:550,w:190};
 assert.equal(portalActor(1100,g,dock).visible,false);
 assert.equal(portalActor(1260,g,dock).visible,true);
 assert.ok(portalActor(1550,g,dock).cut>0);
 assert.equal(portalActor(1850,g,dock).cut,0);
 assert.deepEqual(portalActor(2340,g,dock).at,dock);
});
test('existing open paw waves before returning to exact pointing pose',async()=>{
 const {installPose}=await import('../assets/onboarding/mur-install.mjs');
 const {aimPoint}=await import('../assets/onboarding/mur-stage.mjs');
 const at={x:192,y:550,w:190}, goal={x:338,y:790};
 const wave=installPose(.55,at,goal);
 assert.ok(wave.openNear>.8);
 const point=installPose(2,at,goal);
 const aim=aimPoint(at,1,goal);
 assert.equal(point.pointFar,1);
 for(const k of ['farShoulder','farElbow','farWrist'])assert.equal(point[k],aim[k]);
 assert.equal(installPose(0,at,goal,1,true).pointFar,1);
});
test('recurring two-beat beckon preserves the indicating hand and settles to a long hold',async()=>{
 const {installPose,INSTALL_REMINDER}=await import('../assets/onboarding/mur-install.mjs');
 const {aimPoint}=await import('../assets/onboarding/mur-stage.mjs');
 const at={x:254,y:570,w:150},goal={x:338,y:744};
 const reach=aimPoint(at,1,goal);
 for(let cycle=0;cycle<3;cycle++){
  const t=INSTALL_REMINDER.first+cycle*INSTALL_REMINDER.period;
  const samples=[.56,.74,.91,1.10,1.25].map(d=>installPose(t+d,at,goal));
  assert.ok(samples.every(p=>p.openNear>.95),'inviting paw is open through both beats');
  assert.ok(Math.abs(samples[1].nearWrist-samples[2].nearWrist)>25,'the wrist actually beckons');
  for(let i=0;i<INSTALL_REMINDER.period;i+=.02){
   const p=installPose(t+i,at,goal);
   assert.equal(p.pointFar,1);
   for(const k of ['farShoulder','farElbow','farWrist'])assert.equal(p[k],reach[k]);
   if(i>=INSTALL_REMINDER.duration)assert.equal(p.openNear,0,'rest between gestures');
  }
  const staticPose=installPose(t+.74,at,goal,1,true);
  assert.equal(staticPose.openNear,0);
  assert.equal(staticPose.pointFar,1);
 }
});
test('native Safari guidance points beyond the web content toward the compact toolbar and fits the reserved lower-right lane',async()=>{
 const {installGeometry}=await import('../assets/onboarding/mur-install.mjs');
 const {aimPoint}=await import('../assets/onboarding/mur-stage.mjs');
 for(const [width,height] of [[320,568],[390,690],[430,820]]){
  const rect={left:width*.56,right:width-24,width:width*.44-24,bottom:height-70,height:140};
  const {dock,goal}=installGeometry(rect,{right:width-20,top:120},{width,height},true);
  assert.ok(goal.x>width*.84&&goal.x<width*.89);
  assert.ok(goal.y>=height+28&&goal.y<=height+44);
  assert.ok(dock.x>width*.58);
  assert.equal(dock.y,rect.bottom-6);
  assert.ok(dock.x<goal.x);
  const p=aimPoint(dock,1,goal);
  assert.ok(p.tip.x<=width&&p.wrist.x<goal.x);
 }
});

test('install intro leaves controls available and supports immediate gesture cancellation',()=>{
 assert.match(source,/const approach=1500;/);
 assert.match(source,/const t=elapsed<approach\?elapsed\*lands\/approach:lands\+elapsed-approach;/);
 assert.doesNotMatch(source,/\.install-acting[^{}]*\.install-preview\s*\{opacity:0/);
 for(const event of ['pointerdown','touchstart','wheel','scroll','focusin'])
  assert.ok(source.includes("screen.addEventListener('"+event+"',fastForward"),event);
 assert.match(source,/prefers-reduced-motion: reduce/);
 assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/app-152/);
});
