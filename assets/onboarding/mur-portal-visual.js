/* IFM 2027 · «Неожиданный гость» · Single scene, offline. */
(() => {
  'use strict';
  const stage=document.querySelector('.stage'), canvas=stage.querySelector('canvas'), ctx=canvas.getContext('2d');
  const speech=document.getElementById('line'), next=document.getElementById('advance'), reset=document.getElementById('reset');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), catCanvas=document.createElement('canvas'), M=window.MurAtaev;
  const cat=M.create(catCanvas,{scale:3});
  const rim=new Image();
  rim.src='data:image/svg+xml,'+encodeURIComponent(document.getElementById('ifm-rim').content.firstElementChild.outerHTML);
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
  const gate=(p,a,b)=>clamp((p-a)/(b-a));
  let w=0,h=0,device=1,raf=0,readyTime=0,priorPhase='', time=0;
  let state={progress:0,phase:'idle'}, cache={};

  // All poses and every visual cue are evaluations of the same playhead.
  // Curve through the art beats; tangent choice avoids stops between samples.
  function curve(t,keys){
    if(t<=keys[0][0])return keys[0][1];
    let i=1;
    while(i<keys.length&&keys[i][0]<t)i++;
    if(i===keys.length)return keys[i-1][1];
    const a=keys[i-1],b=keys[i],len=b[0]-a[0],x=(t-a[0])/len,s=x*x,c=s*x;
    return (2*c-3*s+1)*a[1]+(c-2*s+x)*a[2]*len+(-2*c+3*s)*b[1]+(c-s)*b[2]*len;
  }
  function geometry(p) {
    const cx=w*.50, cy=h*.465, radius=Math.min(w*.31,h*.281), rx=radius, ry=radius*.963;
    const floor=Math.min(h*.913,h-20), mass=Math.min(w*.62,h*.55);
    const shrink=1+.025*smooth(gate(p,0,.51))-.355*smooth(gate(p,.77,.95)), rimOpacity=1-smooth(gate(p,.79,.976));
    return {cx,cy,rx,ry,floor,mass,shrink,rimOpacity};
  }
  function resize(){
    device=Math.min(3,window.devicePixelRatio||1);
    const rect=stage.getBoundingClientRect();
    w=rect.width;h=rect.height;
    if(w<1||h<1)return;
    canvas.width=Math.round(w*device);canvas.height=Math.round(h*device);
    ctx.setTransform(device,0,0,device,0,0);
    cache={};
    render();
  }
  function lamp(cx,cy,rad,stops){
    const g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
    for(const [x,c] of stops)g.addColorStop(x,c);
    return g;
  }
  function atmosphere(g,p) {
    const {cx,cy,floor,rx,ry,rimOpacity}=g;
    // Unlit room and the halo reflected on the floor.
    if(!cache.ambient)cache.ambient=lamp(cx,cy*.93,rx*2.15,[[0,'#2a193e'],[.48,'#181125'],[1,'rgba(19,12,30,0)']]);
    ctx.fillStyle=cache.ambient;ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(cx+rx*.1,floor);ctx.scale(1,.17);
    ctx.fillStyle=lamp(0,0,rx*1.35,[[0,'rgba(126,91,178,.32)'],[.55,'rgba(62,41,97,.26)'],[1,'rgba(45,28,69,0)']]);
    ctx.fillRect(-rx*1.5,-rx*1.6,rx*3,rx*3.2);
    ctx.restore();
    // Two faint, broad patches behind the mouth of the portal, not comic smoke blobs.
    for(const [x,y,t,colour] of [[-.62,.18,1,'180,231,96'],[.65,-.04,.92,'167,91,255']]){
      ctx.globalAlpha=rimOpacity*.76;
      ctx.fillStyle=lamp(cx+rx*x,cy+ry*y,rx*t,[[0,'rgba('+colour+',.23)'],[.45,'rgba('+colour+',.10)'],[1,'rgba('+colour+',0)']]);
      ctx.fillRect(0,0,w,h);
    }
    ctx.globalAlpha=1;
    const strength=smooth(gate(p,.71,.9));
    if(strength>0){
      const x=cx+rx*.10;
      ctx.save();ctx.translate(x,floor+1);ctx.scale(1,.21);ctx.globalAlpha=strength*.82;
      ctx.fillStyle=lamp(0,0,rx*.73,[[0,'rgba(6,4,11,.91)'],[.38,'rgba(9,6,16,.62)'],[1,'rgba(8,6,12,0)']]);
      ctx.fillRect(-rx,-rx,2*rx,2*rx);ctx.restore();
    }
  }
  function gradient(cx,rx,a=1){
    const s=ctx.createLinearGradient(cx-rx,0,cx+rx,0);
    for(const [x,c] of [[0,'166,250,73'],[.28,'225,252,159'],[.48,'255,244,198'],[.61,'255,232,224'],[.83,'224,173,255'],[1,'182,112,255']])
      s.addColorStop(x,'rgba('+c+','+a+')');
    return s;
  }
  function portal(g,p) {
    const {cx,cy,rx,ry,shrink,rimOpacity} = g, a=rx*shrink,b=ry*shrink;
    if(rimOpacity<=0)return;
    ctx.save();
    ctx.globalAlpha=rimOpacity;
    let r=ctx.createRadialGradient(cx,cy,2,cx,cy,Math.max(a,b));
    r.addColorStop(0,'#100d1c');r.addColorStop(.71,'#160d23');r.addColorStop(.94,'#281642');r.addColorStop(1,'#291939');
    ctx.fillStyle=r;
    ctx.beginPath();ctx.ellipse(cx,cy,a,b,0,0,Math.PI*2);ctx.fill();
    // Reuse the IFM vector ring, including its fine original etching.
    if(rim.complete&&rim.naturalWidth>0)
      ctx.drawImage(rim,cx-a*64/52,cy-b*64/52,a*128/52,b*128/52);
    else {
      ctx.strokeStyle=gradient(cx,a);ctx.lineWidth=2;ctx.stroke();
    }
    // Colour underlighting stays anchored to the lip of the portal.
    for(let i=0;i<2;i++){
      const x=cx+(i===0?-.44:.48)*a,y=cy+b*.86;
      ctx.fillStyle=lamp(x,y,a*.35,[[0,i===0?'#d7f75828':'#c27cff29'],[1,'#170e2600']]);
      ctx.fillRect(x-a*.35,y-a*.35,a*.7,a*.7);
    }
    ctx.restore();
  }

  const sparks=Array.from({length:35},(_,i)=>({
    angle:((i*97.15)%360)/180*Math.PI, radius:1.04+((i*43)%31)/90, size:((i*13)%7+2)/8,
    alpha:.3+((i*31)%9)*.055, drift:((i*17)%19-9)*.002
  }));
  function particles(g,p,fore){
    const {cx,cy,rx,ry,shrink,rimOpacity}=g;
    const burst=smooth(gate(p,.67,.91));
    const a=(1-smooth(gate(p,.87,.99)))*rimOpacity;
    if(a<=0)return;
    for(let i=0;i<sparks.length;i++){
      const s=sparks[i];
      if((i%3===0)!==fore)continue;
      const t=s.angle+p*.36+s.drift*p*8,rad=s.radius+burst*.65,
        x=cx+rx*Math.cos(t)*rad*shrink,y=cy+ry*Math.sin(t)*rad*shrink;
      const tw=.73+.27*Math.cos(i+p*14);
      ctx.globalAlpha=s.alpha*a*tw;
      ctx.fillStyle=x<cx?'#d1fa87':'#d7adff';
      ctx.fillRect(Math.floor(x),Math.floor(y),s.size,s.size);
      if(i%11===1){
        ctx.globalAlpha*=.39;
        ctx.fillRect(x-.1,y-2.2,.7,4.6);ctx.fillRect(x-2.2,y-.1,4.6,.7);
      }
    }
    ctx.globalAlpha=1;
  }
  function actor(g,p) {
    if(p<=.056)return;
    const {cx,cy,rx,ry,mass,floor,shrink}=g;
    const lip=cy+ry, active=p>=1, rest=active&&!reduce.matches?M.idle(Math.max(0,(time-readyTime)/1000)+.5):M.neutral;
    // Nominal foot position while the upright cat rises through the curved lower lip.
    const reveal=curve(p,[[0,-.093,0],[.085,-.008,.72],[.21,.109,.89],[.37,.205,.68],[.55,.37,1],
      [.62,.51,3.8],[.72,1.07,5.25],[.781,1.218,0]]);
    const zoomKeys=[[0,.756,0],[.4,.777,.11],[.65,.85,.66],[.82,.973,.35],[.945,1,0]], z=curve(p,zoomKeys);
    const ratio=mass*z/142, endY=lip+(1-1.218)*mass*curve(.781,zoomKeys);
    const dropStart=.781, impact=.933;
    let foot=p<dropStart?lip+(1-reveal)*mass*z:mix(endY,floor,gate(p,dropStart,impact)**2);
    if(p>=impact)foot=floor;
    const cameraX=cx + rx*curve(p,[[0,-.045,0],[.38,-.045,0],[.61,-.094,0],[.75,.008,1.3],[.915,.11,.08],[1,.11,0]]);
    const f=smooth(gate(p,.635,.774)),d=smooth(gate(p,.79,.933)), recoil=Math.sin(Math.PI*gate(p,.911,.994));
    const gLive=smooth(gate(p,.945,.998)), look=curve(p,[[0,0,0],[.26,-.97,0],[.43,.68,0],[.54,.34,-1],[.68,0,0]]);
    // Angles relative to their parent joints. Near hand taps the lip as the shoulders rise.
    const pose=M.mix({
      spine:3.8*f-3.8*d-2.2*recoil,
      head:-5*look-4*f+3*d-4*recoil, neck:recoil*1.1,
      gazeX:look*.69,gazeY:.61*(1-gate(p,.35,.55)),
      nearEar:curve(p,[[0,-9,0],[.19,-9,0],[.275,3,0],[.49,0,0]]), farEar:4*(1-gate(p,.13,.25)),
      nearShoulder:-25*f+23*d,nearElbow:-52*f+32*d,nearWrist:11*f-9*d,
      farShoulder:-11*f+14*d,farElbow:-41*f+31*d,farWrist:13*(f-d),
      nearHip:13*f-10*d,nearKnee:-22*f+18*d,nearAnkle:10*f-8*d,
      farHip:-15*f+13*d,farKnee:26*f-22*d,farAnkle:-5*f+6*d,
      tailBase:-7-16*f+22*d,tailBend:19*f-22*d,tailTip:7*(d-f)
    },rest,gLive);
    cat.renderPose(pose);
    // The mask is the visible LOWER arc, not a rectangular wall. Top sides stay
    // open for the jump. As the portal collapses the lip no longer contacts him.
    ctx.save();
    if(p<.779){
      const a=rx*shrink,b=ry*shrink;
      ctx.beginPath();ctx.moveTo(-2,-2);ctx.lineTo(w+2,-2);ctx.lineTo(w+2,cy);
      ctx.lineTo(cx+a,cy);ctx.ellipse(cx,cy,a,b,0,0,Math.PI);
      ctx.lineTo(-2,cy);ctx.closePath();ctx.clip();
    }
    ctx.imageSmoothingEnabled=false;
    // -bodyAnchor keeps the head correctly centered; original neutral foot y=161.
    // Sculpt the landing without lowering the sole into the floor.
    const squash=1-.041*recoil, drawW=192*ratio*(1+.022*recoil), drawH=176*ratio*squash;
    ctx.drawImage(catCanvas,cameraX-112*ratio*(1+.022*recoil),foot-161*ratio*squash,drawW,drawH);
    ctx.restore();
  }
  function frontLip(g,p){
    if(p>=.81)return;
    const {cx,cy,rx,ry,shrink,rimOpacity}=g, a=rx*shrink,b=ry*shrink;
    ctx.save();ctx.globalAlpha=rimOpacity*(.6+.34*smooth(gate(p,0,.51)));
    ctx.strokeStyle=gradient(cx,a,.95);ctx.lineWidth=1.15;
    ctx.beginPath();ctx.ellipse(cx,cy,a,b,0,.12,Math.PI-.12);ctx.stroke();ctx.restore();
  }
  function dust(g,p){
    const t=gate(p,.9,.99);
    if(t<=0||t>=1||reduce.matches)return;
    ctx.globalAlpha=(1-t)*.55;
    ctx.fillStyle='#be9ce0';
    for(let i=0;i<12;i++){
      const k=(i-5.5)/5.5,x=g.cx+g.rx*.1+(k*g.mass*.1)*(1+2*t),y=g.floor-3-Math.sin(Math.PI*t)*((i*17)%9+2);
      ctx.fillRect(x,y,1+(i%3)*.65,.8+(i%2));
    }
    ctx.globalAlpha=1;
  }
  function render(now=performance.now()){
    if(!w||!h)return;
    time=now;
    const p=clamp(state.progress),g=geometry(p);
    ctx.clearRect(0,0,w,h);
    atmosphere(g,p);particles(g,p,false);portal(g,p);actor(g,p);frontLip(g,p);particles(g,p,true);dust(g,p);
  }
  function handle(nextState){
    const was=priorPhase;
    priorPhase=nextState.phase;state=nextState;
    if(was!==state.phase){
      stage.dataset.phase=state.phase;
      if(state.phase==='ready'){
        readyTime=performance.now();
        speech.hidden=false;
        speech.innerHTML='<span class="dialog"><strong>Мур Атаев</strong>Я Мур Атаев. Пойдём найдём тебе лекцию?</span>';
      } else if(state.phase==='acknowledged'||state.phase==='idle'){
        speech.hidden=true;
        speech.textContent='';
      }
      reset.disabled=state.phase==='idle';
      next.disabled=state.phase==='dragging'||state.phase==='finishing'||state.phase==='returning';
      next.querySelector('span').textContent=state.phase==='ready'?'К расписанию':'Свайпни вниз';
      if(state.phase==='acknowledged' && parent!==window) parent.IFMGuide?.advance(window);
      next.toggleAttribute('data-end',state.phase==='acknowledged');
      if(state.phase==='acknowledged'&&document.activeElement===next)reset.focus();
      cancelAnimationFrame(raf);
      if(state.phase==='ready'||state.phase==='acknowledged')waitLoop();
    }
    stage.dataset.progress=state.progress.toFixed(5);
    render();
  }
  function waitLoop(){
    if(reduce.matches||document.hidden||!(state.phase==='ready'||state.phase==='acknowledged')) return;
    raf=requestAnimationFrame(t=>{render(t);waitLoop();});
  }

  const controller=window.MurPortalGesture.create(stage,{onFrame:handle,threshold:.55,dragDistance:220,reduceMotion:()=>reduce.matches});
  next.addEventListener('click',()=>controller.advance());
  reset.addEventListener('click',()=>controller.reset());
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    if(e.key==='ArrowDown'&&(!e.target.matches?.('input,textarea,select'))){e.preventDefault();controller.advance();}
    if(e.key==='Escape')controller.reset();
  });
  document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(raf);waitLoop()});
  const onMotion=()=>{cancelAnimationFrame(raf);render();waitLoop()};
  if(reduce.addEventListener)reduce.addEventListener('change',onMotion);else reduce.addListener(onMotion);
  rim.onload=()=>render();
  window.addEventListener('resize',resize);
  if('ResizeObserver'in window)new ResizeObserver(resize).observe(stage);
  resize();
})();
