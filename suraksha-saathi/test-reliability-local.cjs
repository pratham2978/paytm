// RFC 2606 / https://www.iana.org/domains/root/db/test
// In-memory fixture only. No real blacklist claim or external requests.
const assert=require('node:assert/strict');
const {createSources}=require('./api/url-sources.cjs');
const {analyze}=require('./api/url.cjs');
const groq=require('./api/groq.cjs');
(async()=>{
 const sources=createSources(async url=>{
   assert.equal(url,'https://hole.cert.pl/domains/v2/domains.txt');
   return Array.from({length:120},(_,i)=>'listed'+i+'.test').join('\n');
 });
 for(const [host,expected] of [['listed1.test','listed'],['LISTED1.test','listed'],['notlisted1.test','not_listed'],['sub.listed1.test','not_listed'],['listed1.test.example.test','not_listed']]){
   const r=await analyze('https://'+host+'/path?private=ignored',sources);
   assert.equal(r.intel.status,expected);if(expected==='listed')assert.equal(r.risk,'high');
 }
 const outage=await analyze('https://listed1.test',createSources(async()=>{throw Error()}));
 assert.equal(outage.intel.status,'unavailable');
 console.log('6 safe threat-list checks passed');
 const input={kind:'text',message:'Share OTP',signals:[],passages:[{id:'CERT-otp',excerpt:'Never share OTP'}]};
 const good={intent:'credential_request',role:'bank',quote:'E1',citation:'C1'};
 for(const [first,next,expected,count] of [['{',good,'ok',2],['{','{','unavailable_or_invalid',2],[{...good,quote:'E9'},good,'unavailable_or_invalid',1],[{...good,citation:'C2'},good,'unavailable_or_invalid',1],[{...good,intent:'investment_lure'},good,'ok',2]]){
   let calls=0;
   const r=await groq.analyze(input,async()=>{const a=calls++?next:first;return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:typeof a==='string'?a:JSON.stringify(a)}}],usage:{total_tokens:23}})}},'fixture');
   assert.equal(r.status,expected);assert.equal(calls,count);assert.equal(r.tokens,23*count);
 }
 console.log('5 retry, rejection and accounting checks passed');
})();
