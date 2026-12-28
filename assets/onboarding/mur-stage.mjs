import {duration,finale,stepPose,hopPose,restLegPose,silkState,makeFinalSilk} from './mur-finale.mjs';
// Source pixels and pivots match mur-ataev.js before its 1/2 raster scale.
const R=Math.PI/180;
const AX=.56, SOLE=161, W=192;
const FAR={s:[209,141],e:[218,172],w:[229,209]};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angle=(x,y)=>Math.atan2(y,x);
const degrees=a=>((a/R+180)%360+360)%360-180;

// Two-bone reach with a slightly bent elbow. The wrist then aims the index,
// not the forearm, so its ray still meets a target outside the arm's reach.
export function aimPoint(at, view, goal) {
  const x=2*((goal.x-at.x)*W/(at.w*view)+AX*W-16),y=2*((goal.y-at.y)*W/at.w+SOLE-8);
  const {s,e,w}=FAR, dx=x-s[0],dy=y-s[1], distance=Math.max(1,Math.hypot(dx,dy));
  const l1=Math.hypot(e[0]-s[0],e[1]-s[1]),l2=Math.hypot(w[0]-e[0],w[1]-e[1]);
  // Leave enough space for the paw before the target, if it is close by.
  // Keep the indicating wrist outside the coat/head silhouette even for
  // almost vertical targets. The index itself still aims at the exact goal.
  const reach=clamp(distance-46,53,l1+l2-2);
  const facing=clamp(angle(dx,dy),-55*R,55*R);
  const a=facing+Math.acos(clamp((l1*l1+reach*reach-l2*l2)/(2*l1*reach),-1,1));
  const elbow=[s[0]+l1*Math.cos(a),s[1]+l1*Math.sin(a)];
  const wrist=[s[0]+reach*Math.cos(facing),s[1]+reach*Math.sin(facing)];
  const b=angle(wrist[0]-elbow[0],wrist[1]-elbow[1]);
  const ray=angle(x-wrist[0],y-wrist[1]);
  const a0=angle(e[0]-s[0],e[1]-s[1]),b0=angle(w[0]-e[0],w[1]-e[1]);
  const world=(px,py)=>({x:at.x+at.w*view*((16+px/2)/W-AX),y:at.y+at.w*(8+py/2-SOLE)/W});
  return {
    farShoulder:degrees(a-a0),farElbow:degrees(b-a-(b0-a0)),farWrist:degrees(ray-b+b0-Math.PI/2),
    wrist:world(...wrist),tip:world(wrist[0]+.82*44*Math.cos(ray),wrist[1]+.82*44*Math.sin(ray))
  };
}
// Leave a clear lane to the target on the indicating side. Both alternatives
// respect the screen edge and preserve the original stance when it has room.
export function pointingStand(base, goal, width) {
  if(!goal)return {...base,face:1};
  const margin=Math.min(width/2,base.w*.29+6);
  const gap=base.w*.40;
  const left=clamp(Math.min(base.x,goal.x-gap),margin,width-margin);
  const right=clamp(Math.max(base.x,goal.x+gap),margin,width-margin);
  const candidates=[{x:left,face:1},{x:right,face:-1}];
  const cost=c=>Math.abs(c.x-base.x)+6*Math.max(0,gap-(goal.x-c.x)*c.face);
  const chosen=cost(candidates[0])<=cost(candidates[1])?candidates[0]:candidates[1];
  return {...base,...chosen};
}
// Crown anchor in the exact rig coordinate system, including ear/head/spine
// turns, mirroring, and the breathing translation performed by renderPose.
export function headAnchor(at,view,p={}) {
  const rot=([x,y],[cx,cy],deg=0)=>{const a=deg*R,c=Math.cos(a),s=Math.sin(a);return [cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]};
  const project=(point)=>{
    const q=rot(point,[190,121],p.head);q[1]-=p.neck||0;
    const [x,y]=rot(q,[190,207],p.spine);
    return {x:at.x+at.w*view*((16+x/2+(p.x||0))/W-AX),y:at.y+at.w*(8+y/2+(p.y||0)-(p.breath||0)/2-SOLE)/W};
  };
  const left=project(rot([161,22],[168,60],p.nearEar)),right=project(rot([245,35],[236,63],p.farEar));
  return {x:(left.x+right.x)/2,y:Math.min(left.y,right.y)};
}
// Dialog is silent text, not audio: small syllabic jaw accents, with breath
// between clauses and a closed mouth once the line has been delivered.
export function speechTrack(text){
  let t=0; const beats=[];
  for(const word of String(text).match(/[\p{L}\p{N}]+|[.,!?…:;—]+/gu)||[]){
    if(/^[.,!?…:;—]/.test(word)){t+=/[.!?…]/.test(word)?260:140;continue;}
    const count=Math.max(1,(word.match(/[аеёиоуыэюяaeiouy]/gi)||[]).length);
    for(let i=0;i<count;i++){const len=95+((i+word.length)%3)*22;beats.push({start:t,end:t+len,open:.38+.14*((i+word.length)%3)});t+=len+28;}
    t+=45;
  }
  return {beats,duration:t};
}
export function mouthAt(track,elapsed){
  if(!track||elapsed<0||elapsed>=track.duration)return 0;
  const b=track.beats.find(x=>elapsed>=x.start&&elapsed<x.end);
  return b?b.open*Math.sin(Math.PI*(elapsed-b.start)/(b.end-b.start)):0;
}
export function coachPlacement(anchor,box,screen){
  const edge=10,halfTail=12, gap=7;
  const left=clamp(anchor.x-box.width/2,screen.left+edge,screen.right-box.width-edge);
  // The actual triangle is centred independently of the text rectangle.
  const tail=clamp(anchor.x-left,halfTail,box.width-halfTail);
  return {left,top:Math.max(screen.top+edge,anchor.y-box.height-gap-10),tail};
}

export function createMurStage() {
  const sprite=document.createElement('canvas');
  sprite.className='mur-actor';
  sprite.hidden=true;
  sprite.setAttribute('aria-hidden','true');
  document.body.append(sprite);
  const cat=MurAtaev.create(sprite,{scale:2});
  const nav=document.getElementById('nv');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const mix=(a,b,t)=>a+(b-a)*t;
  const phase=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
  const ease=t=>t*t*(3-2*t);
  const step=(p,a,b)=>ease(phase(p,a,b));
  const size=()=>Math.min(innerWidth*.66,innerHeight*.32,310);
  const large=()=>Math.min(innerWidth*1.2,innerHeight*.62,570);
  const floor=()=>innerHeight-nav.offsetHeight;
  const center=()=>({x:innerWidth*.5,y:innerHeight*.82,w:large()});
  const stand=side=>({x:innerWidth*(side ? .76:.30),y:floor(),w:size()});
  let mode='intro',frame,current,pose={},view=1,kind,target,refresh,headListener,track,speechStart=0;
  const say=text=>{track=speechTrack(text);speechStart=performance.now();};
  const silence=()=>{track=null;};
  function draw(at,values,side=1) {
    current=at;
    values={...restLegPose,...values};
    pose=values;
    view=side;
    sprite.hidden=false;
    sprite.style.width=at.w+'px';
    sprite.style.transformOrigin=(AX*100)+'% 50%';
    sprite.style.transform=`translate3d(${at.x-at.w*AX}px,${at.y-at.w*SOLE/W}px,0) scaleX(${side})`;
    cat.renderPose(values);
    headListener?.(headAnchor(at,side,values));
  }
  function between(a,b,t) {
    return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),w:mix(a.w,b.w,t)};
  }
  function animate(ms,paint) {
    cancelAnimationFrame(frame);
    return new Promise(resolve=>{
      if(reduced.matches){paint(1);resolve();return;}
      let start;
      function tick(now){
        start??=now;
        const p=phase(now-start,0,ms);
        paint(p);
        if(p===1)resolve();else frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    });
  }
  function launchFrame(t,ring) {
    if(mode!=='intro'||t<950)return;
    const at=center();
    // The scan uncovers a stationary character, starting at his shoes.
    const cut=Math.max(0,ring.cy-(at.y-at.w*161/192));
    sprite.style.clipPath=t>=2290?'none':`inset(${cut}px 0 0)`;
    draw(at,{head:-4,nearElbow:14});
  }
  function goalFor(node){
    if(!node?.isConnected)return null;
    const rect=node.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    return {x:rect.left+rect.width/2,y:clamp(rect.top+rect.height/2,0,innerHeight),top:rect.top,height:rect.height,left:rect.left,right:rect.right,bottom:rect.bottom};
  }
  function turn(from,to,p){
    if(from===to)return to;
    const narrow=.36;
    return p<.5?mix(from,Math.sign(from)*narrow,step(p,0,.5)):
      mix(to*narrow,to,step(p,.5,1));
  }
  function point(node,stance='home',options={}){
    if(mode==='final'||mode==='pull')return;
    mode='guide';kind=stance;target=node;
    sprite.style.clipPath='none';
    cancelAnimationFrame(frame);
    const destination=goal=>{
      const base=stance==='greet'?center():stand(stance==='sheet'||stance==='right');
      const safeTop=options.safeTop||0;
      if(stance==='dealer'&&goal){
        const support=(options.support||node)?.getBoundingClientRect();
        if(support){base.y=support.top-2;base.x=clamp(support.left+support.width*.78,base.w*.29+6,innerWidth-base.w*.29-6);}
      }
      // Keep the actual lower part of the detail screen readable. Rather than
      // scrolling it upward, stand just above the field and point down to it.
      if(stance==='sheet'&&goal&&goal.top>innerHeight*.33&&goal.height<innerHeight*.60){
        base.y=Math.min(base.y,Math.max(safeTop+base.w*.94,goal.top-10));
      }
      // Reserve actual measured dialogue height above the crown, not a
      // fixed screen fraction. On short screens scale the actor before
      // moving the bubble away from his head.
      const available=base.y-safeTop-(options.bubbleHeight||0)-29;
      if(available>0)base.w=Math.min(base.w,Math.max(92,available/.80));
      if(stance!=='dealer'&&available<74)base.y=Math.min(innerHeight-12,Math.max(base.y,safeTop+(options.bubbleHeight||0)+104));
      let chosen=pointingStand(base,goal,innerWidth);
      if(goal&&options.interactive&&options.bubbleWidth&&stance!=='dealer'){
        const box={width:options.bubbleWidth,height:options.bubbleHeight};
        const r=coachPlacement(headAnchor(chosen,chosen.face,{head:4}),box,{left:0,right:innerWidth,top:safeTop});
        const intersects=r.left<goal.right&&r.left+box.width>goal.left&&r.top<goal.bottom+4&&r.top+box.height+12>goal.top;
        if(intersects && goal.top>safeTop+box.height+110){
          base.y=goal.top-7;
          base.w=Math.min(base.w,(base.y-safeTop-box.height-32)/.80);
          chosen=pointingStand(base,goal,innerWidth);
        }
      }
      return chosen;
    };
    const firstGoal=goalFor(node),base=destination(firstGoal);
    let from=current||base,initial=pose;
    let face=base.face;
    let oldView=view,started=performance.now(), turning=oldView!==face,settled=false;
    refresh=()=>tick(performance.now());
    function tick(now){
      const goal=goalFor(target), dest=destination(goal);
      if(goal&&dest.face!==face){
        from=current||dest;initial=pose;
        face=dest.face;oldView=view;started=now;turning=true;settled=false;
      }
      const p=reduced.matches?1:phase(now-started,0,stance==='dealer'?740:460);
      const at=between(from,dest,ease(p));
      const side=turn(oldView,face,p);
      const values=MurAtaev.mix(initial,{...MurAtaev.idle(reduced.matches?0:now/1000),...restLegPose,
        ...(kind==='greet'?{head:-4,nearElbow:14}:{head:4,nearElbow:-20})},ease(p));
      if(goal){
        const dx=(goal.x-at.x)*face,dy=goal.y-(at.y-at.w*.43);
        const point=aimPoint(at,face,goal);
        const start=turning ? .49 : .03;
        const reach=step(p,start,1);
        values.head=mix(values.head,clamp(dy/15,-11,11),reach);
        values.gazeX=clamp(dx/75,-1,1)*reach;
        values.gazeY=clamp(dy/60,-1,1)*reach;
        for(const key of ['farShoulder','farElbow','farWrist']){
          const before=initial[key]||0;
          const delay=key==='farShoulder' ? 0 : key==='farElbow' ? .065 : .12;
          const follow=step(p,start+delay,1);
          values[key]=turning
            ? (p<.5?mix(before,0,step(p,0,.47)):point[key]*follow)
            : before+degrees((point[key]-before)*R)*follow;
        }
        values.pointFar=turning
          ? (p<.5?mix(initial.pointFar||0,0,step(p,0,.42)):reach)
          : mix(initial.pointFar||0,1,reach);
      }
      const dx=(dest.x-from.x)*face*2*W/at.w;
      if(p<1 && (Math.abs(dx)>2||turning||Math.abs(dest.y-from.y)>2)){
        const jump=stance==='dealer'||turning||Math.abs(dx)>42||Math.abs(dest.y-from.y)>2;
        const motion=jump?hopPose(p):stepPose(dx,p);
        Object.assign(values,motion.pose);
        at.y+=motion.rootY*at.w/W;
        if(jump)at.y-=Math.sin(Math.PI*phase(p,.18,.81))*at.w*(stance==='dealer'?.17:.067);
      }
      values.mouth=reduced.matches?0:mouthAt(track,now-speechStart);
      draw(at,values,side);
      if(p===1&&!settled){settled=true;options.onSettled?.();}
      if(!reduced.matches)frame=requestAnimationFrame(tick);
    }
    tick(started);
  }
  // With reduced motion there is no idle loop, but reflow still retargets the hand.
  const reflow=()=>{if(mode==='guide'&&reduced.matches)refresh?.();};
  addEventListener('resize',reflow);
  addEventListener('scroll',reflow,true);
  function motionChanged(){
    if(mode!=='guide')return;
    cancelAnimationFrame(frame);
    refresh?.();
  }
  reduced.addEventListener('change',motionChanged);
  async function pullNav(){
    mode='pull';silence();
    const from=center(),to=stand(false),initial=pose;
    const reach={...restLegPose,head:14,spine:-18,nearShoulder:19,nearElbow:5,gazeY:1};
    await animate(1280,p=>{
      const bend=step(p,0,.32),lift=step(p,.32,.61),land=step(p,.54,.96);
      const at=between(from,to,land);
      const values=MurAtaev.mix(MurAtaev.mix(initial,reach,bend),
        {...restLegPose,nearShoulder:38,nearElbow:24,head:-5},lift);
      // Keep the paw on the moving edge until he lets go to jump.
      const distance=(nav.offsetHeight+40)*(1-lift);
      const grip=floor()+distance-paw(false,values,at).y;
      at.y+=bend*grip*(1-land)-Math.sin(Math.PI*land)*to.w*.26;
      const landing=hopPose(phase(p,.48,1));
      at.y+=landing.rootY*at.w/W;
      const body=MurAtaev.mix(values,restLegPose,step(p,.7,1));
      for(const [joint,value] of Object.entries(landing.pose))body[joint]=mix(body[joint],value,step(p,.48,.60));
      draw(at,body);
      nav.style.transform='translateY('+distance+'px)';
    });
    mode='guide';
    nav.style.removeProperty('transform');
  }
  // Follow the same shoulder, elbow and spine pivots as mur-ataev.js.
  function paw(far=false,currentPose=pose,at=current){
    const arm=far?'far':'near';
    let x=far?230:155,y=218;
    function rotate(cx,cy,angle){
      const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      const dx=x-cx,dy=y-cy;
      x=cx+dx*c-dy*s;y=cy+dx*s+dy*c;
    }
    rotate(far?218:143,172,currentPose[arm+'Elbow']||0);
    rotate(far?209:150,141,currentPose[arm+'Shoulder']||0);
    rotate(190,207,currentPose.spine||0);
    return {x:at.x+at.w*view*((16+x/2)/W-AX),y:at.y+at.w*(y/2+8-SOLE)/W};
  }
  async function farewell(){
    mode='final';silence();headListener=null;
    removeEventListener('resize',reflow);
    removeEventListener('scroll',reflow,true);
    reduced.removeEventListener('change',motionChanged);
    document.body.classList.add('mur-ending');
    const silk=makeFinalSilk();
    try{
      // A brief scene cut motivates re-entry from screen left. At no point
      // does the old tour pose slide or warp across the stage.
      const last=sprite.style.opacity||'1';
      await animate(150,p=>{sprite.style.opacity=String((1-p)*Number(last));});
      sprite.style.removeProperty('opacity');
      sprite.style.clipPath='none';
      await animate(duration*1000,p=>{
        const t=p*duration;
        const responsive=Math.min(innerWidth*1.52,innerHeight*.92,740);
        // Keep authored pixels the same size as the cloth grid. At phone
        // densities snap to whole physical pixels when that fits the shot.
        const dpr=window.devicePixelRatio||1;
        const whole=W*Math.max(1,Math.round(responsive*dpr/W))/dpr;
        const w=Math.abs(whole/responsive-1)<.075?whole:responsive;
        const at={x:innerWidth*.51,y:innerHeight*.88,w};
        const start=-w*.26,q=finale(t,(at.x-start)/w);
        const u=w/W, stageRight=(innerWidth-at.x)/u, bottom=(innerHeight-at.y)/u;
        if(!q.hidden){
          const gazeToAudience=step(t,1.56,2.1)*(1-step(t,3.2,3.82));
          draw({...at,x:mix(start,at.x,q.travel),y:at.y+u*q.rootY},
            {...q.pose,finalLook:1,friendly:gazeToAudience*.8});
        }else sprite.hidden=true;
        silk.show(silkState(t,q.pose,stageRight,bottom),at);
      });
    }finally{
      silk.remove();sprite.remove();
    }
  }
  return {launchFrame,point,pullNav,farewell,say,silence,watchHead(listener){headListener=listener;if(current)listener?.(headAnchor(current,view,pose));}};
}
