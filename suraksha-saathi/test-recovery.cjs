const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
const p=await b.newPage({viewport:{width:390,height:844}});
p.setDefaultTimeout(14000);
p.on('pageerror',e=>console.log(e.message.slice(0,100)));
await p.goto('http://127.0.0.1:4173/#cases');
await p.click('[data-t=rec]');
const click=a=>p.click('[data-sos='+a+']');
const field=k=>p.locator('[data-sos-key='+k+']').first();
const png=Buffer.from(await p.evaluate(()=>{
 const c=document.createElement('canvas');c.width=900;c.height=510;const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,900,510);g.fillStyle='black';g.font='34px Arial';
 ['TEST ONLY NO REAL PAYMENT','Payment successful','Amount INR 350','Paid to Demo Shop','UTR 456789123456','Date 15/05/2026'].forEach((x,i)=>g.fillText(x,40,65+i*75));return c.toDataURL().split(',')[1];
}),'base64');
await p.setInputFiles('[data-ocr]',{name:'test.png',mimeType:'image/png',buffer:png});
await p.waitForFunction(()=>!document.querySelector('[data-sos=prepare]').disabled);
for(const k of ['amount','to','ref','date'])console.log(k,await field(k).inputValue());
await field('amount').fill('355');await field('description').fill('A caller posing as a bank agent asked me to share my OTP.');
await click('add');await p.locator('[data-sos-key=amount]').last().fill('71');
const resp=p.waitForResponse(r=>r.url().includes('risk/analyze'));
await click('prepare');const res=await resp;assert(!/355|456789|Demo Shop/.test(res.request().postData()));
const data=await res.json();console.log(data.semantic.status,data.semantic.intent,data.semantic.request,data.citations?.map(x=>x.id));
await p.waitForSelector('#draft');const d=await p.inputValue('#draft');assert(d.includes('355')&&d.includes('71'));
const dl=p.waitForEvent('download');await click('download');assert((await dl).suggestedFilename().endsWith('.txt'));
console.log('download, corrections, multiple passed');
await click('clear');await p.route('**/api/risk/analyze',r=>r.abort());
await p.setInputFiles('[data-ocr]',{name:'bad.png',mimeType:'image/png',buffer:Buffer.from('bad')});
await p.getByText(/Unreadable image/).waitFor();
await click('prepare');await p.waitForSelector('#draft');assert(!(await p.inputValue('#draft')).includes('355'));
console.log('missing, unreadable, offline passed');
}finally{await b.close()}
})();
