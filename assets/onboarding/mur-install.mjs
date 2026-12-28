/* The QR installation guide shares the original code-drawn tutorial actor,
 * wave keyframes and pointing IK. No new sprites, no dependencies. */
import './mur-ataev.js';
import { aimPoint } from './mur-stage.mjs';
import { finale, hopPose, restLegPose } from './mur-finale.mjs';

const W=192,H=176,AX=.56,SOLE=161;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const phase=(t,a,b)=>clamp((t-a)/(b-a));
const ease=p=>p*p*(3-2*p);
const mix=(a,b,p)=>a+(b-a)*p;
const blend=(a,b,p)=>({x:mix(a.x,b.x,p),y:mix(a.y,b.y,p),w:mix(a.w,b.w,p)});

// The recurring encouragement is deliberately not a continuous wave. The
// important pose is the readable point; anticipation and a short two-beat
// open-paw beckon on the opposite side give it character without stealing
// attention from the installation instructions.
export const INSTALL_REMINDER={first:3.85,period:7.2,duration:1.75};
const armAngles=['nearShoulder','nearElbow','nearWrist','farShoulder','farElbow','farWrist'];
const shortest=d=>((d+180)%360+360)%360-180;
function mixPose(a,b,f){
  if(f<=0)return globalThis.MurAtaev.pose(a);
  if(f>=1)return globalThis.MurAtaev.pose(b);
  const p=globalThis.MurAtaev.mix(a,b,f);
  for(const key of armAngles)p[key]=(a[key]||0)+shortest((b[key]||0)-(a[key]||0))*f;
  return p;
}
function nearGreeting(t){
  const p=finale(t).pose;
  return {nearShoulder:p.nearShoulder,nearElbow:p.nearElbow,nearWrist:p.nearWrist,openNear:p.openNear};
}
const lift=nearGreeting(2.46),curl=nearGreeting(2.67),open=nearGreeting(2.85),curl2=nearGreeting(3.05);
const nearKeys=(from,to,p)=>Object.fromEntries(['nearShoulder','nearElbow','nearWrist','openNear']
  .map(k=>[k,mix(from[k]||0,(from[k]||0)+(k==='openNear'?(to[k]||0)-(from[k]||0):shortest((to[k]||0)-(from[k]||0))),p)]));
function encouragement(seconds,point){
  if(seconds<INSTALL_REMINDER.first)return point;
  const t=(seconds-INSTALL_REMINDER.first)%INSTALL_REMINDER.period;
  if(t>=INSTALL_REMINDER.duration)return point;
  const anticipate={nearShoulder:-5,nearElbow:-30,nearWrist:8,openNear:0};
  const keyframes=[[0,point],[.22,anticipate],[.56,lift],[.74,curl],
    [.91,open],[1.10,curl2],[1.25,open],[1.47,lift],[INSTALL_REMINDER.duration,point]];
  let i=1;
  while(i<keyframes.length-1&&t>keyframes[i][0])i++;
  const [a,A]=keyframes[i-1],[b,B]=keyframes[i];
  const glance=ease(phase(t,0,.45))*(1-ease(phase(t,1.05,1.68)));
  const nod=Math.sin(Math.PI*phase(t,.68,1.22))*glance;
  // Retain the far-hand IK while the near hand moves. The coat is not mirrored
  // or redrawn and the exact pointing line never disappears in the reminder.
  return {...point,...nearKeys(A,B,ease(phase(t,a,b))),
    head:mix(point.head,-7,glance)+5*nod,
    gazeX:mix(point.gazeX,0,glance),gazeY:mix(point.gazeY,0,glance),
    friendly:.72*glance,mouth:.22*nod,nearEar:point.nearEar+2*nod};
}

// Use the original greeting, then the original two-bone pointing gesture.
// A browser-relative target is supplied by the guide, not by a fake Safari UI.
export function installPose(seconds,at,goal,face=1,reduced=false){
  const idle={...globalThis.MurAtaev.idle(reduced?0:seconds),...restLegPose};
  const reach=aimPoint(at,face,goal);
  const point={...idle,head:clamp((goal.y-(at.y-at.w*.43))/15,-11,11),
    gazeX:clamp((goal.x-at.x)*face/75,-1,1),
    gazeY:clamp((goal.y-(at.y-at.w*.43))/60,-1,1),
    farShoulder:reach.farShoulder,farElbow:reach.farElbow,farWrist:reach.farWrist,pointFar:1,
    nearElbow:-20, mouth:0};
  if(reduced)return point;
  if(seconds>=1.8)return encouragement(seconds,point);
  const greet=finale(2.12+phase(seconds,0,1.30)*1.17).pose;
  const waving={...idle,...greet,finalLook:0,friendly:.65};
  return mixPose(waving,point,ease(phase(seconds,1.25,1.8)));
}

// #install-mur-stage is a reserved lane (normally the right column beside
// the browser link). Its bottom defines the planted feet so reflow and
// scrolling keep the mascot aligned with the actual layout.
export function installGeometry(rect,bubble,viewport,native){
  const {left=0,top=0,width,height}=viewport;
  const right=left+width,bottom=top+height;
  // Safari's compact toolbar sits outside the DOM. Approximate its bottom-
  // right ellipsis direction from the visible viewport; older Safari layouts
  // can differ, so the real instructions still name the Share control.
  const goal=native?{x:right-Math.min(64,Math.max(43,width*.135)),y:bottom+clamp(width*.10,28,44)}
    :{x:Math.min(right-8,bubble.right),y:bubble.top+14};
  const lane=rect.width<240;
  const w=Math.min(rect.width*(lane?1:.6),rect.height*W/H,236);
  const preferred=rect.left+rect.width*(lane?.48:.68);
  const x=clamp(Math.min(preferred,goal.x-w*.37),rect.left+w*.32,rect.right-w*.25);
  return {dock:{x,y:rect.bottom-6,w},goal};
}

// Same motion vocabulary as assets/js/launch.js: the circular portal
// tilts toward the floor, then the horizontal rim scans the guest from shoes
// to head. The image is clipped by that very rim, not by an unrelated timer.
export const INSTALL_PORTAL={floor:1920,scanEnd:2660,gone:2860,move:2680,land:3440,end:3800};
const glide=p=>(1-Math.cos(Math.PI*p))/2;
export function portalActor(t,geometry,dock){
  const {cx,cy,r}=geometry,T=INSTALL_PORTAL;
  const start={x:cx+r*.10,y:cy+r*.63,w:Math.min(r*1.83,dock.w*1.65)};
  const tilt=glide(phase(t,1400,T.floor));
  const scan=glide(phase(t,T.floor,T.scanEnd));
  const travel=glide(phase(t,T.move,T.land));
  const close=glide(phase(t,T.scanEnd,T.gone));
  const rx=Math.min(r,start.w*.50),ry=rx*.22,edge=ry*.56;
  const top=start.y-start.w*SOLE/W;
  const ringY=mix(mix(cy,start.y+8,tilt),top-edge-4,scan);
  const at=blend(start,dock,travel);
  // A small vertical arc as in the tutorial's pullNav landing, with no
  // separate character scaling or frame-rate-dependent jump.
  at.y-=Math.sin(Math.PI*travel)*Math.min(15,start.w*.065);
  const cut=t>=T.scanEnd?0:clamp(ringY+edge-top,0,start.w*H/W);
  const opening=1-(1-phase(t,0,900))**3;
  const portal={...geometry,cx:mix(cx,start.x,tilt),cy:ringY,
    r:mix(r,rx,tilt),aspect:mix(1,ry/rx,tilt),
    progress:opening*(1-close),opacity:Math.min(1,opening*5)*(1-close)};
  return {at,cut,visible:t>=T.floor,travel,portal};
}

// Advance only painted time. A slow module/first cold load can leave the
// ring open, but cannot consume the guest's entrance before the rig exists.
export function advanceInstallTime(t,delta,ready){
  const next=t+clamp(delta,0,64);
  return ready?next:Math.min(900,next);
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
  let dock,goal,observer,pausedAt=null;
  function geometry(){
    const rect=stage.getBoundingClientRect();
    const bubble=screen.querySelector('.install-mur-speech').getBoundingClientRect();
    const viewport=window.visualViewport;
    const native=screen.classList.contains('install-iphone');
    ({dock,goal}=installGeometry(rect,bubble,{
      left:viewport?.offsetLeft||0,top:viewport?.offsetTop||0,
      width:viewport?.width||innerWidth,height:viewport?.height||innerHeight
    },native));
  }
  function draw(at,pose,cut=0){
    canvas.hidden=false;
    canvas.style.width=at.w+'px';
    canvas.style.transform=`translate3d(${at.x-at.w*AX}px,${at.y-at.w*SOLE/W}px,0)`;
    canvas.style.clipPath=cut>0?`inset(${cut}px 0 0)`:'none';
    cat.renderPose(pose);
  }
  function play(t,g){
    if(settled||dead)return null;
    geometry();
    const q=portalActor(t,g,dock);
    if(q.visible){
      const seconds=Math.max(0,(t-INSTALL_PORTAL.land)/1000);
      const greet=installPose(seconds,dock,goal);
      const values=mixPose({...restLegPose,head:-4,nearElbow:14},greet,q.travel);
      const landing=hopPose(q.travel);
      Object.assign(values,landing.pose);
      draw({...q.at,y:q.at.y+landing.rootY*q.at.w/W},values,q.cut);
    }
    return q.portal;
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
    if(!settled){settled=true;started=performance.now()-(animated?INSTALL_PORTAL.end-INSTALL_PORTAL.land:1800);}
    still=!animated;
    restart();
  }
  function reflow(){if(settled)paint(performance.now());}
  function pause(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(settled&&pausedAt===null)pausedAt=performance.now();
  }
  function resume(){
    if(pausedAt!==null){started+=performance.now()-pausedAt;pausedAt=null;}
    restart();
  }
  function visibility(){if(document.hidden)pause();else resume();}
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
  addEventListener('pagehide',e=>{if(e.persisted)pause();else destroy();});
  addEventListener('pageshow',e=>{if(e.persisted)resume();});
  return {play,finish,timeline:INSTALL_PORTAL,advanceInstallTime};
}
