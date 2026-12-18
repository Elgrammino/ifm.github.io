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
  const reach=clamp(distance-46,l1*.9,l1+l2-2);
  const facing=angle(dx,dy);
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
  let mode='intro',frame,current,pose={},view=1,kind,target,refresh;
  function draw(at,values,side=1) {
    current=at;
    pose=values;
    view=side;
    sprite.hidden=false;
    sprite.style.width=at.w+'px';
    sprite.style.transformOrigin=(AX*100)+'% 50%';
    sprite.style.transform=`translate3d(${at.x-at.w*AX}px,${at.y-at.w*SOLE/W}px,0) scaleX(${side})`;
    cat.renderPose(values);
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
    return {x:rect.left+rect.width/2,y:clamp(rect.top+rect.height/2,0,innerHeight)};
  }
  function turn(from,to,p){
    if(from===to)return to;
    const narrow=.36;
    return p<.5?mix(from,Math.sign(from)*narrow,step(p,0,.5)):
      mix(to*narrow,to,step(p,.5,1));
  }
  function point(node,stance='home'){
    if(mode==='final'||mode==='pull')return;
    mode='guide';kind=stance;target=node;
    sprite.style.clipPath='none';
    cancelAnimationFrame(frame);
    const destination=()=>stance==='greet'?center():stand(stance==='sheet'||stance==='right');
    let from=current||destination(),initial=pose;
    const base=destination(),firstGoal=goalFor(node);
    let face=firstGoal&&firstGoal.x<base.x-8?-1:1;
    let oldView=view,started=performance.now(), turning=oldView!==face;
    refresh=()=>tick(performance.now());
    function tick(now){
      const goal=goalFor(target), dest=destination();
      if(goal&&Math.abs(goal.x-dest.x)>14&&Math.sign(goal.x-dest.x)!==face){
        from=current||dest;initial=pose;
        face=Math.sign(goal.x-dest.x);oldView=view;started=now;turning=true;
      }
      const p=reduced.matches?1:phase(now-started,0,460);
      const at=between(from,dest,ease(p));
      const side=turn(oldView,face,p);
      const values=MurAtaev.mix(initial,{...MurAtaev.idle(reduced.matches?0:now/1000),
        ...(kind==='greet'?{head:-4,nearElbow:14}:{head:4,nearElbow:-20})},ease(p));
      if(goal){
        const dx=(goal.x-at.x)*face,dy=goal.y-(at.y-at.w*.43);
        const point=aimPoint(at,face,goal);
        const reach=step(p,turning ? .49 : .03,1);
        values.head=mix(values.head,clamp(dy/15,-11,11),reach);
        values.gazeX=clamp(dx/75,-1,1)*reach;
        values.gazeY=clamp(dy/60,-1,1)*reach;
        for(const key of ['farShoulder','farElbow','farWrist']){
          const before=initial[key]||0;
          values[key]=turning
            ? (p<.5?mix(before,0,step(p,0,.47)):point[key]*reach)
            : before+degrees((point[key]-before)*R)*reach;
        }
        values.pointFar=turning
          ? (p<.5?mix(initial.pointFar||0,0,step(p,0,.42)):reach)
          : mix(initial.pointFar||0,1,reach);
      }
      const walking=Math.abs(from.x-at.x)>1&&p<1;
      const cycle=Math.sin(4*Math.PI*p)*Math.sin(Math.PI*p);
      if(walking){values.nearHip=cycle*20;values.farHip=-cycle*20;}
      draw(at,values,side);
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
    mode='pull';
    const from=center(),to=stand(false),initial=pose;
    const reach={head:14,spine:-18,nearShoulder:19,nearElbow:5,gazeY:1,nearKnee:12};
    await animate(1280,p=>{
      const bend=step(p,0,.32),lift=step(p,.32,.61),land=step(p,.54,.96);
      const at=between(from,to,land);
      const values=MurAtaev.mix(MurAtaev.mix(initial,reach,bend),
        {nearShoulder:38,nearElbow:24,nearKnee:-18,head:-5},lift);
      // Keep the paw on the moving edge until he lets go to jump.
      const distance=(nav.offsetHeight+40)*(1-lift);
      const grip=floor()+distance-paw(false,values,at).y;
      at.y+=bend*grip*(1-land)-Math.sin(Math.PI*land)*to.w*.26;
      draw(at,MurAtaev.mix(values,{},step(p,.7,1)));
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
    mode='final';
    removeEventListener('resize',reflow);
    removeEventListener('scroll',reflow,true);
    reduced.removeEventListener('change',motionChanged);
    document.body.classList.add('mur-ending');
    const from=current,initial=pose,at=center(),w=at.w,oldView=view;
    const cloth=makeSilk();
    const pocket={nearShoulder:-10,nearElbow:-96,head:10,gazeY:1};
    const toss={nearShoulder:60,nearElbow:67,head:-12,gazeY:-1};
    const hold={nearShoulder:28,nearElbow:12};
    await animate(750,p=>draw(between(from,at,ease(p)),MurAtaev.mix(initial,pocket,step(p,.36,1)),turn(oldView,1,p)));
    await animate(600,p=>{
      draw(at,MurAtaev.mix(pocket,hold,ease(p)));
      cloth.show(paw(),w*.23*p,w*.31*p,p*4);
    });
    await animate(300,p=>{
      draw(at,MurAtaev.mix(hold,toss,ease(p)));
      cloth.show(paw(),w*(.23+.14*p),w*.31,4+p*2);
    });
    const release=paw();
    const ground={x:at.x-w*.19,y:at.y-w*.055};
    await animate(1490,p=>{
      const open=step(p,0,.35),fall=step(p,.76,1);
      const x=mix(release.x,at.x,open)-w*.19*fall;
      const y=mix(release.y,ground.y,p*p)-w*.5*4*p*(1-p);
      draw(at,MurAtaev.mix(toss,{head:10,gazeY:1},step(p,.22,.85)));
      cloth.show({x,y},w*(.37+.41*open-.47*fall),w*(.31+.68*open-.93*fall),6+p*7);
    });
    const puzzled={head:-11,nearEar:-15,farEar:-9,mouth:.22};
    await animate(1180,p=>{
      draw(at,{...MurAtaev.mix({head:10,gazeY:1},puzzled,step(p,.12,.48)),
        blink:Math.sin(Math.PI*phase(p,.52,.66))**2});
    });
    const bend={spine:-35,head:13,gazeY:1,nearShoulder:35,nearKnee:32,farKnee:34};
    await animate(900,p=>{
      const down=step(p,0,.46),up=step(p,.5,1);
      const crouch=down*(1-up);
      sprite.style.clipPath=`inset(0 0 ${w*(15/192+.15*crouch)}px)`;
      draw({...at,y:at.y+w*.15*crouch},MurAtaev.mix(MurAtaev.mix(puzzled,bend,down),hold,up));
      cloth.show(betweenPoint(ground,paw(),up),w*(.31-.14*up),w*(.06+.21*up),13+up*2);
    });
    sprite.style.clipPath='none';
    const snap={...hold,farShoulder:-58,farElbow:-58,head:-6,gazeX:1};
    await animate(480,p=>{
      draw(at,{...MurAtaev.mix(hold,snap,ease(p)),farWrist:38-70*step(p,.76,.9)});
      cloth.show(paw(),w*.17,w*.27,15);
    });
    const origin=paw(true);
    const geometry=IFMParticles.introGeometry(innerWidth,innerHeight);
    const stars=Array.from({length:geometry.arcs},(_,i)=>{
      const star=document.createElement('span');
      star.className='mur-star';star.textContent='✦';
      star.setAttribute('aria-hidden','true');
      document.body.append(star);
      const a=geometry.startAngle+2*Math.PI*i/geometry.arcs;
      return {star,x:geometry.cx+geometry.r*Math.cos(a),y:geometry.cy+geometry.r*Math.sin(a)};
    });
    await animate(1580,p=>{
      const walk=step(p,.1,.95),stride=Math.sin(9*Math.PI*walk);
      draw({...at,x:mix(at.x,-w*.58,walk),y:at.y-6*Math.abs(stride)},
        {...MurAtaev.mix(snap,{...hold,head:-8,gazeX:-1},step(p,0,.3)),nearHip:21*stride,farHip:-21*stride},turn(1,-1,step(p,.06,.29)));
      cloth.show(paw(),w*.17,w*.27,15+walk*14);
      stars.forEach(({star,x,y},i)=>{
        const travel=step(p,.06,1);
        const pt=betweenPoint(origin,{x,y},travel);
        pt.x+=(i?1:-1)*innerWidth*.14*Math.sin(Math.PI*travel);
        pt.y-=innerHeight*.17*Math.sin(Math.PI*travel);
        star.style.transform=`translate3d(${pt.x}px,${pt.y}px,0) rotate(${travel*360}deg) scale(${1.5-1.25*travel})`;
      });
    });
    cloth.remove();sprite.remove();
    stars.forEach(({star})=>star.remove());
  }
  return {launchFrame,point,pullNav,farewell};
}
function betweenPoint(a,b,t){return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}

// Indexed pixel art. Each column drapes independently as the silk opens.
function makeSilk(){
  const canvas=document.createElement('canvas');
  canvas.className='mur-fabric';
  canvas.width=96;canvas.height=96;
  canvas.setAttribute('aria-hidden','true');
  document.body.append(canvas);
  const c=canvas.getContext('2d');
  const silk=['#381237','#5b1944','#8d204a','#b72c52','#df465e','#ff8073'];
  function show({x,y},width,height,t){
    canvas.style.width=width+'px';
    canvas.style.height=height+'px';
    canvas.style.transform=`translate3d(${x-width/2}px,${y}px,0)`;
    c.clearRect(0,0,96,96);
    for(let i=1;i<95;i++){
      const u=i/95,edge=Math.abs(2*u-1);
      const wave=Math.sin(u*19+t);
      const top=Math.round(edge**1.7*14+4+wave*3+5*u);
      const hem=Math.round(89+wave*4-10*edge+2*Math.cos(u*11-t));
      const fold=Math.cos(u*19+t+.6)+.45*Math.sin(u*37+t);
      const shade=Math.round((fold+1.5)*1.62);
      const line=(y,h,color)=>{c.fillStyle=color;c.fillRect(i,y,1,h);};
      line(top,hem-top,'#130d20');
      if(i<3||i>92)continue;
      line(top+2,hem-top-4,silk[shade]);
      if(shade>1)line(hem-19,15,silk[shade-1]);
      if(shade<5)line(top+7,4,silk[shade+1]);
      const trim=shade>2?'#ffda80':'#c37a39';
      line(top+4,2,trim);line(hem-7,2,trim);
      line(hem-11,1,'#ffb759');
      if(i===5||i===90)line(top+4,hem-top-10,trim);
      const dx=Math.abs(i-48);
      for(const mid of [23,73]){
        const d=Math.abs(i-mid);
        if(d<5)line(48-(5-d),2*(5-d),trim);
      }
      if(dx<15){
        const r=Math.round(18*(1-dx/15)**3)+1;
        line(47-r,2*r,trim);
        if(dx<6)line(47-r/2,r,'#fff4c2');
      }
    }
  }
  return {show,remove:()=>canvas.remove()};
}
