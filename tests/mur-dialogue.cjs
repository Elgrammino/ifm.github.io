const {test}=require('node:test');const assert=require('node:assert/strict');
test('speech opens the existing jaw only in the speaking beats and closes afterward',async()=>{
 const {speechTrack,mouthAt}=await import('../assets/onboarding/mur-stage.mjs');
 const track=speechTrack('Привет, Мур! Нажми дальше.');
 assert.ok(track.duration>1000&&track.beats.length>5);
 assert.equal(mouthAt(track,-1),0);assert.equal(mouthAt(track,track.duration+10),0);
 for(const beat of track.beats){assert.equal(mouthAt(track,beat.start),0);assert.ok(mouthAt(track,(beat.start+beat.end)/2)>.3);}
 assert.equal(mouthAt(track,track.beats[0].end+5),0);
});
test('dialogue triangle follows the actual crown during turns, head motion and either facing',async()=>{
 const {headAnchor,coachPlacement}=await import('../assets/onboarding/mur-stage.mjs');
 for(const width of [320,390,430])for(const x of [width*.25,width*.75])for(const facing of [-1,1])for(const head of [-11,0,11]){
  const at={x,y:500,w:190}; const crown=headAnchor(at,facing,{head,spine:2,breath:1});
  const box={width:Math.min(300,width-30),height:85},p=coachPlacement(crown,box,{left:0,right:width,top:47});
  assert.ok(p.left>=10&&p.left+box.width<=width-10+.001);
  assert.ok(Math.abs(p.left+p.tail-crown.x)<.001);assert.ok(Math.abs(crown.y-(p.top+box.height)-17)<.001);
 }
 const left=headAnchor({x:100,y:500,w:200},1,{}),right=headAnchor({x:100,y:500,w:200},-1,{});
 assert.ok(Math.abs(left.x+right.x-200)<.001);
});
