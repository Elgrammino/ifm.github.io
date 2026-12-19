// Final illusion. Seconds, not frame counts: the director can scrub every beat.
// Pose coordinates are in the same authored skeleton as mur-ataev.js.
const rad=Math.PI/180, mix=(a,b,t)=>a+(b-a)*t;
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const ramp=(t,a,b)=>clamp((t-a)/(b-a));
const smooth=t=>t*t*(3-2*t);
const beat=(t,a,b)=>smooth(ramp(t,a,b));
const delta=a=>((a+180)%360+360)%360-180;
const bones={near:[[150,141],[143,172],[155,205]],far:[[209,141],[218,172],[229,209]]};
const rotate=([x,y],[cx,cy],d)=>{
  const c=Math.cos(d*rad),s=Math.sin(d*rad);
  return [cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c];
};
function arm(side,[x,y,branch,hand]){
  const [[sx,sy],[ex,ey],[wx,wy]]=bones[side], dx=x-sx,dy=y-sy;
  const l=Math.hypot(ex-sx,ey-sy),m=Math.hypot(wx-ex,wy-ey);
  const d=clamp(Math.hypot(dx,dy),Math.abs(l-m)+.01,l+m-.1);
  const angle=Math.atan2(dy,dx);
  const a=angle+branch*Math.acos(clamp((l*l+d*d-m*m)/(2*l*d),-1,1));
  const b=Math.atan2(d*Math.sin(angle)-l*Math.sin(a),d*Math.cos(angle)-l*Math.cos(a));
  const s=delta((a-Math.atan2(ey-sy,ex-sx))/rad);
  const e=delta((b-Math.atan2(wy-ey,wx-ex))/rad-s);
  return {[side+'Shoulder']:s,[side+'Elbow']:e,[side+'Wrist']:delta(hand-s-e)};
}
const n=[155,205,1,0], f=[229,209,-1,0];
const poses=[
  // time, left-on-screen wrist, right wrist, head, gaze x/y, spine, open palm
  [0,n,f,0,.7,0,0,0],[1.55,n,f,-3,.5,0,0,0],
  [1.95,n,f,-9,-.85,0,-2,0],[2.12,n,f,-9,-.85,0,-2,0],
  [2.46,[106,133,-1,150],f,-8,-.85,0,-2,1],
  [2.67,[111,119,-1,-169],f,-8,-.85,0,-2,1],
  [2.85,[115,115,-1,154],f,-7,-.85,0,-2,1],
  [3.05,[111,118,-1,-168],f,-7,-.75,0,-2,1],
  [3.29,n,f,3,1,.7,3,0],
  [3.94,n,[271,157,-1,-62],13,1,1,9,0],
  [4.15,n,[271,157,-1,-62],13,1,1,9,0],
  [4.58,[202,159,1,-37],[232,136,-1,-27],11,.9,.9,5,0],
  [4.95,[174,179,1,-12],[222,132,-1,-17],10,.4,.7,4,0],
  [5.36,[127,127,1,-18],[198,165,-1,14],4,-.2,.7,1,0],
  [5.74,[104,111,1,-18],[187,184,-1,15],2,-.4,.65,-2,0],
  [6.16,[89,123,1,-26],[266,139,-1,19],-6,-.6,.1,0,0],
  [6.48,[88,125,1,-24],[272,127,-1,21],-7,-.7,0,0,0],
  [6.95,[101,183,1,0],[253,191,-1,0],-4,-.5,.4,-1,0],
  [7.28,[112,194,1,0],[244,199,-1,0],-5,-.4,.4,-1,0],
  [7.48,[101,142,1,-20],[261,140,-1,20],-8,-.5,-.1,-3,0],
  [7.65,[113,91,-1,-75],[249,91,1,72],-11,-.5,-.8,-3,0],
  [8.14,[123,87,-1,-60],[238,85,1,55],-8,-.6,-.8,0,0]
].map(([t,n,f,head,gazeX,gazeY,spine,openNear])=>[t,{...arm('near',n),...arm('far',f),head,gazeX,gazeY,spine,openNear}]);
// Two-dimensional walk: contact, recoil, passing, push, then shorter braking steps.
const WALK_END=1.66, DISTANCE=.77*192*2;
const legs={
  near:{joints:[[180,212],[160,255],[151,285]],plants:[[-48,8,-24,8],[48,103,71,13],[144,199,167,13],[236,275,257,12],[289,Infinity,DISTANCE,6]]},
  far:{joints:[[205,212],[201,255],[200,285]],plants:[[0,55,24,13],[96,151,119,13],[192,245,215,13],[270,Infinity,DISTANCE,9]]}
};
function footAt(plants,s){
  for(let i=0;i<plants.length;i++){
    const [land,lift,anchor]=plants[i];
    if(s<=lift)return {x:anchor,height:0,tilt:0,planted:s>=land};
    const next=plants[i+1];
    if(s<next[0]){
      const u=ramp(s,lift,next[0]);
      const arc=Math.sin(Math.PI*u);
      return {x:mix(anchor,next[2],smooth(u)),height:next[3]*arc**1.5,
        tilt:11*Math.sin(2*Math.PI*u)*arc,planted:false};
    }
  }
}
function legPose(side,foot,s,bodyDrop){
  const [[sx,sy],[ex,ey],[ax,ay]]=legs[side].joints;
  const dx=ax+foot.x-s-sx,dy=ay-foot.height-bodyDrop-sy;
  const l=Math.hypot(ex-sx,ey-sy),m=Math.hypot(ax-ex,ay-ey);
  const d=clamp(Math.hypot(dx,dy),Math.abs(l-m)+.01,l+m-1e-5);
  const heading=Math.atan2(dy,dx);
  const a=heading+Math.acos(clamp((l*l+d*d-m*m)/(2*l*d),-1,1));
  const b=Math.atan2(d*Math.sin(heading)-l*Math.sin(a),d*Math.cos(heading)-l*Math.cos(a));
  const h=delta((a-Math.atan2(ey-sy,ex-sx))/rad);
  const k=delta((b-Math.atan2(ay-ey,ax-ex))/rad-h);
  return {[side+'Hip']:h,[side+'Knee']:k,[side+'Ankle']:foot.tilt-h-k};
}
function reachDrop(side,foot,s){
  const [[sx,sy],[ex,ey],[ax,ay]]=legs[side].joints;
  const dx=ax+foot.x-s-sx;
  const length=Math.hypot(ex-sx,ey-sy)+Math.hypot(ax-ex,ay-ey)-1e-4;
  return ay-sy-foot.height-Math.sqrt(Math.max(0,length*length-dx*dx));
}
function course(side,extra,scale){
  const prefix=Array.from({length:extra},(_,i)=>{
    const x=i*96;
    return side==='near'?[x-48,x+8,x-24,13]:[x,x+55,x+24,13];
  });
  const shifted=legs[side].plants.map(([a,b,x,h])=>[a+extra*96,b+extra*96,x+extra*96,h]);
  return prefix.concat(shifted).map(([a,b,x,h])=>[a*scale,b*scale,x*scale,h]);
}
function walk(t,distanceInWidths){
  // Distance drives gait phase: display frame rate and late deceleration cannot
  // desync the moving root from the support foot. Wider stages add full gait
  // cycles instead of asking the same two legs to overreach.
  const elapsed=ramp(t,0,WALK_END), travel=1-(1-elapsed)**1.39;
  const distance=distanceInWidths*192*2, extra=Math.max(0,Math.round((distance-DISTANCE)/96));
  const scale=distance/(DISTANCE+extra*96),s=travel*distance;
  if(elapsed>=1)return {travel,rootY:0,arms:0,lean:0,pose:{}};
  const authored=s/scale,finish=authored-extra*96;
  const u=(authored%48)/48;
  const weight=1-beat(finish,240,DISTANCE);
  const recoil=Math.sin(Math.PI*ramp(u,0,.49))**2;
  const push=Math.sin(Math.PI*ramp(u,.49,1))**2;
  // Lower the hip at contacts, recover at passing. Always keep enough reach
  // for the original almost straight-legged rest pose at the support anchors.
  const near=footAt(course('near',extra,scale),s),far=footAt(course('far',extra,scale),s);
  const desiredDrop=(5.4+3.1*recoil-1.6*push)*weight+4.4*beat(finish,226,250)*(1-beat(finish,271,DISTANCE));
  const drop=Math.max(desiredDrop,reachDrop('near',near,s),reachDrop('far',far,s));
  const armLag=Math.sin((authored-8)*Math.PI/48)*weight;
  const lean=-3.5*weight+2.7*beat(finish,231,259)*(1-beat(finish,273,DISTANCE));
  return {travel,rootY:drop/2,arms:armLag,lean,
    pose:{...legPose('near',near,s,drop),...legPose('far',far,s,drop)}};
}

export const duration=9.04;
export function finale(t,distanceInWidths=.77){
  let i=1;while(i<poses.length-1 && t>poses[i][0])i++;
  const [a,A]=poses[i-1],[b,B]=poses[i],p=beat(t,a,b),v={};
  for(const name in A)v[name]=A[name]+(/Shoulder|Elbow|Wrist/.test(name)?delta(B[name]-A[name]):B[name]-A[name])*p;
  const gait=walk(t,distanceInWidths);
  Object.assign(v,gait.pose);
  v.spine+=gait.lean;
  v.head-=gait.lean*.46;
  v.nearShoulder+=gait.arms*12;v.farShoulder-=gait.arms*15;
  v.blink=Math.max(0,1-Math.abs(t-1.81)/.10,1-Math.abs(t-3.31)/.08);
  // Change depth at the off-body grasp, then keep the arm in front during
  // the pull and toss. The silk remains above both paws for the full cover.
  v.farArmFront=t>=4.15&&t<7.99?1:0;
  const damp=(1-beat(t,7.19,7.64));
  // Ears and tail finish their arc after the torso settles. Keep the final
  // covered pose deterministic and unaffected by breathing or follow-through.
  const settle=Math.sin((t-1.50)*13)*beat(t,1.48,1.61)*(1-beat(t,1.71,2.18));
  v.nearEar=settle*2+Math.sin(t*5)*.8*damp;
  v.farEar=-settle*1.1;
  v.tailBase=-gait.arms*3.1+Math.sin(t*2)*2;
  v.tailBend=5*Math.sin(t*3-.4)+settle*4.2;
  return {pose:v,travel:gait.travel,rootY:gait.rootY,bob:-gait.rootY/2.6,hidden:t>=7.99,
    stage:t<1.66?'entrance':t<3.29?'greeting':t<4.2?'reach':t<6.55?'unfold':t<7.29?'dip':t<8.23?'sweep':t<8.89?'drop':'empty'};
}
// Exact knuckle point on the rendered paw (wrist → elbow → shoulder → spine).
export function grip(p,side){
  const [s,e,w]=bones[side];
  let pt=[w[0],w[1]+(side==='near'?14:12)];
  for(const [joint,key] of [[w,side+'Wrist'],[e,side+'Elbow'],[s,side+'Shoulder'],[[190,207],'spine']])pt=rotate(pt,joint,p[key]||0);
  return {x:16+pt[0]/2-.56*192,y:8+pt[1]/2-161};
}
const lerp=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const catchPoint=grip(finale(4.15).pose,'far');
const released=finale(7.58).pose;
const releaseL=grip(released,'near'),releaseR=grip(released,'far');
// Silk geometry in logical sprite pixels relative to feet. Before release its
// two top corners are actual rig contacts; afterwards it has its own momentum.
export function silkState(t,p,stageRight,bottom){
  if(t>=8.89)return null;
  const far=grip(p,'far'),near=grip(p,'near');
  let l,r,height,sag,flare,drape;
  if(t<4.15){
    // Fold hangs over an offstage wing. Only its free tip is in reach.
    l=catchPoint;r={x:Math.max(catchPoint.x+8,stageRight+4),y:catchPoint.y-17};
    height=16;sag=-3;flare=0;drape=.18;
  }else if(t<4.62){
    const u=beat(t,4.15,4.62);
    l=lerp(far,near,u);r=lerp({x:Math.max(catchPoint.x+8,stageRight+4),y:catchPoint.y-17},far,u);
    height=mix(16,40,u);sag=mix(-3,5,u);flare=mix(0,7,u);drape=mix(.18,.72,u);
  }else if(t<7.58){
    l=near;r=far;
    height=mix(40,85,beat(t,4.62,6.12))+8*beat(t,7.2,7.52);
    sag=4+3*(1-beat(t,5.75,6.45))+11*beat(t,6.55,7.2)*(1-beat(t,7.28,7.55));
    flare=7+5*beat(t,5.3,6.2);drape=.72+.28*beat(t,5.2,6.1);
  }else{
    const fly=beat(t,7.58,7.99), settle=beat(t,7.99,8.20);
    const fall=ramp(t,8.20,8.89)**1.68;
    const dy=(bottom+195)*fall,dx=3*settle+8*fall;
    l=lerp(releaseL,{x:-73,y:-165},fly);r=lerp(releaseR,{x:61,y:-153},fly);
    l={x:l.x+dx+27*fall,y:l.y+dy};r={x:r.x+dx-18*fall,y:r.y+dy-5*settle+11*fall};
    height=mix(93,195,fly)*(1-.65*fall);sag=mix(4,-3,fly)+8*fall;flare=12-14*fly+13*fall;drape=1;
  }
  return {l,r,height,sag,flare,drape,time:t};
}
// Deliberately matte charcoal/plum silk. Shaded folds reveal the fabric
// against the dark IFM stage without adding stars, trim or a white flash.
export function makeFinalSilk(){
  const el=document.createElement('canvas');el.className='mur-fabric';
  el.setAttribute('aria-hidden','true');document.body.append(el);
  const ctx=el.getContext('2d'),colors=['#24212d','#302b3b','#393440','#433c4d','#504859','#5d5567','#6a6172'];
  function show(state,at){
    if(!state){el.hidden=true;return;}el.hidden=false;
    const {l,r,height:h,sag,flare,drape,time:t}=state,unit=at.w/192;
    const x0=Math.floor(Math.min(l.x,r.x)-Math.abs(flare)-24),y0=Math.floor(Math.min(l.y,r.y)-Math.abs(sag)-8);
    const width=Math.ceil(Math.max(l.x,r.x)+Math.abs(flare)+24-x0),height=Math.ceil(Math.max(l.y,r.y)+h+Math.abs(sag)+10-y0);
    if(el.width!==width)el.width=width;if(el.height!==height)el.height=height;
    el.style.width=width*unit+'px';el.style.height=height*unit+'px';
    el.style.transform='translate3d('+Math.round(at.x+x0*unit)+'px,'+Math.round(at.y+y0*unit)+'px,0)';
    ctx.setTransform(1,0,0,1,-x0,-y0);ctx.clearRect(x0,y0,width,height);
    const span=Math.max(1,r.x-l.x);
    // Momentum propagates through the silk: hands take up the slack first,
    // hem follows about two to four art frames later, then folds on the fall.
    const follow=20*(beat(t,7.54,7.86)-beat(t,7.68,8.05))
      -22*(beat(t,8.23,8.80)-beat(t,8.32,8.90));
    const bias=6*(beat(t,7.57,7.88)-beat(t,7.74,8.13));
    function edge(u,v){
      const arc=4*u*(1-u),fan=(2*u-1)*flare*v;
      const loose=beat(t,7.58,7.98);
      const sway=v*(1-v)*(4+loose*23)*Math.sin(t*4.7+u*3.7)
            +loose*5*Math.sin(Math.PI*v)*(2*u-1);
      const x=l.x+span*u+fan+sway+2.7*Math.sin(t*3.1+u*7)*arc*v;
      const y=mix(l.y,r.y,u)+sag*arc+h*v*(.965+.029*Math.cos(u*17-t*2)*drape)+3.5*arc*v*Math.sin(u*11+t)
        +(follow+(u-.5)*bias)*v*v;
      return [Math.round(x),Math.round(y)];
    }
    function strip(x1,x2,v1,v2,c){
      const pts=[edge(x1,v1),edge(x2,v1),edge(x2,v2),edge(x1,v2)];
      ctx.beginPath();ctx.moveTo(...pts[0]);for(let k=1;k<4;k++)ctx.lineTo(...pts[k]);ctx.closePath();
      ctx.fillStyle=c;ctx.fill();
    }
    // Continuous opaque underlay: adjacent fold boundaries must never make
    // pinholes in the moment of disappearance.
    ctx.beginPath();ctx.moveTo(...edge(0,0));
    for(let i=1;i<=32;i++)ctx.lineTo(...edge(i/32,0));
    for(let j=1;j<=6;j++)ctx.lineTo(...edge(1,j/6));
    for(let i=32;i>=0;i--)ctx.lineTo(...edge(i/32,1));
    for(let j=5;j>=1;j--)ctx.lineTo(...edge(0,j/6));
    ctx.closePath();ctx.fillStyle=colors[0];ctx.fill();
    for(let j=0;j<8;j++)for(let i=0;i<48;i++){
      const u=(i+.5)/48,v=(j+.5)/8;
      const sweep=beat(t,7.20,7.99);
      const skew=.17*(1-v)*(2*u-1)+.09*v+.06*Math.sin((u+v)*5+t*2)*sweep;
      const fold=.43*Math.cos((u+skew)*26+.80*Math.sin(v*2+t*2))
        +.24*Math.cos((u-skew)*13-v*2)+.18*Math.cos((u+v)*6+t)-.12*v;
      strip(i/48,(i+1)/48,j/8,(j+1)/8,colors[clamp(Math.round(2.6+3.5*fold),0,6)]);
    }
  }
  return {show,remove:()=>el.remove()};
}
