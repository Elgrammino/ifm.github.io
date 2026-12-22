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
