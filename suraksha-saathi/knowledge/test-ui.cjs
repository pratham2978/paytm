const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
   const p=await b.newPage({viewport:{width:375,height:780}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
   await p.goto('http://127.0.0.1:4173/#protection');
   await p.waitForFunction(()=>typeof Guidance!=='undefined'&&document.querySelector('#official-guidance'));
   const rows=await p.evaluate(async()=>{
     const output=[];
     for(const [name,r] of Object.entries({
       text:{policy:FraudRules.inspect('KYC update required or account will be blocked. Visit https://example.invalid')},
       url:{link:{}},qr:{qr:{payment:true}},payee:{findings:[]},shot:{screenshot:true,proof:{}},ordinary:{policy:FraudRules.inspect('Meet at five today')}
     })){
       const el=document.getElementById('official-guidance');el.replaceChildren();
       await Guidance.show(r,name==='payee');
       if(el.firstChild?.tagName==='DETAILS')el.firstChild.open=true;
       output.push([name,el.querySelectorAll('a').length,el.textContent.includes('unavailable'),document.documentElement.scrollWidth>375]);
     }
     return output;
   });
   if(!process.argv.includes('--offline')){
     await p.fill('#ctext','Please share your bank OTP now');
     await p.click('[data-act=run]');
     await p.waitForSelector('#official-guidance details');
     assert.match(await p.textContent('#official-guidance'),/OTP/);
     await p.click('[data-act=ptab][data-t=payee]');
     await p.fill('#upi','sample@testbank');
     await p.click('[data-act=payee]');
     await p.waitForSelector('#payee-result #official-guidance a');
     assert.match(await p.textContent('#official-guidance'),/payee/i);
   }
   console.log(rows,errors);
   assert.equal(errors.length,0);
   for(const [name,n,unavailable,overflow] of rows){
     assert.equal(overflow,false);
     if(name==='ordinary')assert.equal(n,0);
     else if(process.argv.includes('--offline'))assert(unavailable);
     else assert(n>0,name);
   }
 }finally{await b.close()}
})();

