const assert=require('node:assert/strict');
const {parse}=require('./proof.js');
const {chromium}=require('playwright-core');
const base=['Payment successful','Paid to Tea Shop','Amount INR 2500.00','Date 14/02/2026','Time 10:45 AM','UPI Ref 123456789012'];
const clean=parse(base.join('\n'));
assert.equal(clean.missing.length+clean.issues.length,0);
assert.equal(parse('Bank alert: do not share your OTP'),null);
assert.ok(parse('Payment pending').missing.length>=4);
assert.ok(parse('Payment failed\nAmount INR 320').issues.length);
assert.ok(parse('भुगतान सफल\nराशि 500').fields.status.length);
const conflict=parse([...base,'Payment failed','Amount INR 300','UPI Ref ABC','Time 27:80','Date 31/02/2026','Paid to Other Person'].join('\n'));
assert.ok(conflict.issues.length>=7);
assert.equal(parse('Payment successful\nTransaction ID ABCDE1234').issues.length,0);
assert.equal(parse(base.join('\n'),{fields:new Map([['am','60'],['pn','Elsewhere']])}).issues.length,2);
console.log('8 parser scenarios passed');
// A synthetic software tag on our own JPEG tests metadata handling independently
// from image evidence. The tag alone must never change the assessment.
function withTestMetadata(jpeg){
 const tag=Buffer.from('Test renderer\0');
 const block=Buffer.alloc(36);
 block.writeUInt16BE(0xffe1,0);
 block.writeUInt16BE(34+tag.length,2);
 block.write('Exif\0\0II',4);
 block.writeUInt16LE(42,12);
 block.writeUInt32LE(8,14);
 block.writeUInt16LE(1,18);
 block.writeUInt16LE(305,20);
 block.writeUInt16LE(2,22);
 block.writeUInt32LE(tag.length,24);
 block.writeUInt32LE(26,28);
 return Buffer.concat([jpeg.subarray(0,2),block,tag,jpeg.subarray(2)]);
}
(async()=>{
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(65000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  if(new URL(r.request().url()).hostname!=='127.0.0.1')return r.abort();
  if(r.request().method()==='POST'&&!r.request().headers()['content-type'].includes('application/json'))errors.push('image upload');
  return r.continue();
 });
 await p.goto('http://127.0.0.1:4173/#protection');await p.click('[data-t=shot]');
 const fixture=async(kind)=>Buffer.from(await p.evaluate(({kind,base})=>{
   const c=document.createElement('canvas');c.width=850;c.height=660;
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,850,660);
   ctx.fillStyle='#1c3451';ctx.font='30px Arial';ctx.fillText('TEST FIXTURE - NO REAL PAYMENT',35,60);
   ctx.font='36px Arial';
   const lines=kind==='incomplete'?base.slice(0,3):kind==='conflict'?[...base.slice(0,5),'UPI Ref 123','Payment failed']:base;
   lines.forEach((s,i)=>ctx.fillText(s,35,135+i*74));
   if(kind==='edited'){
     const x=35+ctx.measureText('Amount INR ').width;
     ctx.fillStyle='#d7d7d7';ctx.fillRect(x-3,231,243,70);
     ctx.fillStyle='#181818';ctx.font='bold 52px Arial';ctx.fillText('8900.00',x+5,294);
   }
   return c.toDataURL(kind==='compressed'?'image/jpeg':'image/png',0.28).split(',')[1];
 },{kind,base}),'base64');
 let first;
 for(const name of ['control','edited','compressed','incomplete','conflict','duplicate','reload']){
   if(name==='incomplete')await p.setViewportSize({width:1440,height:900});
   if(name==='reload'){
     await p.reload();await p.click('[data-t=shot]');
   }
   const buffer=['duplicate','reload'].includes(name)?first:await fixture(name);
   if(!first)first=buffer;
   const jpeg=name==='compressed';
   await p.setInputFiles('#file',{name:jpeg?'fixture.jpg':'fixture.png',mimeType:jpeg?'image/jpeg':'image/png',buffer:jpeg?withTestMetadata(buffer):buffer});
   await p.waitForSelector('.thumbs img');await p.click('[data-act=run]');
   await p.waitForSelector('#shot-result,.err');
   const report=await p.evaluate(()=>{
     const proof=document.querySelector('[data-receipt]');
     return {title:proof?.querySelector('p')?.innerText,regions:proof?.querySelectorAll('[data-region]').length,
     duplicate:!!proof?.querySelector('[data-repeat]'),issues:proof?.querySelectorAll('[data-proof-issue]').length,
     details:proof?.innerText,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   const {details,...summary}=report;
   console.log(name,summary);
   if(!details||details.includes('Image checks unavailable')){console.log(details);throw Error('Proof analysis unavailable')}
   assert.equal(report.overflow,0);
   if(name==='control')assert.match(details,/Inconclusive/);
   if(name==='compressed'){
     assert.match(details,/8-pixel boundary/);assert.match(details,/Software tag present/);
     assert.equal(report.title,'Inconclusive');
   }
   if(name==='edited'){
     assert.ok(report.regions>0);
     assert.match(details,/Suspected manipulation/);
   }
   if(name==='incomplete')assert.match(details,/Incomplete evidence/);
   if(name==='conflict')assert.ok(report.issues>=2);
   if(name==='duplicate')assert.ok(report.duplicate);
   if(name==='reload')assert.equal(report.duplicate,false);
   await p.click('[data-act=reset]');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
})();
