/* The QR installation guide shares the original code-drawn tutorial actor,
 * wave keyframes and pointing IK. No new sprites, no dependencies. */
import './mur-ataev.js';
import { aimPoint } from './mur-stage.mjs';
import { finale } from './mur-finale.mjs';

const W=192,H=176,AX=.56,SOLE=161;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const phase=(t,a,b)=>clamp((t-a)/(b-a));
const ease=p=>p*p*(3-2*p);
const mix=(a,b,p)=>a+(b-a)*p;
const blend=(a,b,p)=>({x:mix(a.x,b.x,p),y:mix(a.y,b.y,p),w:mix(a.w,b.w,p)});

// Use the greeting from the final tutorial sequence, then smoothly release
// the open paw into the original two-bone pointing gesture.
export function installPose(seconds,at,goal,face=1,reduced=false){
  const idle=globalThis.MurAtaev.idle(reduced?0:seconds);
  const reach=aimPoint(at,face,goal);
  const point={...idle,head:clamp((goal.y-(at.y-at.w*.43))/15,-11,11),
    gazeX:clamp((goal.x-at.x)*face/75,-1,1),
    gazeY:clamp((goal.y-(at.y-at.w*.43))/60,-1,1),
    farShoulder:reach.farShoulder,farElbow:reach.farElbow,farWrist:reach.farWrist,pointFar:1,
    nearElbow:-20, mouth:0};
  if(reduced||seconds>=1.8)return point;
  const greet=finale(2.12+phase(seconds,0,1.30)*1.17).pose;
  const waving={...idle,...greet,finalLook:0,friendly:.65};
  return globalThis.MurAtaev.mix(waving,point,ease(phase(seconds,1.25,1.8)));
}

export function portalActor(t,geometry,dock){
  const {cx,cy,r}=geometry;
  const start={x:cx+r*.16,y:cy+r*.59,w:Math.min(r*1.83,dock.w*1.45)};
  const at=blend(start,dock,ease(phase(t,1690,2340)));
  const reveal=ease(phase(t,1260,1850));
  return {at,cut:(1-reveal)*at.w*H/W,visible:t>=1260};
}

export function createInstallMur(screen){
  const stage=screen.querySelector('#install-mur-stage');
  const canvas=document.createElement('canvas');
  canvas.className='install-mur-actor';
  canvas.setAttribute('aria-hidden','true');
  canvas.hidden=true;
  screen.append(canvas);
  let cat;
  try{cat=globalThis.MurAtaev.create(canvas,{scale:2});}
  catch(error){canvas.remove();throw error;}
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,settled=false,started=0,still=false,dead=false,lastPaint=-Infinity;
  let dock,goal,observer;
  function geometry(){
    const rect=stage.getBoundingClientRect();
    const bubble=screen.querySelector('.install-mur-speech').getBoundingClientRect();
    const viewport=window.visualViewport;
    const native=screen.classList.contains('install-iphone');
    const w=Math.min(rect.width*.60,rect.height*W/H,236);
    // Always stand in the reserved slot, leaving the full instructions visible.
    dock={x:rect.left+rect.width*.49,y:rect.bottom-6,w};
    // The existing portal arrow guides Safari's native menu. Other browsers
    // use the actual top-right menu; point at its direction, not a fake button.
    const bottom=(viewport?.offsetTop||0)+(viewport?.height||innerHeight);
    const right=(viewport?.offsetLeft||0)+(viewport?.width||innerWidth);
    goal=native?{x:right-Math.min(64,Math.max(43,(viewport?.width||innerWidth)*.135)),y:bottom-10}:{x:Math.min(right-8,bubble.right),y:bubble.top+14};
  }
  function draw(at,pose,cut=0){
    canvas.hidden=false;
    canvas.style.width=at.w+'px';
    canvas.style.transform=`translate3d(${at.x-at.w*AX}px,${at.y-at.w*SOLE/W}px,0)`;
    canvas.style.clipPath=cut>0?`inset(${cut}px 0 0)`:'none';
    cat.renderPose(pose);
  }
  function play(t,g){
    if(settled||dead)return;
    geometry();
    const q=portalActor(t,g,dock);
    if(!q.visible)return;
    const p=ease(phase(t,1690,2340));
    // Same neutral/head pose as the tutorial portal. Follow the portal motion
    // into the stable dock, and let the existing wave begin when he lands.
    const greet=installPose(Math.max(0,(t-2340)/1000),dock,goal);
    draw(q.at,globalThis.MurAtaev.mix({head:-4,nearElbow:14},greet,p),q.cut);
  }
  function paint(now){
    if(dead||!settled||document.hidden)return;
    geometry();
    const seconds=still||media.matches?2:Math.max(0,(now-started)/1000);
    // The hair/coat/paw never leave their original pixel rig.
    draw(dock,installPose(seconds,dock,goal,1,still||media.matches));
  }
  function tick(now){
    frame=0;
    if(dead||document.hidden||media.matches||still)return;
    // The original guide is keyed to time; 30 fps is plenty for its idle.
    if(now-lastPaint>=30){lastPaint=now;paint(now);}
    frame=requestAnimationFrame(tick);
  }
  function restart(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(!settled||dead||document.hidden)return;
    paint(performance.now());
    if(!media.matches&&!still)frame=requestAnimationFrame(tick);
  }
  function finish(animated){
    if(dead)return;
    if(!settled){settled=true;started=performance.now()-(animated?860:1800);}
    still=!animated;
    restart();
  }
  function reflow(){if(settled)paint(performance.now());}
  function visibility(){if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}else restart();}
  function motion(){restart();}
  function destroy(){
    dead=true;
    if(frame)cancelAnimationFrame(frame);
    removeEventListener('resize',reflow);
    removeEventListener('scroll',reflow,true);
    screen.removeEventListener('scroll',reflow);
    window.visualViewport?.removeEventListener('resize',reflow);
    window.visualViewport?.removeEventListener('scroll',reflow);
    document.removeEventListener('visibilitychange',visibility);
    observer?.disconnect();
    media.removeEventListener?.('change',motion);
    canvas.remove();
  }
  addEventListener('resize',reflow,{passive:true});
  addEventListener('scroll',reflow,{passive:true,capture:true});
  screen.addEventListener('scroll',reflow,{passive:true});
  window.visualViewport?.addEventListener('resize',reflow,{passive:true});
  window.visualViewport?.addEventListener('scroll',reflow,{passive:true});
  media.addEventListener?.('change',motion);
  document.addEventListener('visibilitychange',visibility);
  if(typeof ResizeObserver==='function'){
    observer=new ResizeObserver(reflow);
    observer.observe(stage);
    observer.observe(screen.querySelector('.install-mur-speech'));
  }
  // Preserve bfcache: hide animation when leaving, resume on restored page.
  addEventListener('pagehide',e=>{if(e.persisted){if(frame)cancelAnimationFrame(frame);frame=0;}else destroy();});
  addEventListener('pageshow',e=>{if(e.persisted)restart();});
  return {play,finish};
}
