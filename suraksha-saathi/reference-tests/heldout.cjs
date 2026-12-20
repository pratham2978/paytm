const {session}=require('./sources.cjs');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {parse}=require('../proof.js');
assert.equal(parse('Successful'),null);
assert.equal(parse('Login successful\nTransaction ID 123456'),null);
assert.equal(parse('Payment of INR 400 to Sample Shop\nwas successful').fields.recipient[0],'Sample Shop');
assert.equal(parse('Payment successful\nAmount:\n350.50').fields.amount[0],'350.50');
assert.ok(parse('Payment successful\n31 Feb 2026').issues.length);
assert.equal(parse('Payment successful\nMay 10, 2026\n10-05-2026').issues.length,0);
assert.ok(parse('Payment successful\n10 May 2026\n12 May 2026').issues.length);
assert.ok(parse('{"txnId":"ABC123456","responseCode":"00","Status":"FAILURE"}').issues.length);

// Each edited fixture is processed before its control. Only encoded pixels enter the detector.
async function fixture({kind,edited}){
 const canvas=document.createElement('canvas');canvas.width=760;canvas.height=570;
 const g=canvas.getContext('2d'),dark=kind==='dark',faded=kind==='faded';
 const bg=dark?'#182230':faded?'#eeeeee':'white',fg=dark?'white':faded?'#acacac':'#152b44';
 g.fillStyle=bg;g.fillRect(0,0,760,570);
 g.font='bold 24px Arial';g.fillStyle=fg;g.fillText('SYNTHETIC SAMPLE / NO PAYMENT',32,52);
 g.font=kind==='resized'?'32px Georgia':'32px Arial';
 const lines=['Transfer completed','Recipient: Sample Market','Total INR 413.50','Transaction ID SAMPLE42345','24 June 2026     15:03'];
 lines.forEach((line,i)=>g.fillText(line,32,130+78*i));
 const x=Math.floor(32+g.measureText('Total INR ').width);
 if(kind==='badge'){
   g.fillStyle='#dadada';g.fillRect(365,93,160,48);
   g.fillStyle=fg;g.fillText('Sample',378,130);
 }
 if(edited){
   const subtle=kind==='faded'||kind==='badge';
   g.fillStyle=subtle?bg:dark?'#535967':'#dbdbdb';g.fillRect(x-2,246,196,63);
   g.fillStyle=fg;
   if(!subtle)g.font='bold 47px Arial';
   g.fillText('516.80',x+4,subtle?286:301);
 }
 const out=document.createElement('canvas'),scale=kind==='resized'?.56:1;
 out.width=760*scale;out.height=570*scale;
 out.getContext('2d').drawImage(canvas,0,0,out.width,out.height);
 return {pixels:out.toDataURL(kind==='compressed'?'image/jpeg':'image/png',.36),box:[(x-2)/760,246/570,196/760,63/570]};
}
async function detect(pixels){
 const file=await (await fetch(pixels)).blob();
 const img=new Image();img.src=pixels;await img.decode();
 const {canvas}=Screenshot.prepare(img);
 const data=await Screenshot.ocr(canvas);
 const proof=PaymentProof.parse(data.text.trim().slice(0,4096));
 if(!proof||data.confidence<20)return {claim:false,alert:false,regions:[]};
 proof.visual=await PaymentProof.inspect(file,data,canvas.width,canvas.height);
 if(!proof.visual)throw Error('OpenCV unavailable');
 return {claim:true,alert:PaymentProof.suspect(proof),regions:proof.visual.regions,missing:proof.missing,amount:proof.fields.amount};
}
session(async p=>{
 const results=[];
 for(const edited of [true,false])for(const kind of ['plain','compressed','resized','dark','badge','faded']){
   const {pixels,box:[x,y,w,h]}=await p.evaluate(fixture,{kind,edited});
   const result=await p.evaluate(detect,pixels);
   const iou=Math.max(0,...result.regions.map(r=>{
     const a=r.x/100,b=r.y/100,c=r.w/100,d=r.h/100;
     const intersection=Math.max(0,Math.min(x+w,a+c)-Math.max(x,a))*Math.max(0,Math.min(y+h,b+d)-Math.max(y,b));
     return intersection/(w*h+c*d-intersection);
   }));
   results.push({kind,edited,...result,iou});
   console.log(kind,edited,result.claim,result.alert,iou.toFixed(2),result.amount);
 }
 fs.writeFileSync(__dirname+'/heldout.json',JSON.stringify(results,null,2)+'\n');
});
