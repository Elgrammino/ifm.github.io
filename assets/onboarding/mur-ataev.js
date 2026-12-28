/*
 * Мур Атаев • IFM 2027
 * Процедурный 2D-персонаж. Контуры заданы в координатах исходной стойки;
 * все суставы вращаются относительно родителя, до растеризации.
 * Без загрузчика, картинок, спрайт-листов и сторонних зависимостей.
 */
(function (host) {
  'use strict';
  const W=192, H=176, RAD=Math.PI/180;
  const neutral=Object.freeze({
    x:0, y:0, spine:0, breath:0, head:0, neck:0, nearEar:0, farEar:0,
    blink:0, gazeX:0, gazeY:0, mouth:0, finalLook:0, friendly:0, farArmFront:0,
    nearShoulder:0, nearElbow:0, nearWrist:0, farShoulder:0, farElbow:0, farWrist:0, pointNear:0, pointFar:0, openNear:0,
    nearHip:0, nearKnee:0, nearAnkle:0, farHip:0, farKnee:0, farAnkle:0,
    tailBase:0, tailBend:0, tailTip:0
  });
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const channels=Object.keys(neutral);
  function pose(parameters={}) {
    const p={};
    for(const k of channels) p[k]=Number.isFinite(parameters[k])?parameters[k]:0;
    p.blink=clamp(p.blink,0,1); p.mouth=clamp(p.mouth,0,1);
    p.gazeX=clamp(p.gazeX,-1,1); p.gazeY=clamp(p.gazeY,-1,1);
    return p;
  }
  function mix(a,b,t){
    const from=pose(a),to=pose(b),f=clamp(t,0,1);
    for(const k of channels) from[k]+=(to[k]-from[k])*f;
    return from;
  }
  // Никакого таймера внутри персонажа. Один и тот же момент = одна и та же поза.
  function idle(seconds) {
    const t=((seconds%6)+6)%6, phase=t*Math.PI/3;
    const wave=Math.sin(phase*2), blink=Math.max(0,1-Math.abs(t-2.27)/.125);
    const twitch=Math.exp(-((t-4.1)**2)/.024)*Math.sin((t-4.1)*20);
    return pose({ breath:2.4*wave, neck:0,
      nearEar:10*twitch, farEar:-4*twitch, blink:Math.min(1,1.35*blink),
      tailBase:3*Math.sin(phase), tailBend:10*Math.sin(phase-.6),
      tailTip:12*Math.sin(phase*2-1.1) });
  }

  // Flat, indexed colours. Each fill is opaque; all unused pixels remain transparent.
  const rgb=[
    '090813','161423','242038','37324f','4e4969','797494','aaa5b7', // ink, suit
    '4f2817','985220','e39935','ffd46a','fff4c2',                    // braid
    '381317','692215','a43b17','d5621f','f78d2c','ffb546','ffda7b', // tabby
    'fff1b1','fffeed','902339','ec6755','ff9a79','ffd4a7',           // muzzle, ear
    '245034','75b433','c6ee69'                                      // iris
  ];
  const [ink,black,deep,shade,cloth,light,silver,bronze,rust,gold,honey,ivory,
    fur0,fur1,fur2,fur3,fur4,fur5,fur6,cream,white,wine,rose,salmon,peach,green,leaf,lime]
    =rgb.map((_,n)=>n);
  const bytes=new Uint8ClampedArray(rgb.length*4);
  rgb.forEach((s,i)=>bytes.set([parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4),16),255],4*i));
  const colour=new Uint32Array(bytes.buffer);
  // Close-up palette: fewer tiny highlights and fixed hue ramps for fabric,
  // braid and fur. The ordinary guide keeps its original exact palette.
  const finalBytes=new Uint8ClampedArray(bytes);
  const closeUp=['100c17','191726','242036','34314a','48445e','605975','6f6782',
    '542e20','8b522b','be7b38','daa34c','f4cb76',
    '442025','742e20','a94a23','ce672b','ef8b3c','f7aa53','ffcb73',
    'ffe4aa','fff2cb','902f45','d76d62','f38f7c','f4b994',
    '285238','7fbc59','b7df83'];
  closeUp.forEach((s,i)=>finalBytes.set([0,2,4].map(j=>parseInt(s.slice(j,j+2),16)),4*i));
  const finalColour=new Uint32Array(finalBytes.buffer);
  function create(canvas,{scale=1}={}){
    const zoom=Number.isFinite(scale)?clamp(Math.round(scale),1,6):1;
    const width=W*zoom,height=H*zoom;
    canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:true});
    const frame=ctx.createImageData(width,height),output=new Uint32Array(frame.data.buffer);
    const buffer=new Uint32Array(W*H);
    // Resolve each newly rasterised layer on a finer integer grid. Translation
    // moves the whole cluster coherently, with no change to its internal pixels.
    function resolve(x,y) {
      const dx=Math.round(x*zoom),dy=Math.round(y*zoom);
      for(let j=0;j<H;j++){
        const top=j*zoom+dy;
        if(top+zoom<=0||top>=height)continue;
        for(let i=0;i<W;i++){
          const col=buffer[j*W+i];
          if(col===0)continue;
          const left=i*zoom+dx;
          if(left+zoom<=0||left>=width)continue;
          const x0=Math.max(0,left),x1=Math.min(width,left+zoom),end=Math.min(height,top+zoom);
          for(let row=Math.max(0,top);row<end;row++)
            for(let k=row*width+x0;k<row*width+x1;k++)output[k]=col;
        }
      }
    }
    // Similarity transform: [cos*scale, sin*scale, x, y]. Pivot stays in rest coordinates.
    let a,b,tx,ty,palette=colour;
    function pivot(x,y,degrees,fn,dx=0,dy=0){
      const A=a,B=b,X=tx,Y=ty,angle=degrees*RAD,c=Math.cos(angle),s=Math.sin(angle);
      a=A*c-B*s; b=A*s+B*c;
      tx+=(A-a)*x-(B-b)*y+A*dx-B*dy;
      ty+=(B-b)*x+(A-a)*y+B*dx+A*dy;
      fn();a=A;b=B;tx=X;ty=Y;
    }
    function px(x,y,col){ if(x>=0&&y>=0&&x<W&&y<H)buffer[y*W+x]=col; }
    // Even/odd scan conversion at logical pixel centres. No antialiased edge colours.
    const xs=new Float64Array(256), ys=new Float64Array(256), cuts=[];
    function poly(c,v,edge){
      const n=v.length/2,col=palette[c];
      let lo=H,hi=-1;
      for(let i=0;i<n;i++){
        const x=v[2*i],y=v[2*i+1];
        xs[i]=x*a-y*b+tx;ys[i]=x*b+y*a+ty;
        if(ys[i]<lo)lo=ys[i]; if(ys[i]>hi)hi=ys[i];
      }
      for(let y=Math.max(0,Math.ceil(lo));y<Math.min(H,hi);y++){
        cuts.length=0;
        for(let i=0,j=n-1;i<n;j=i++){
          if((ys[i]>y)!==(ys[j]>y))
            cuts.push(xs[i]+(y-ys[i])*(xs[j]-xs[i])/(ys[j]-ys[i]));
        }
        cuts.sort((l,r)=>l-r);
        for(let i=0;i+1<cuts.length;i+=2){
          const l=Math.max(0,Math.ceil(cuts[i])),r=Math.min(W,Math.ceil(cuts[i+1]));
          if(r>l)buffer.fill(col,y*W+l,y*W+r);
        }
      }
      if(edge!==undefined) for(let i=0,j=n-1;i<n;j=i++) line(xs[j],ys[j],xs[i],ys[i],palette[edge]);
    }
    function line(x,y,r,s,col){
      if(!Number.isFinite(x+y+r+s))return;
      x=Math.round(x);y=Math.round(y);r=Math.round(r);s=Math.round(s);
      const dx=Math.abs(r-x),dy=-Math.abs(s-y),u=x<r?1:-1,v=y<s?1:-1;
      let e=dx+dy;
      for(;;){
        px(x,y,col);if(x===r&&y===s)break;
        const q=e*2;
        if(q>=dy){e+=dy;x+=u;}if(q<=dx){e+=dx;y+=v;}
      }
    }
    function P(c,...v){poly(c,v);}
    function F(c,...v){poly(c,v,ink);}
    function L(c,...v){
      let x,y;
      for(let i=0;i<v.length;i+=2){
        const r=v[i]*a-v[i+1]*b+tx,s=v[i]*b+v[i+1]*a+ty;
        if(i)line(x,y,r,s,palette[c]);else px(Math.round(r),Math.round(s),palette[c]);
        x=r;y=s;
      }
    }

    // One curling tube, swept along a joint-driven Catmull–Rom spine.
    function tail(p){
      const joints=[[164,226],[151,241],[131,251],[110,251],[94,241],[90,225],[98,214],[109,211],[116,216],[116,227]];
      const turns=[0,p.tailBase,p.tailBase,p.tailBase,p.tailBase+p.tailBend*.4,
        p.tailBase+p.tailBend*.7,p.tailBase+p.tailBend,p.tailBase+p.tailBend+p.tailTip*.5,p.tailBase+p.tailBend+p.tailTip,p.tailBase+p.tailBend+p.tailTip];
      const pts=[joints[0]];
      for(let i=1;i<joints.length;i++){
        const [x,y]=pts[i-1],dx=joints[i][0]-joints[i-1][0],dy=joints[i][1]-joints[i-1][1],
          s=Math.sin(turns[i]*RAD),c=Math.cos(turns[i]*RAD);
        pts.push([x+c*dx-s*dy,y+s*dx+c*dy]);
      }
      const at=i=>pts[clamp(i,0,pts.length-1)];
      const ring=(t,k)=>{
        const i=Math.floor(t),u=t-i,A=at(i-1),B=at(i),C=at(i+1),D=at(i+2);
        const point=[],deriv=[];
        for(let j=0;j<2;j++){
          const m=.5*(C[j]-A[j]),q=.5*(D[j]-B[j]),r=3*(C[j]-B[j])-2*m-q,s=m+q-2*(C[j]-B[j]);
          point[j]=B[j]+u*(m+u*(r+u*s)); deriv[j]=m+u*(2*r+3*s*u);
        }
        const radius=(t<4?12+t*.65:t<6?14.6-(t-4)*.7:t<8?13.2-(t-6)*2:Math.max(.5,9.2*Math.sqrt(1-(t-8)**2)));
        const f=k*radius/Math.hypot(...deriv);
        return [point[0]+deriv[1]*f,point[1]-deriv[0]*f];
      };
      function band(c,start,end,out,inside,edge=false){
        const v=[],n=Math.ceil((end-start)*6);
        for(let i=0;i<=n;i++)v.push(...ring(start+(end-start)*i/n,out));
        for(let i=n;i>=0;i--)v.push(...ring(start+(end-start)*i/n,inside));
        poly(c,v,edge?ink:undefined);
      }
      band(fur1,0,9,1,-1,true);band(fur2,0,8.85,.78,-.87);band(fur3,.5,8.32,.3,-.88);
      band(fur4,1.4,4.7,-.26,-.84);band(fur4,4.4,8.18,.75,-.53);
      band(fur5,4.8,7.9,.84,-.16);band(fur6,5.08,7.45,.87,.37);band(cream,5.7,7.25,.92,.72);
      for(const [i,w] of [[1.38,.49],[2.63,.56],[3.92,.57],[5.09,.43],[6.32,.32]]){
        const c=i<4?fur1:fur3;
        poly(c,[...ring(i,.92),...ring(i+.1,.33),...ring(i+.26,-.16),...ring(i+.19,-.56),
          ...ring(i+w+.18,-.82),...ring(i+w,.1),...ring(i+w+.1,.74),...ring(i+w,.96)]);
        poly(i<4?fur2:fur4,[...ring(i+w,.1),...ring(i+.11,.39),...ring(i+.10,-.01),...ring(i+w+.10,-.57)]);
      }
      band(fur2,7.9,8.87,.36,-.87);
      band(fur3,8.01,8.53,.61,.09);
      band(fur5,7.56,8.03,.86,.54);
      band(fur5,2.1,2.52,-.65,-.84);
      band(fur5,3.55,3.87,-.57,-.85);
      band(fur6,5.33,5.61,.62,.18);
      band(cream,6.79,7.24,.81,.52);
      band(fur0,2.93,3.05,.86,.47);
      band(fur3,4.21,4.55,.47,.12);
    }

    function boot(near) {
      if(near){
        F(black,141,283,162,282,164,287,171,294,173,300,171,306,134,306,133,298,136,289);
        P(deep,138,290,155,287,152,293,145,302,135,301);
        P(shade,138,294,143,289,156,288,150,293,148,299,139,301);
        P(cloth,138,294,147,290,144,295,138,298);
        P(shade,148,300,151,294,157,290,165,291,170,296,170,300);
        P(cloth,152,298,155,293,163,292,167,296,165,298);
        L(light,154,295,158,293,161,293);L(gold,153,292,160,290,166,292,170,296);
        L(honey,157,291,163,291);L(rust,139,288,135,298);L(ink,135,302,171,302);
        L(cloth,148,304,168,304);L(bronze,136,304,143,304);
      }else{
        F(black,189,281,210,279,216,287,222,290,231,291,235,296,235,304,187,304,186,292);
        P(deep,189,290,209,281,210,289,201,293,201,299,188,298);
        P(shade,204,296,211,288,218,292,226,291,233,296,233,300,218,300);
        P(cloth,211,295,217,292,228,293,232,296,220,296,217,299);
        L(gold,212,287,218,291,229,291,233,295);L(honey,220,292,226,292);
        L(light,220,294,225,294);L(cloth,192,292,195,289);L(ink,188,300,234,300);
        L(cloth,208,302,232,302);L(shade,189,302,199,302);
      }
    }
    // The fold follows the bisector of the two bones. Its outer edge
    // stays round as the cuff turns, while the inner edge compresses.
    function fold(x,y,bend,radius,lit){
      const amount=clamp(Math.abs(bend)/85,0,1);
      if(amount<.04)return;
      pivot(x,y,bend*.5,()=>{
        const sign=Math.sign(bend),r=radius;
        const outside=x+sign*r,inside=x-sign*r;
        const width=amount*6;
        P(deep,inside,y, x,y-6, outside-sign*3,y-5-width,
          outside,y-2, outside,y+3, outside-sign*4,y+6+width, x,y+6);
        P(shade,x-sign*5,y, x+sign*3,y-4,
          outside-sign*3,y-3, outside-sign*2,y+2, x+sign*2,y+5);
        if(lit)L(cloth,x+sign*2,y-2,outside-sign*5,y-3,outside-sign*3,y);
        L(black,inside+sign*3,y-1,x-sign*3,y+1,x+sign*3,y);
      });
    }


    function leg(p,near){
      const k=near?'near':'far';
      pivot(near?180:205,212,p[k+'Hip'],()=>{
        if(near){
          F(deep,166,204,198,211,193,229,184,247,179,259,170,266,155,267,146,258,150,243);
          P(black,189,223,198,217,189,241,178,261,161,263,174,254);
          P(shade,160,233,183,225,176,241,180,238,172,251,151,255);
          P(cloth,154,248,166,239,177,236,170,242,165,243,167,246,158,250);
          L(black,175,232,185,228,187,222);L(bronze,160,226,150,244);
        }else{
          F(black,188,208,215,203,218,226,217,248,211,263,191,264,185,242);
          P(deep,196,222,215,215,213,244,206,254,193,258,189,246);
          P(shade,196,241,209,230,212,225,210,238,214,238,205,251,192,254);
          P(cloth,199,248,206,242,211,242,207,247);
          L(black,196,229,206,224,210,219);L(bronze,216,224,215,241);
        }
        fold(near?160:201,255,p[k+'Knee'],near?14:12,near);
        pivot(near?160:201,255,p[k+'Knee'],()=>{
          if(near){
            F(deep,148,248,161,244,177,250,176,259,169,270,166,279,168,286,148,286,136,290,137,281,140,278,139,270);
            P(black,164,256,175,252,174,259,161,276,165,281,158,281,153,273);
            P(shade,148,249,163,247,170,251,164,256,155,260,155,265,149,265,144,273,143,263);
            P(cloth,150,249,162,248,167,252,156,254,146,261);
            P(shade,145,273,154,266,164,262,156,274,144,280);
            P(cloth,143,277,146,271,153,269,150,275);
            L(rust,149,248,141,266,142,276,138,284);L(gold,145,256,142,263);
            L(black,141,281,151,278,164,279);L(cloth,144,281,153,280,161,282);
          }else{
            F(deep,190,249,208,245,216,249,215,256,212,266,215,275,212,279,217,286,206,283,186,290,185,284,187,278,185,270);
            P(black,189,254,202,256,194,263,197,269,192,278,189,284,187,275);
            P(shade,196,251,208,248,214,249,202,256,199,264,198,257);
            P(cloth,201,251,211,247,213,251,207,253);
            P(shade,197,271,212,261,207,271,212,274,201,275,192,282);
            P(cloth,202,272,210,268,206,274,200,275);
            L(bronze,214,251,212,267,214,274);L(black,188,284,201,278,212,278);
            L(cloth,202,281,210,280);
          }
          pivot(near?151:200,285,p[k+'Ankle'],()=>boot(near));
        });
      });
    }
    function torso(){
      // Back panel and charcoal shirt are separate from the two jacket edges.
      F(black,161,119,178,111,205,116,221,141,220,183,224,225,212,231,195,211,167,229,144,217,154,167,146,136);
      P(shade,204,120,213,128,220,141,214,150,217,171,214,181,209,155);
      F(black,178,119,208,124,217,145,215,173,217,202,212,211,173,209,169,157);
      P(deep,188,128,204,145,211,136,214,148,212,169,214,190,211,199,192,201,187,190,193,166);
      P(shade,192,143,204,155,211,146,210,161,204,169,198,166,200,172,196,181,194,163);
      P(shade,197,181,207,172,204,181,208,178,206,190,210,195,199,192,194,196);
      P(cloth,203,157,209,152,206,160,202,162);L(black,194,159,197,171,195,179);
      F(black,178,197,201,202,216,199,216,208,207,213,176,208);
      P(shade,182,200,198,203,198,208,183,205);L(cloth,192,203,196,204);
      F(bronze,199,201,211,201,211,211,199,211);
      P(cloth,201,202,208,202,208,209,201,209);L(silver,202,203,205,203);L(gold,209,202,209,207);
      // Distant front panel, edge piping, collar.
      F(deep,204,125,212,123,220,135,222,144,218,156,221,180,224,225,215,231,214,199,215,162);
      P(cloth,214,132,220,139,218,150,214,144);
      L(rust,216,146,219,169,219,192,222,225,216,228);
      L(gold,217,159,218,177); L(shade,217,203,218,223);
      F(black,199,124,214,117,218,128,211,143,203,136);L(gold,214,123,216,128,211,138);
      // Near jacket panel.
      F(deep,143,135,161,122,176,120,191,138,196,155,194,183,190,204,178,236,136,224,144,198,149,175,140,159);
      P(black,148,170,152,146,175,151,172,176,167,183,162,210,142,221);
      P(shade,158,134,170,126,185,140,175,146,172,163,165,155);
      P(shade,173,170,179,146,188,154,190,177,177,199,178,186,168,191);
      P(cloth,176,166,178,151,183,151,180,164,176,171);
      P(shade,168,201,184,184,181,202,171,219,174,225,155,219);
      P(cloth,168,204,177,198,173,207,159,215);
      P(black,178,157,184,155,191,180,183,167);
      F(shade,173,127,185,127,193,142,188,146,193,147,193,175,178,149,183,147);
      P(cloth,181,151,188,149,191,166);
      L(light,181,151,188,160);L(gold,188,142,189,145);
      L(rust,192,147,194,162,193,181,188,206,178,235,139,224);
      L(gold,193,150,194,164);L(honey,192,149,192,154);L(gold,192,171,192,182);L(gold,191,185,189,197);L(gold,185,214,177,233,150,226);
      L(honey,190,188,190,192);L(honey,180,224,177,232);L(honey,175,231,171,230);
      for(const [x,y] of [[189,177],[186,193],[181,208],[175,222]]){
        P(bronze,x-2,y-2,x+2,y-2,x+2,y+3,x-2,y+3);L(gold,x-1,y-1,x,y-1);L(honey,x,y-1);
      }
      F(black,161,121,161,110,184,116,196,129,190,143,181,145);
      P(shade,164,115,181,122,188,129,182,138,165,121);
      L(cloth,164,115,181,124,187,130);L(gold,162,110,162,120);L(rust,187,129,182,140);
      L(gold,188,130,186,134);L(honey,187,130);L(gold,189,136,191,139);L(honey,164,118);
      L(rust,160,122,144,132,139,141);L(gold,156,124,145,131);L(honey,147,130);
    }

    function nearFist(){
      F(fur2,138,208,149,202,163,202,171,207,177,217,177,225,173,228,169,226,171,232,167,237,161,237,158,235,155,238,150,237,145,238,139,233,136,225);
      P(fur3,138,213,149,204,163,204,173,214,176,224,170,224,164,218,168,232,161,235,156,230,154,235,147,232,143,235,139,227);
      P(fur4,138,217,145,208,157,205,168,208,176,220,172,223,164,216,166,227,160,230,155,226,152,230,145,226,142,230,138,224);
      P(fur5,141,216,149,209,160,207,167,211,172,217,164,214,161,224,157,226,151,221,144,224);
      P(fur6,146,214,155,209,163,211,164,217,157,215,151,219,144,220);
      L(cream,154,211,159,211);L(fur6,170,215,173,220);
      L(fur1,165,220,169,227,169,231);L(fur0,167,222,170,228);L(fur1,155,228,159,235);L(fur1,146,230,149,235);
      L(fur5,160,226,163,226,165,231); L(fur6,158,225,161,224);
      L(fur6,150,226,152,226);L(fur5,142,226,144,228);L(cream,155,210,160,210);L(fur6,149,216,153,215);L(fur0,141,233,144,236);
    }
    function farFist(){
      F(fur2,221,212,234,205,240,212,244,223,242,230,235,236,226,238,221,235,222,231,220,229);
      P(fur3,223,214,234,208,241,216,242,229,236,233,230,232,224,236,223,227);
      P(fur4,227,214,234,209,241,217,240,227,236,230,232,227,230,222,226,225);
      P(fur5,233,211,238,216,239,222,236,226,232,218);
      L(fur6,235,212,239,218);L(fur0,230,219,228,225,232,230,236,227);
      L(fur1,226,231,229,235);L(fur2,239,223,239,227);
    }
    // A single outline grows from the cuff. The three curled digits and thumb
    // belong to the same palm as the extending index, not to a painted-on fist.
    function pointingPaw(near,amount){
      const x=near?155:229,y=near?205:209;
      const d=near?1:.82;
      const tip=28+16*amount;
      const path=coords=>coords.map((v,i)=>v*d+(i%2?y:x));
      const shape=(c,...v)=>F(c,...path(v));
      const fill=(c,...v)=>P(c,...path(v));
      const line=(c,...v)=>L(c,...path(v));
      shape(fur3,-10,-2,7,-4,12,1,16,8,16,18,12,23,9,23,5,21,
        5,tip-4,3,tip,-3,tip,-6,tip-4,-6,23,-12,21,-16,16,-16,10,-13,4);
      fill(fur4,-10,0,6,-2,12,3,13,11,11,16,7,17,6,12,0,13,-4,19,-9,17,-12,13,-12,6);
      fill(fur5,-8,3,2,1,8,4,9,9,4,10,0,8,-3,13,-8,13,-10,9);
      fill(fur5,-5,18,0,14,4,16,3,tip-5,0,tip-2,-3,tip-4);
      fill(fur6,-4,19,-1,17,1,18,0,tip-6,-3,tip-5);
      fill(fur4,8,14,13,13,13,18,10,20,7,20);
      line(fur1,7,7,12,9,14,9);
      line(fur1,8,13,12,14,14,14);
      line(fur0,6,18,10,19,12,19);
      line(fur1,-12,13,-9,17,-5,18);
      line(fur6,-8,6,-4,5,0,6);
    }
    // One connected waving hand, drawn from the existing cuff. The thumb and
    // finger gaps open with the wrist; no floating or overlaid finger sprite.
    function wavePaw(amount){
      // Three grouped toes plus a thumb make a compact feline silhouette.
      // Keep a minimum two-source-pixel notch at upper toes, not white speckle.
      const xy=(...v)=>v.map((q,i)=>i%2?205+q*(.74+.26*amount):155+q*(.76+.24*amount));
      F(fur3,...xy(-9,-2,7,-4,12,1,16,6,20,10,20,14,17,17,12,15,
        12,24,9,28,5,28,2,24,1,31,-3,34,-8,32,-10,28,-12,30,-16,28,
        -18,23,-16,13,-15,4));
      P(fur4,...xy(-12,1,6,-2,12,5,16,10,14,14,9,12,9,23,6,26,3,22,
        0,25,-1,30,-5,31,-9,24,-13,27,-15,22,-14,11));
      P(fur5,...xy(-12,6,-7,4,0,6,4,10,4,16,0,22,-6,21,-12,18,-14,13));
      P(peach,...xy(-9,8,-3,6,4,8,7,12,5,16,-1,18,-8,16,-10,12));
      P(salmon,...xy(-8,12,-4,10,4,11,4,14,-1,16,-7,15));
      L(fur1,...xy(8,12,10,16,9,20));
      L(fur6,...xy(-11,6,-8,4,-4,4));L(fur6,...xy(-8,25,-7,28,-4,29));
    }
    function arm(p,near){
      const k=near?'near':'far';
      pivot(near?150:209,141,p[k+'Shoulder'],()=>{
        if(near){
          F(deep,136,144,139,136,146,130,158,130,168,136,173,145,170,154,163,162,159,177,143,184,127,178,126,166,131,160,130,153);
          P(black,139,143,151,134,162,136,170,146,166,157,159,166,159,174,137,171);
          P(shade,137,145,142,135,154,132,164,135,168,144,159,140,163,148,159,158,148,156,134,161);
          P(cloth,142,137,151,132,161,135,165,141,156,137,146,140,151,144,137,144);
          P(light,144,136,152,133,158,135,151,137);
          P(cloth,133,153,140,146,151,145,160,151,147,149,139,155,132,159);
          P(ink,133,160,142,154,154,155,161,160,150,158,142,159);
          P(shade,129,166,141,158,154,159,160,166,148,163,138,166,131,174);
          L(cloth,136,162,144,159,152,160);L(light,139,160,143,159);
          L(gold,128,174,128,165,133,160,132,155,138,146,139,139,145,133,154,131,164,135);
          L(honey,137,146,139,140,145,134);L(cream,146,133,151,132);L(gold,132,154,138,151);
          L(rust,158,132,165,134,169,140);
          L(honey,132,156,135,150);L(silver,146,134,151,134);
          L(light,143,146,149,146);L(bronze,128,166,135,162);
        }else{
          F(deep,204,133,213,130,221,138,225,153,224,164,230,180,209,185,203,151);
          P(shade,214,134,220,140,222,156,217,152);
          L(rust,218,137,223,151,223,161,228,174);
          L(gold,221,145,223,154);
        }
        fold(near?143:218,172,p[k+'Elbow'],near?15:10,near);
        pivot(near?143:218,172,p[k+'Elbow'],()=>{
          if(near){
            F(deep,127,170,134,164,146,162,157,165,160,173,162,187,167,195,158,203,139,209,132,195,128,184);
            P(black,149,164,157,168,158,179,164,193,156,197,155,182);
            P(shade,129,172,139,166,151,166,157,173,152,177,154,188,136,197,130,188);
            P(cloth,134,171,141,168,148,169,143,172,147,181,149,189,140,191,137,181);
            P(light,139,172,143,171,141,174,144,182,141,182);
            L(black,131,174,139,171,147,171,154,174);L(light,137,167,144,165,151,167);
            L(rust,128,171,130,186,135,197);L(light,136,172,140,171);L(gold,129,175,130,184);
            pivot(155,205,p.nearWrist,()=>{
              if(p.pointNear>.04)pointingPaw(true,clamp(p.pointNear,0,1));
              else if(p.openNear>.08)wavePaw(clamp(p.openNear,0,1));
              else nearFist();
            });
            F(deep,132,200,138,193,149,189,161,188,166,192,170,206,161,202,149,204,140,209,135,214);
            P(shade,135,201,146,192,158,190,164,192,167,202,153,201,137,209);
            P(cloth,142,196,151,192,154,200,144,204);
            L(light,148,194,151,200);L(silver,151,199,155,200);
            L(bronze,134,199,141,193,151,190,162,190,166,194);
            L(gold,142,193,151,190,159,190);L(honey,149,190,154,190);
            L(rust,135,210,143,205,155,201,164,201,169,204);L(honey,145,204,154,202,162,202);
          }else{
            F(deep,207,170,219,165,226,169,231,185,237,202,223,213,213,208);
            P(shade,214,178,224,169,229,185,222,191,228,202,219,205);
            L(rust,225,169,230,184,234,196);L(gold,229,181,231,188);
            pivot(229,209,p.farWrist,()=>{
              if(p.pointFar>.04)pointingPaw(false,clamp(p.pointFar,0,1));
              else farFist();
            });
            F(deep,216,198,231,192,235,194,238,207,228,210,218,218);
            P(shade,223,197,232,193,235,205,226,207);
            L(rust,218,198,232,193,236,205,225,211);L(gold,231,194,234,199);
          }
        });
      });
    }
    function ear(p,near){
      if(near){
        pivot(168,60,p.nearEar,()=>{
          F(fur2,148,72,145,60,146,47,150,36,157,25,161,22,166,26,179,35,187,47,193,65,164,76);
          P(fur4,148,66,148,48,154,33,160,25,175,35,184,47,188,57,177,53,169,61,157,65);
          P(fur5,148,61,148,45,158,28,162,25,177,38,182,51,172,46,162,57);
          P(fur0,151,60,154,44,161,30,169,36,182,60,170,57,163,66,158,62);
          P(wine,152,62,151,50,157,37,162,32,172,48,178,54,170,53,173,58,162,57,159,64);
          P(rose,152,58,153,44,160,34,168,43,167,47,173,51,164,51,169,56,159,54,162,62,156,65);
          P(salmon,152,58,153,44,160,35,166,45,161,46,164,50,158,49,160,55);
          P(peach,151,55,154,42,161,33,165,40,161,39,156,47,156,53);
          L(cream,149,58,149,47,153,37,160,27,165,31);L(white,150,51,152,44,154,41);
          L(fur6,166,31,174,38,181,49,184,57);L(cream,169,34,176,42);
          L(fur0,169,48,177,53,171,52,174,57,162,56,167,60,160,59);
          L(fur0,152,57,157,65,155,64);
        });
      }else{
        pivot(236,63,p.farEar,()=>{
          F(fur3,223,45,237,39,245,35,249,50,248,67,242,77,229,67);
          P(fur5,229,45,244,38,245,47,235,60);
          P(fur0,233,54,245,42,247,62,242,73);
          P(rose,239,54,245,45,247,57,244,66);
          P(salmon,243,50,246,48,245,60);
          L(cream,240,41,244,38,246,45);L(peach,247,55,246,62);
        });
      }
    }

    function eyes(p){
      const o=1-p.blink, dx=Math.round(3*p.gazeX),dy=Math.round(2*p.gazeY);
      // The eye aperture itself clips each moving iris, including mid-blink.
      function almond(x,y,w,h,slant,center,far) {
        const col=palette[ink];
        const maxX=Math.ceil(w*.52),maxY=Math.ceil(h*.55+Math.abs(slant)*.6+2);
        const midX=Math.round(a*x-b*y+tx),midY=Math.round(b*x+a*y+ty);
        const d=a*a+b*b;
        for(let row=midY-maxY;row<=midY+maxY;row++) for(let i=midX-maxX;i<=midX+maxX;i++){
          const u=((i-tx)*a+(row-ty)*b)/d-x, v=(-(i-tx)*b+(row-ty)*a)/d-y;
          const k=u/w;
          if(k<0||k>1)continue;
          const q=v-k*slant, arch=4*k*(1-k);
          const upper=(1-o)*h*.53*arch,lower=upper+h*arch*o;
          if(q<upper-2.6||q>lower+1.5)continue;
          let c=col;
          if(q>=upper&&q<lower&&o>.12){
            const r=(u-center-dx*(far?.6:1))/(far?6:9);
            const z=(q-h*.33-dy)/(far?7:9);
            const m=r*r+z*z;
            c=palette[m>1?white:m>.82?green:m<.18||Math.abs(r)<.28?ink:z>.33?lime:z>.02?leaf:green];
            if(Math.abs(r+.25)<.18&&Math.abs(z-.06)<.15)c=palette[white];
          }
          px(i,row,c);
        }
      }
      const warm=Math.max(0,Math.min(1,p.friendly));
      almond(180,92-warm,25,8.5+2.1*warm,11-3.2*warm,15,false);
      almond(219,104-warm,14,7+1.25*warm,-7+1.7*warm,7,true);
      L(fur0,177,89-2*warm,187,93-2*warm,198,100-4*warm,206,102-3*warm,209,99);
      L(ink,179,91-warm,188,94-warm,198,100-3*warm,206,103-3*warm);
      L(fur0,217,101-2*warm,220,103-2*warm,233,96-warm,235,93);
      if(o>.72){L(cream,191,106,197,107);L(fur6,221,109,225,108);}
    }
    function hair(p){
      // A sweep of broad copper locks, wider at the left of the crown.
      F(fur1,177,39,193,37,187,34,202,36,199,33,214,35,226,39,236,47,233,48,242,55,245,67,242,79,238,84,237,75,231,71,217,75,220,72,208,75,194,66);
      if(p.finalLook){
        // Three broad copper ribbons, one upper-front light. Same outer
        // forelock; no alternating one-pixel highlight/outline staircases.
        P(fur3,182,41,194,37,206,38,219,43,229,50,239,55,242,65,237,72,
          229,66,216,66,205,70,194,62,185,54);
        P(fur0,187,47,197,47,207,52,215,53,224,53,238,58,242,63,230,60,
          215,59,208,61,198,58);
        P(fur4,186,42,197,39,206,41,216,47,223,52,214,50,201,45,190,45);
        P(fur6,193,41,201,40,209,43,216,48,207,45,199,43);
        P(fur4,207,37,220,39,232,46,238,53,226,48,218,43,211,42);
        P(fur5,213,38,221,40,229,44,222,42,216,41);
        P(fur4,199,56,211,53,225,54,236,58,241,65,229,61,216,60,205,63);
        P(fur5,206,56,216,55,224,56,215,57,207,60);
        P(fur4,211,67,221,62,230,62,241,67,239,71,232,67,225,67,215,70);
        return;
      }
      P(fur3,181,40,200,39,194,36,210,39,205,35,224,40,237,52,222,48,226,54,240,54,243,66,235,61,232,61,233,66,217,65,202,68,192,60);
      P(fur0,184,43,204,44,196,40,211,45,203,38,222,48,216,40,229,47,232,53,238,54,243,61,229,56,208,52,214,57,201,57,210,62,196,60);
      P(fur4,185,39,204,40,216,47,199,44);
      P(fur5,196,36,209,40,218,47,207,42);P(fur6,203,35,217,38,224,43,211,38);
      P(fur4,217,38,227,42,236,50,226,47);
      L(fur6,186,39,197,39,204,41);L(cream,206,35,213,36);L(fur5,221,39,227,42,232,46);
      P(fur3,188,47,204,46,218,50,212,51,223,54,211,55,200,51,192,53);
      P(fur5,189,48,200,46,211,50,201,49,199,51);
      P(fur0,199,57,211,53,226,54,237,59,224,58,210,61,203,66);
      P(fur4,196,54,207,50,223,52,214,53,203,56,197,61);
      P(fur5,200,54,209,51,217,52,208,54,202,57);
      P(fur2,203,66,214,58,226,56,240,60,244,69,241,74,236,66,223,66,212,71);
      P(fur4,203,65,212,59,224,57,237,60,241,65,229,61,218,63,209,67);
      P(fur5,206,61,215,57,225,56,235,59,222,58,213,60);
      L(fur6,211,59,217,57,227,57);L(fur4,227,51,238,55,241,59);
      P(fur0,205,72,216,64,227,61,238,64,241,70,236,68,225,69,212,76);
      P(fur3,213,71,225,64,237,65,241,71,236,68,227,67,225,70);
      P(fur5,216,68,224,64,232,64,223,66);
      L(fur6,219,66,225,64,232,64);
      L(fur0,190,43,199,44,210,48);L(fur6,199,46,204,47);
      L(fur0,204,40,212,44,222,53);L(fur1,227,45,230,51);
      L(fur1,194,52,203,49,212,51);L(fur5,199,53,206,51);
      L(fur1,202,61,208,56,218,54);L(fur0,211,69,219,63,230,61);
      L(fur4,211,66,219,61);L(fur0,230,69,236,70,240,75);
    }
    function head(p){
      ear(p,false); ear(p,true);
      // Cheek tufts, brow and striped bridge of the nose.
      F(fur2,146,66,155,67,151,64,161,64,168,57,173,59,170,54,178,57,178,51,192,54,202,64,231,65,240,75,238,90,234,98,233,108,236,107,230,114,224,116,218,123,208,131,197,130,181,122,168,115,153,112,159,110,147,104,156,104,143,96,147,93,142,88,146,83,142,80,147,78,144,74,149,73);
      P(fur1,147,84,156,81,151,78,173,80,185,88,198,91,184,93,160,88,166,92,147,91);
      P(fur3,146,79,158,72,167,69,161,68,176,62,173,57,182,61,182,53,196,62,205,70,216,76,237,73,236,90,232,97,228,108,219,119,204,126,180,118,163,107,152,104,157,101,145,95,156,95,148,88,165,88,171,84);
      P(fur4,154,80,165,73,176,70,171,67,184,66,184,58,201,72,214,79,232,77,235,87,227,99,220,106,219,118,203,126,179,115,170,109,159,104,166,103,147,93,163,96,153,89,176,92,166,83);
      P(fur1,149,76,157,71,166,71,176,75,161,74,153,78);
      P(fur2,164,64,178,63,187,68,172,66,163,67);
      P(fur2,152,83,166,80,179,85,172,85,184,91,163,84);
      P(fur3,183,70,191,72,202,85,192,80);
      P(fur1,193,62,207,72,223,74,237,71,238,82,233,93,229,80,225,93,222,80,214,88,213,78,202,74);
      P(fur2,204,75,220,78,227,74,222,85,218,81,213,90,210,81);
      P(fur5,165,77,179,73,190,75,182,68,196,74,211,91,215,100,221,90,225,94,219,104,210,106,185,93);
      P(fur6,175,84,182,79,192,83,188,78,202,88,208,98,194,94,185,87);
      P(cream,182,86,188,83,198,89,202,95,193,91);
      P(fur6,220,100,227,91,234,88,229,96);
      P(fur2,165,87,178,89,191,101,203,105,196,111,184,105,178,95);
      P(fur5,154,94,175,98,186,107,200,111,207,118,188,119,170,108);
      P(fur6,160,97,179,102,192,109,205,111,212,118,202,127,181,117,166,106,177,108);
      P(cream,175,106,187,109,197,112,207,110,213,115,211,124,206,128,196,127,185,118);
      P(fur6,217,106,226,108,234,106,228,112,220,121,215,120);
      P(cream,217,110,224,110,220,117,215,118);
      P(white,187,115,200,114,207,116,209,119,196,121);
      P(fur3,208,94,211,97,211,104,216,104,215,94,218,99,218,110,210,113,206,107);
      P(fur5,210,100,213,102,215,99,217,110,209,111);
      eyes(p);
      // Nose, smile, chin, whiskers.
      P(fur0,205,111,216,111,219,113,213,118,208,116);
      L(fur2,208,112,216,112);L(peach,210,112,213,112);L(fur0,208,114,213,116,217,113);
      const jaw=Math.round(5*p.mouth);
      if(jaw>0) {
        P(fur0,192,118,204,123,213,119,209,123+jaw,199,123+jaw);
        L(rose,201,122+jaw,207,122+jaw);
      }
      const smile=p.friendly;
      L(fur0,192,117-2*smile,198,121,204,123,211,121,213,117,218,120,222,116-2*smile);
      L(white,199,125+jaw*.4,205,125+jaw*.4);L(fur6,185,118,194,125);
      L(white,147,92,162,97,181,107);L(cream,150,102,165,105,178,110);
      L(fur6,157,110,167,110,174,113);
      L(fur0,151,109,161,110);L(cream,228,111,235,108);
      L(fur2,146,85,154,83,166,86);L(fur1,148,77,159,73,170,75);
      L(fur1,175,88,181,90);L(cream,186,87,193,90);
      hair(p);
    }

    function renderPose(values={}){
      const p=pose(values);
      palette=p.finalLook?finalColour:colour;
      buffer.fill(0);
      output.fill(0);
      a=.5;b=0;tx=16;ty=8;
      tail(p);
      leg(p,false);leg(p,true);
      resolve(p.x,p.y);buffer.fill(0);
      pivot(190,207,p.spine,()=>{
        // The cloth-grabbing arm swings across the front of the coat.
        // Leave the default layer order intact for walk, idle and pointing.
        if(!p.farArmFront)arm(p,false);
        torso();
        arm(p,true);
        if(p.farArmFront)arm(p,false);
        pivot(190,121,p.head,()=>head(p),0,-p.neck);
      });
      resolve(p.x,p.y-p.breath*.5);
      ctx.putImageData(frame,0,0);
      return p;
    }
    return Object.freeze({renderPose,drawAt:(seconds,overrides)=>renderPose({...idle(seconds),...overrides})});
  }
  host.MurAtaev=Object.freeze({create,pose,mix,idle,neutral,width:W,height:H});
})(globalThis);
