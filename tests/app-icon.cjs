const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file));
test('Russian installed name and new icon paths are consistent and offline-cached',()=>{
 const manifest=JSON.parse(read('manifest.json')),html=read('index.html').toString(),sw=read('sw.js').toString();
 assert.equal(manifest.name,'МФИ 2027');assert.equal(manifest.short_name,manifest.name);
 assert.equal(manifest.start_url,'./index.html');assert.equal(manifest.scope,'./');
 assert.match(html,/<title>МФИ 2027<\/title>/);
 assert.match(html,/apple-mobile-web-app-title" content="МФИ 2027"/);
 const apple=html.match(/rel="apple-touch-icon" href="([^"]+)"/)[1];
 assert.equal(apple,'assets/icons/mfi-2027-180.png');
 const icons=[...manifest.icons,{src:apple,sizes:'180x180',type:'image/png'}];
 for(const icon of icons){
  assert.match(icon.src,/^assets\/icons\/mfi-2027-/);
  const bytes=read(icon.src),[width,height]=icon.sizes.split('x').map(Number);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),width);assert.equal(bytes.readUInt32BE(20),height);
  assert.equal(bytes[25],2,'Opaque RGB PNG');
  assert.ok(sw.includes("'./"+icon.src+"'"));
 }
 assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='1024x1024'));
 assert.ok(manifest.icons.some(i=>i.purpose==='any'&&i.sizes==='512x512'));
 assert.match(sw,/app-155/);
 assert.match(sw,/icon:new URL\('assets\/icons\/mfi-2027-192\.png'/);
});
