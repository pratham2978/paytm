const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const policy=require('./recovery.js'),groq=require('./api/groq.cjs');
const sample='I received a phone call from a person claiming to be a bank representative. The caller asked me to update my account details through a link sent by text message. I did not share my OTP or PIN. I then contacted my bank to report the suspicious call.';
(async()=>{
 const message=policy.protect(sample+' Someone@example.test 9876543210 1234-5678-9012 abc@upi https://example.test');
 assert(!/example|\d|@|abc/.test(message));
 for(const symbol of '#$@^*`’~|!')assert(!policy.sufficient(sample+symbol));
 assert(!policy.grounded(sample+' I paid money.',message));
 const result=await groq.analyze({kind:'recovery',message,signals:[],passages:[]},async(_,options)=>{
   assert(JSON.parse(options.body).response_format.json_schema.schema.required.includes('portal'));
   return {ok:false,status:429};
 },'fixture');
 assert.equal(result.httpStatus,429);
 assert(policy.protect("I didn't share").includes("did not"));
 const rewrite=sample.replace('phone','telephone').replace('person','individual').replace('share','disclose');
 const fixture=async portal=>groq.analyze({kind:'recovery',message:policy.protect(sample),signals:[],passages:[]},async()=>({
   ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({
     intent:'unclear',role:'none',quote:'',citation:'',request:'review',portal
   })}}]})
 }),'fixture');
 assert.equal((await fixture(rewrite)).portal,rewrite);
 for(const bad of [sample,rewrite.replace('not ',''),rewrite+'!',rewrite+' I transferred money.','too short'])
   assert.equal((await fixture(bad)).portal,undefined);
 console.log('Controlled rewrite checks passed');
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},permissions:['clipboard-read','clipboard-write']});
 p.setDefaultTimeout(8000);
 await p.route('https://**',r=>r.abort());
 let payload;
 await p.route('**/api/risk/analyze',r=>{
   payload=r.request().postData();
   return r.fulfill({json:{semantic:result,citations:[]}});
 });
 await p.goto('http://127.0.0.1:4173/#cases');await p.click('[data-t=rec]');
 const prepare=async()=>{await p.click('[data-sos=prepare]');await p.waitForSelector('#draft')};
 await p.fill('[data-sos-key=description]','Short');await prepare();
 const copy=p.locator('[data-sos=copy]');
 assert(await copy.isDisabled());assert(await p.isVisible('a[href="tel:1930"]'));
 await p.click('[data-sos=clear]');
 for(const [k,v] of Object.entries({amount:'101',date:'20/06/2026',time:'09:21',ref:'123456789012',provider:'Demo Bank',description:sample}))
   await p.fill('[data-sos-key='+k+']',v);
 await p.fill('[data-meta=day]','2026-06-20');await p.fill('[data-meta=clock]','09:21');
 await p.check('[data-meta=id]');await p.check('[data-meta=evidence]');
 await p.click('#sos summary');await p.fill('[data-meta=account]','999999998877');
 const file=n=>({name:'example.jpg',mimeType:'image/jpeg',buffer:Buffer.alloc(n)});
 await p.setInputFiles('[data-size=photo]',file(5242881));assert.match(await p.innerText('#photo-status'),/5 MB/);
 await p.setInputFiles('[data-size=evidence]',[file(20),file(10485761)]);assert.match(await p.innerText('#file-status'),/10 MB/);
 await p.setInputFiles('[data-size=evidence]',file(10485760));
 await prepare();
 assert(!/Demo|123456|99999/.test(payload));
 assert.equal(await p.inputValue('#portal-description'),sample);
 assert(!(await p.innerText('#sos-ready')).includes('Missing'));
 await p.fill('#portal-description',sample+'!');assert(await copy.isDisabled());
 await p.fill('#portal-description',sample);await copy.click();
 assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),sample);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=390));
 console.log('Portal checks, privacy, 429 fallback, limits, mobile and copy passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
