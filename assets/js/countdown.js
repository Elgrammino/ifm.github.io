/*
 * IFM adaptation of Countdown Vapor Digits, Nikolas Sapalidis (nikolas-sapa).
 * https://21st.dev/@nikolas-sapa/components/countdown-vapor-digits
 * MIT License
 * Copyright (c) 2026 Nikolas Sapalidis
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const raster = document.createElement('canvas');
  const ink = raster.getContext('2d',{willReadFrequently:true});
  const glyphs = new Map();
  let currentFont, frame, surface, fades = [];

  // Same two-octave value noise as the supplied component. Sample a shared
  // flow grid instead of recomputing four derivatives per grain every frame.
  function hash2(x,y) {
    const n = Math.sin(x*127.1+y*311.7)*43758.5453123;
    return n-Math.floor(n);
  }
  function noise(x,y) {
    const i=Math.floor(x), j=Math.floor(y), dx=x-i, dy=y-j;
    const u=dx*dx*(3-2*dx), v=dy*dy*(3-2*dy);
    const a=hash2(i,j), b=hash2(i+1,j), c=hash2(i,j+1), d=hash2(i+1,j+1);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
  }
  const field=(x,y)=>.65*noise(x,y)+.35*noise(x*2.1+19.7,y*2.1+7.3);
  const wind = new Float32Array(64*32*2);
  let fieldReady=false;
  function prepareWind() {
    for(let i=0;i<wind.length;i+=2){
      const x=(i/2%64)*.08, y=Math.floor(i/128)*.08;
      const vx=field(x,y+.75)-field(x,y-.75);
      const vy=field(x-.75,y)-field(x+.75,y);
      const norm=Math.hypot(vx,vy)||1;
      wind[i]=vx/norm*.6;
      wind[i+1]=vy/norm*.6-.8;
    }
    fieldReady=true;
  }
  function glyph(char,style) {
    const font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    if(currentFont!==font){glyphs.clear();currentFont=font}
    if(glyphs.has(char))return glyphs.get(char);
    const size=Math.ceil(parseFloat(style.fontSize)*1.3);
    raster.width=raster.height=size*2;
    ink.scale(2,2);
    ink.font=font;
    ink.textAlign='center';
    ink.textBaseline='middle';
    ink.fillText(char,size/2,size/2);
    const data=ink.getImageData(0,0,size*2,size*2).data, points=[];
    for(let y=1;y<size*2;y+=3){
      for(let x=1;x<size*2;x+=3){
        if(data[(y*size*2+x)*4+3]>100)points.push((x-size)/2,(y-size)/2);
      }
    }
    glyphs.set(char,points);
    return points;
  }

  function stop(){
    cancelAnimationFrame(frame);
    surface?.remove();
    surface=undefined;
    for(const animation of fades)animation.cancel();
    fades=[];
  }
  const suspended=()=>reduced.matches || document.hidden ||
    document.body.matches('.loading,.tab-moving,.sheet-open,.install-view,:has(#games-overlay[open])');
  function vapor(timer,changes){
    stop();
    if(!ink || !changes.length || suspended() || document.fonts?.status==='loading')return;
    const bounds=timer.getBoundingClientRect();
    if(!bounds.width || bounds.bottom<0 || bounds.top>innerHeight)return;
    const style=getComputedStyle(changes[0].digit);
    const size=parseFloat(style.fontSize);
    const padding=52;
    const width=Math.ceil(bounds.width)+padding*2, height=Math.ceil(bounds.height)+padding;
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.ceil(width*ratio);
    canvas.height=Math.ceil(height*ratio);
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style,{position:'absolute',pointerEvents:'none',left:-padding+'px',top:-padding+'px',width:width+'px',height:height+'px'});
    ctx.scale(ratio,ratio);
    if(!fieldReady)prepareWind();
    const grains=[], vapors=[];
    for(const {digit,from} of changes){
      const rect=digit.getBoundingClientRect();
      const cx=rect.left+rect.width/2-bounds.left+padding;
      const cy=rect.top+rect.height/2-bounds.top+padding;
      const old=glyph(from,style), next=glyph(digit.textContent,style);
      if(!old.length || !next.length)continue;
      for(let i=0;i<old.length;i+=2){
        vapors.push({x:cx+old[i],y:cy+old[i+1],vx:0,vy:-12,speed:30+Math.random()*32,life:500+Math.random()*285});
      }
      for(let i=0;i<next.length;i+=2){
        const idx=Math.floor(Math.random()*old.length/2)*2;
        grains.push({x:cx+old[idx]+Math.random()*6-3,y:cy+old[idx+1],vx:Math.random()*40-20,vy:-20-Math.random()*40,
          hx:cx+next[i],hy:cy+next[i+1]});
      }
    }
    if(!grains.length)return;
    surface=canvas;
    timer.append(canvas);
    // Keep actual text in the DOM. Only the changing glyph yields to its particles.
    fades=changes.map(({digit})=>digit.animate([{opacity:0},{opacity:0,offset:.34},{opacity:1}],{duration:420,easing:'linear'}));
    const start=performance.now();
    let last=start;
    function draw(now){
      if(!timer.isConnected || suspended() || now-start>800){stop();return}
      const age=Math.max(0,now-start), dt=Math.min(.032,(now-last)/1000);
      last=now;
      ctx.clearRect(0,0,width,height);
      const drag=Math.pow(.92,dt*60);
      const k=90*2.7, damp=.55*2*Math.sqrt(k);
      const dot=Math.max(1.1,Math.min(1.6,size/26));
      if(age<420){
        ctx.fillStyle='#ffe2a3';
        ctx.globalAlpha=.86*Math.min(1,(420-age)/210);
        for(const g of grains){
          g.vx=(g.vx+(k*(g.hx-g.x)-damp*g.vx)*dt)*drag;
          g.vy=(g.vy+(k*(g.hy-g.y)-damp*g.vy)*dt)*drag;
          g.x+=g.vx*dt;g.y+=g.vy*dt;
          ctx.fillRect(g.x,g.y,dot,dot);
        }
      }
      const mix=Math.min(1,dt*6);
      for(const v of vapors){
        if(age>=v.life)continue;
        const i=2*(Math.min(31,Math.max(0,Math.floor(v.y/6)))*64+(Math.floor((v.x+age*.02)/8)&63));
        v.vx+=(wind[i]*v.speed-v.vx)*mix;
        v.vy+=(wind[i+1]*v.speed-v.vy)*mix;
        v.x+=v.vx*dt;v.y+=v.vy*dt;
        const life=age/v.life;
        ctx.globalAlpha=.65*(1-life)**2;
        ctx.fillStyle=life<.23?'#fff0c4':v.vx<0?'#d5ff82':'#d293ff';
        ctx.fillRect(v.x,v.y,dot*.84,dot*.84);
      }
      frame=requestAnimationFrame(draw);
    }
    draw(start);
  }
  window.IFMVapor=vapor;
  window.addEventListener('resize',stop,{passive:true});
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',stop);
  document.fonts?.addEventListener?.('loadingdone',()=>glyphs.clear());
  reduced.addEventListener?.('change',stop);
})();
