/* Blocking and poses for the archive's articulated character. */
export function createMurStage() {
  const sprite = document.createElement('canvas');
  sprite.className = 'mur-actor';
  sprite.setAttribute('aria-hidden','true');
  document.body.append(sprite);
  const cat = MurAtaev.create(sprite,{scale:2});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n,min,max) => Math.min(Math.max(min,max),Math.max(min,n));
  const mix = (a,b,t) => a+(b-a)*t;
  const phase = (t,a,b) => clamp((t-a)/(b-a),0,1);
  const ease = t => t*t*(3-2*t);
  const nav = document.getElementById('nv');
  let run, position, mode = 'intro', target, kind = 'home', watching;
  const size = () => Math.min(innerWidth*.36,160);
  const stageFloor = () => nav.getBoundingClientRect().top + 2;
  const offset = (x,y) => `translate3d(${x-size()/2}px,${y-size()*.88}px,0)`;
  function move(x,y) {
    position = {x,y};
    sprite.style.width = size()+'px';
    sprite.style.transform = offset(x,y);
  }
  function stop() {cancelAnimationFrame(run);run=0;}
  function animate(ms, draw) {
    stop();
    return new Promise(resolve => {
      if(reduced.matches){draw(1);resolve();return;}
      let start;
      function frame(now) {
        start ??= now;
        const p = phase(now-start,0,ms);
        draw(p);
        if(p<1)run=requestAnimationFrame(frame);
        else {run=0;resolve();}
      }
      run=requestAnimationFrame(frame);
    });
  }
  function launchFrame(t, ring) {
    if(mode!=='intro' || t<1190) return;
    const rise = ease(phase(t,1190,1660));
    const jump = phase(t,1660,2360);
    const land = stageFloor();
    const foot = jump===0 ? ring.cy+size()*.86*(1-rise)
      : mix(ring.cy+40,land,ease(jump))-Math.sin(Math.PI*jump)*90;
    move(innerWidth/2,foot);
    const clip = jump===0 ? Math.max(0,foot-ring.cy) : 0;
    sprite.style.clipPath = `inset(0 0 ${clip}px)`;
    sprite.hidden=false;
    const recoil = Math.sin(Math.PI*phase(t,2250,2550));
    cat.renderPose({head:-8*rise+7*recoil,nearShoulder:-38*rise*(1-jump),
      nearElbow:-68*rise*(1-jump),farElbow:-44*rise*(1-jump),
      nearKnee:-22*Math.sin(Math.PI*jump),spine:-8*recoil,tailBase:-18*rise,blink:.6*recoil});
  }
  function placement() {
    const rect = target?.isConnected ? target.getBoundingClientRect() : null;
    const floor = stageFloor();
    if(kind==='star')return {x:innerWidth*.76,y:floor,
      pose:{head:-14,gazeX:.5,gazeY:-1,farShoulder:-33,farElbow:-137,pointFar:1}};
    if(kind==='pull')return {x:Math.min(innerWidth-85,innerWidth*.7),y:floor-6,pose:{nearShoulder:22,nearElbow:26,head:13,gazeY:.8}};
    if(kind==='calendar')return {x:innerWidth/2,y:clamp((rect?.bottom||150)+size()+32,210,floor-12),pose:{nearElbow:-137,farElbow:-129,head:-9,gazeY:-.8,pointNear:1,pointFar:1}};
    if(kind==='sheet' && rect) {
      return {x:innerWidth-68,y:clamp(rect.top-4,size()+84,innerHeight-65),
        pose:{head:16,gazeY:1,farShoulder:24,farElbow:-15,pointFar:1}};
    }
    if(!rect)return {x:innerWidth*.72,y:floor,pose:{head:-6,gazeX:-.3}};
    const mid = rect.left+rect.width/2;
    const navTarget=Boolean(target.closest('#nv'));
    const direction=mid>innerWidth/2?1:-1;
    return {
      x:clamp(mid-(navTarget?38:77)*direction, size()*.43, innerWidth-size()*.43),
      y:navTarget ? floor : clamp(rect.top+rect.height/2+size()*.14,size()+75,floor),
      pose:navTarget?{head:18,gazeY:.9,nearElbow:-16,farShoulder:-19,pointFar:1}:
        {head:-8*direction,gazeX:direction,nearShoulder:direction>0?-36:51,nearElbow:-66,farShoulder:direction>0?-65:40,pointNear:direction<0?1:0,pointFar:direction>0?1:0}
    };
  }
  function drawIdle(now) {
    const dest=placement();
    move(dest.x,dest.y);
    cat.renderPose({...MurAtaev.idle(now/1000),...dest.pose});
    watching=requestAnimationFrame(drawIdle);
  }
  function point(node, pose='home') {
    mode='guide'; target=node;kind=pose;
    cancelAnimationFrame(watching);
    sprite.hidden=false;
    sprite.style.clipPath='none';
    const dest=placement();
    const from=position || {x:innerWidth/2,y:stageFloor()+12};
    animate(370,(p)=>{
      const progress=ease(p);
      move(mix(from.x,dest.x,progress),mix(from.y,dest.y,progress)-Math.sin(Math.PI*p)*18);
      cat.renderPose(MurAtaev.mix({nearHip:24*Math.sin(p*8),farHip:-24*Math.sin(p*8),tailBase:-14},dest.pose,progress));
    }).then(()=>{
      if(kind==='star'&&pose==='star'&&!reduced.matches&&node?.isConnected){
        const rect=node.getBoundingClientRect();
        const spark=document.createElement('span');
        spark.className='mur-star';
        spark.setAttribute('aria-hidden','true');
        spark.textContent='✦';
        document.body.append(spark);
        const flight=spark.animate([
          {transform:`translate(${dest.x+20}px,${dest.y-size()*.79}px) scale(.4)`,opacity:0},
          {opacity:.85,offset:.34},
          {transform:`translate(${rect.left+rect.width/2}px,${rect.top+rect.height/2}px) scale(.64)`,opacity:0}
        ],{duration:420,easing:'ease-out'});
        flight.finished.then(()=>spark.remove(),()=>spark.remove());
      }
      if(mode==='guide'&&!reduced.matches) watching=requestAnimationFrame(drawIdle);
    });
  }
  async function pullNav() {
    mode='pull';
    cancelAnimationFrame(watching);
    const dest=placement();
    const from=position||dest;
    const distance=nav.getBoundingClientRect().height+8;
    sprite.hidden=false;
    sprite.style.clipPath='none';
    try {
      await animate(820,p=>{
        const bend=ease(phase(p,0,.32));
        const lift=ease(phase(p,.32,1));
        nav.style.transform=`translateY(${distance*(1-lift)}px)`;
        move(mix(from.x,dest.x,bend),mix(from.y,dest.y,bend)+43*bend*(1-lift));
        cat.renderPose({head:20*bend-23*lift,spine:-17*bend+17*lift,
          gazeY:1-.6*lift,nearShoulder:24*bend-59*lift,nearElbow:26*bend-74*lift,
          nearKnee:26*bend*(1-lift),farKnee:17*bend*(1-lift)});
      });
    } finally {nav.style.removeProperty('transform');}
  }
  async function farewell(say) {
    mode='final';
    cancelAnimationFrame(watching);
    const x=innerWidth*.53, floor=stageFloor();
    move(x,floor);
    const fabric=document.createElement('div'), star=document.createElement('div'), shade=document.createElement('div');
    fabric.className='mur-fabric'; star.className='mur-star'; shade.className='mur-final-shade';
    fabric.setAttribute('aria-hidden','true');star.setAttribute('aria-hidden','true');shade.setAttribute('aria-hidden','true');
    star.textContent='✦';
    document.body.append(fabric,star,shade);
    const width=size();
    const cloth=(x,y,w,h,angle,fold) => {
      fabric.style.cssText=`width:${w}px;height:${h}px;transform:translate3d(${x-w/2}px,${y-h/2}px,0) rotate(${angle}deg);--fold:${fold}%`;
    };
    // Hand into jacket, fabric up, fabric down. He remains in the same spot.
    await animate(620,p=>{
      cat.renderPose({nearShoulder:-43*p,nearElbow:-109*p,head:9*p,gazeY:p});
      cloth(x+15,floor-width*.46,9+36*p,6+22*p,-12,28);
    });
    await animate(1240,p=>{
      const flight=Math.sin(p*Math.PI);
      const cover=phase(p,0,.37);
      const w=mix(38,width*1.14,ease(cover));
      const h=mix(28,width*1.045,ease(cover));
      cat.renderPose({nearShoulder:-46*(1-p),nearElbow:-125*(1-p),head:-13*flight,gazeY:-flight});
      cloth(x+9*(1-p),floor-width*(.37+1.12*flight)+width*.62*phase(p,.72,1),w,h,22*flight,28+11*Math.sin(p*16));
    });
    say('…Ладно.');
    await animate(720,p=>{
      cat.renderPose({head:9*Math.sin(p*Math.PI),nearEar:-12,farEar:-8,blink:.8*Math.sin(p*6)**4,gazeY:.35});
    });
    await animate(920,p=>{
      const left=mix(x,-width*.04,p);
      move(left,floor-Math.abs(Math.sin(p*22))*7);
      cat.renderPose({spine:-12,head:-12,nearHip:23*Math.sin(p*22),farHip:-23*Math.sin(p*22),nearElbow:-60,tailBase:18});
      const w=mix(width*.52,width*.33,p);
      cloth(left+22,floor-width*.32,w,width*.63,-17,27+10*Math.sin(p*14));
    });
    fabric.remove();
    const geometry=IFMParticles.introGeometry(innerWidth,innerHeight);
    const startX=Math.max(16,position.x+30),startY=floor-width*.42;
    await animate(620,p=>{
      cat.renderPose({nearElbow:-124,nearShoulder:4,nearWrist:35*phase(p,0,.23),head:-11,gazeY:-.5});
      star.style.opacity=String(1-phase(p,.86,1));
      star.style.transform=`translate3d(${mix(startX,geometry.cx,ease(p))}px,${mix(startY,geometry.cy,p)-70*Math.sin(p*Math.PI)}px,0) scale(${1+.6*p})`;
    });
    star.remove();sprite.hidden=true;say('');
    await animate(1050,p=>{
      const portal=ease(phase(p,0,.72));
      const r=mix(6,Math.hypot(innerWidth,innerHeight)*.56,portal);
      const fade=1-phase(p,.76,1);
      const mask=`radial-gradient(circle at 50% 50%,transparent ${Math.max(0,r-12)}px,#000 ${r+5}px)`;
      shade.style.opacity=String(fade);
      shade.style.maskImage=mask;
      shade.style.webkitMaskImage=mask;
      IFMParticles.portal({...geometry,r,opacity:fade,progress:phase(p,0,.29),density:.72},performance.now());
    });
    IFMParticles.portal(null);
    shade.remove();
    sprite.remove();
  }
  sprite.hidden=true;
  return {launchFrame,point,pullNav,farewell};
}
