(() => {
const VERTEX_SRC = `#version 300 es
in vec2 a_uv;

uniform float u_progress;
uniform vec2 u_dir;
uniform float u_amp;
uniform float u_freq;
uniform float u_tilt;

out vec2 v_uv;
out float v_shade;
out float v_wave;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  v_uv = a_uv;

  // Match the visible sheet exactly before any deformation.
  vec3 P = vec3((a_uv - 0.5) * 2.0, 0.0);

  float along  = dot(a_uv - 0.5, u_dir);
  float across = dot(a_uv - 0.5, vec2(-u_dir.y, u_dir.x));

  // slack builds as the sheet lets go; the trailing half crumples hardest
  float slack = smoothstep(0.0, 0.4, u_progress) * (0.4 + 0.6 * smoothstep(-0.5, 0.5, -along));

  // Evenly spaced sines read as corrugated metal. Warping the phase with
  // noise varies the fold spacing, which is what makes cloth look like cloth.
  float warp = noise(a_uv * 2.4) * 2.6;
  float ph = along * u_freq * 6.2831853 + warp - u_progress * 6.0;
  float w = sin(ph) * 0.55
          + sin(ph * 2.17 + 1.3) * 0.28
          + sin(across * u_freq * 2.6 + warp * 1.7) * 0.3
          + (noise(a_uv * 7.0) - 0.5) * 0.5;
  w *= u_amp * slack;
  P.z = w;
  v_wave = w;

  // droop, strongest where the cloth has already let go
  P.y -= slack * 0.55 * (0.45 + 0.55 * smoothstep(-0.6, 0.6, across));

  // The sheet swings out of the screen plane. Without this it stays a flat
  // screen-aligned rectangle; with it the far edge foreshortens and the
  // silhouette curves, which is most of what reads as real cloth.
  float yaw = u_progress * u_tilt;
  float cy = cos(yaw), sy = sin(yaw);
  P = vec3(P.x * cy + P.z * sy, P.y, -P.x * sy + P.z * cy);

  float roll = -u_progress * 0.18;
  float cr = cos(roll), sr = sin(roll);
  P = vec3(P.x * cr - P.y * sr, P.x * sr + P.y * cr, P.z);

  P.xy += u_dir * u_progress * 2.9;

  // analytic fold slope lights the creases
  float dw = (cos(ph) * 0.55 + 0.608 * cos(ph * 2.17 + 1.3)) * u_freq * 6.2831853 * u_amp * slack;
  vec3 n = normalize(vec3(-dw * 0.16, 0.28, 1.0));
  vec3 L = normalize(vec3(-0.4, 0.45, 0.8));
  // cloth stays bright; creases are soft grey, not black banding
  v_shade = mix(1.0, 0.69 + 0.38 * max(dot(n, L), 0.0), smoothstep(0.0, 0.22, u_progress));

  float camZ = 3.2;
  float wd = max(camZ - P.z, 0.2);
  gl_Position = vec4(P.xy * (camZ / wd), clamp(-P.z * 0.2, -0.99, 0.99), 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_shade;
uniform sampler2D artwork;
out vec4 color;
void main(){ vec4 pixel=texture(artwork,vec2(v_uv.x,1.0-v_uv.y)); color=vec4(pixel.rgb*v_shade,pixel.a); }`;
let active;
function cancel(){ active?.abort(); }
async function play(sheet, reveal, fallback){
 cancel();
 const controller=new AbortController(); active=controller;
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false});
 let frame, timeout, revealed=false;
 function clean(){sheet.querySelectorAll('[data-cloth-node]').forEach(node=>node.removeAttribute('data-cloth-node'));sheet.removeAttribute('data-cloth-node');clearTimeout(timeout);cancelAnimationFrame(frame);canvas.remove();gl?.getExtension('WEBGL_lose_context')?.loseContext();if(active===controller)active=null;}
 controller.signal.addEventListener('abort',clean,{once:true});
 try {
  if(!gl || !window.html2canvas)throw Error('capture unavailable');
  const rect=sheet.getBoundingClientRect();
  const sourceNodes=[sheet,...sheet.querySelectorAll('*')];
  sourceNodes.forEach((node,index)=>node.setAttribute('data-cloth-node',index));
  const styles=sourceNodes.map(node=>{
   const style=getComputedStyle(node);
   return Array.from(style,property=>[property,style.getPropertyValue(property)]);
  });
  const values=sourceNodes.map(node=>node.value);
  const capture=await Promise.race([window.html2canvas(sheet,{width:rect.width,height:rect.height,scale:Math.min(devicePixelRatio,1.5),logging:false,backgroundColor:'#110b19',onclone(doc){
   const clone=doc.getElementById('sh');
   const nodes=[clone,...clone.querySelectorAll('[data-cloth-node]')];
   nodes.forEach(node=>{
    const index=Number(node.getAttribute('data-cloth-node'));
    if(!styles[index])return;
    for(const [property,value] of styles[index])node.style.setProperty(property,value,'important');
    node.style.setProperty('animation','none','important');
    node.style.setProperty('transition','none','important');
    if(values[index]!==undefined)node.value=values[index]||node.getAttribute('placeholder')||'';
   });
   // Masked conic rims are flattened incorrectly by DOM rasterizers.
   clone.querySelectorAll('.portrait-shine,.ticket-rim').forEach(node=>node.style.setProperty('display','none','important'));
   const back=clone.querySelector('.back');
   if(back)back.style.setProperty('white-space','nowrap','important');
   clone.style.setProperty('opacity','1','important');
   clone.scrollTop=sheet.scrollTop;
  }}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('capture timeout')),1500)})]);
  clearTimeout(timeout);if(controller.signal.aborted)return;
  canvas.width=capture.width;canvas.height=capture.height;
  Object.assign(canvas.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',pointerEvents:'none',zIndex:'20'});
  canvas.setAttribute('aria-hidden','true');canvas.dataset.cloth='';
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,VERTEX_SRC],[gl.FRAGMENT_SHADER,FRAGMENT]]){
   const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('cloth shader');gl.useProgram(program);
  const vertices=[],indices=[],cols=64,rows=80;
  for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
   vertices.push(x/cols,y/rows);const i=y*(cols+1)+x;
   if(x<cols&&y<rows)indices.push(i,i+cols+1,i+1,i+1,i+cols+1,i+cols+2);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  const uv=gl.getAttribLocation(program,'a_uv');gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,capture);
  const loc=name=>gl.getUniformLocation(program,name);
  gl.uniform2f(loc('u_dir'),0,-1);gl.uniform1f(loc('u_amp'),.16);gl.uniform1f(loc('u_freq'),2.4);gl.uniform1f(loc('u_tilt'),.35);
  const progress=loc('u_progress');gl.viewport(0,0,canvas.width,canvas.height);gl.enable(gl.DEPTH_TEST);
  function draw(p){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(progress,p);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);}
  draw(0);if(gl.getError()!==gl.NO_ERROR)throw Error('cloth texture');document.body.append(canvas);reveal();revealed=true;
  const start=performance.now();function tick(now){const t=Math.min(1,(now-start)/480);draw(1-Math.pow(1-t,2.2));if(t<1)frame=requestAnimationFrame(tick);else clean();}frame=requestAnimationFrame(tick);
 }catch{if(!controller.signal.aborted){clean();if(!revealed)fallback();}}
}
window.IFMCloth={play,cancel};
})();
