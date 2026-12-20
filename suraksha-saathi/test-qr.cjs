const assert=require('node:assert/strict');
const QR=require('./qr-tools/node_modules/qrcode');
const {chromium}=require('playwright-core');
const {parse}=require('./qr-payload');
const valid='upi://pay?pa=shop@bank&pn=Tea%20Shop&am=100.50&cu=INR&tn=Order%2012';
const base='upi://pay?pa=test@upi&pn=Store';
const checks=[
 [valid,[]],[base,[]],['UPI://PAY?pa=store@bank&pn=Tea+Shop',[]],
 ['upi://pay?pn=NoID',['INVALID']],['upi://pay?pa=bad&am=-10',['INVALID','AMOUNT']],
 [base+'&am=1&am=2',['DUPLICATE']],[base+'&PA=other@bank',['DUPLICATE']],
 [base+'&cu=USD',['CURRENCY']],[base+'&tn=%XX',['INVALID']],
 [base+'&tn=Scan+to+receive+cashback',['RECEIVE']],[base+'&redirect=https%3A%2F%2Fexample.org',['LINK','UNKNOWN']],
 [base+'&am=2.333',['AMOUNT']],[base+'&tn=%E2%80%AEabc',['HIDDEN']],
 ['https://example.org',['LINK']],['hello world',[]],['upi://collect?pa=x@upi',['INVALID']],
 [base+'&tn=https%253A%252F%252Fexample.org',['NESTED']],
 [base+'&am=1&mam=100',['MINIMUM']]];
for(const [raw,expected] of checks){
 const flags=parse(raw).flags.map(f=>f.id);
 if(!expected.length)assert.deepEqual(flags,[]);
 for(const id of expected)assert.ok(flags.includes(id),raw+' '+id);
}
console.log(checks.length,'parser checks passed');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
const p=await b.newPage({viewport:{width:390,height:844}});
p.setDefaultTimeout(15000);
const errors=[],outbound=[],requests=[];
p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if(u.hostname==='127.0.0.1'){
   if(u.pathname==='/api/scam/text')requests.push(r.request().postDataJSON().text);
   return r.continue();
 }
 if(!u.hostname.startsWith('fonts.'))outbound.push(u.hostname);
 return r.abort();
});
await p.goto('http://127.0.0.1:4173/#protection');
const click=a=>p.click('[data-act="'+a+'"]');
await p.click('[data-t=qr]');
async function upload(content,expected){
 const buffer=Buffer.isBuffer(content)?content:await QR.toBuffer(content,{width:460});
 await p.setInputFiles('#file',{name:'test.png',mimeType:'image/png',buffer});
 await p.waitForSelector('.thumbs img');await click('run');
 await p.waitForSelector(expected);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),await p.evaluate(()=>innerWidth));
}
await upload(valid,'#qr-result .v-none');
const details=await p.innerText('#qr-result');
for(const field of ['Tea Shop','100.50','INR','shop@bank','Order 12','not been verified'])assert.ok(details.includes(field));
assert.equal(requests.at(-1),'Tea Shop — Order 12');
await p.check('#qr-receive');
await p.waitForSelector('[data-qr-flag=UNEXPECTED]');
await p.uncheck('#qr-receive');
await p.waitForSelector('#qr-result .v-none');
await upload('upi://pay?pa=bad&am=-1','[data-qr-flag=INVALID]');
await upload('https://example.org/never-open','[data-qr-flag=LINK]');
assert.equal(await p.locator('#qr-result a').count(),0);
await upload('Hello team, meeting today','#qr-result .v-none');
await upload(base+'&tn=Share+your+OTP','[data-rule=SECRET_REQUEST]');
await p.waitForSelector('[data-sms]:not([data-sms=unavailable])');
await upload('<img src="https://example.org/bad">','[data-qr-flag=LINK]');
assert.equal(await p.locator('#qr-result img').count(),0);
await upload(Buffer.from('not an image'),'.err');
const blurred=await p.evaluate(async()=>{
 const canvas=document.createElement('canvas');canvas.width=canvas.height=400;
 const ctx=canvas.getContext('2d');const img=new Image();img.src='/qr-sample.png';await img.decode();
 ctx.filter='blur(24px)';ctx.drawImage(img,0,0,400,400);return canvas.toDataURL().split(',')[1];
});
await upload(Buffer.from(blurred,'base64'),'.err');
assert.match(await p.innerText('.err'),/No readable/);
const damaged=await p.evaluate(async()=>{
 const c=document.createElement('canvas');c.width=c.height=420;
 const ctx=c.getContext('2d'),img=new Image();img.src='/qr-sample.png';await img.decode();
 ctx.drawImage(img,0,0);ctx.fillStyle='white';ctx.fillRect(0,0,420,280);
 return c.toDataURL().split(',')[1];
});
await upload(Buffer.from(damaged,'base64'),'.err');
assert.match(await p.innerText('.err'),/No readable/);
console.log('Mobile QR image checks passed');
await p.setViewportSize({width:1440,height:900});
await click('sample');await click('run');await p.waitForSelector('[data-qr-flag=RECEIVE]');
await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}});
await click('camera');await p.getByText(/Camera permission denied/).waitFor();
await p.evaluate(()=>{
 navigator.mediaDevices.getUserMedia=async()=>{
   const c=document.createElement('canvas');c.width=c.height=420;
   const ctx=c.getContext('2d'),img=new Image();img.src='/qr-sample.png';await img.decode();
   window.testStream=c.captureStream(10);window.paint=setInterval(()=>ctx.drawImage(img,0,0),90);
   return window.testStream;
 };
});
await click('camera');await p.waitForSelector('[data-qr-flag=RECEIVE]');
assert.equal(await p.evaluate(()=>{clearInterval(window.paint);return window.testStream.active}),false);
assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
console.log('Sample, denied camera, simulated camera decode and track shutdown passed. No external QR navigation.');
}finally{await b.close()}
})();
