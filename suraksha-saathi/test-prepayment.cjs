const assert=require('node:assert/strict');
const catalog=require('./knowledge/chunks.json');
const endpoint='http://127.0.0.1:4173/api/payee/check';
const call=body=>fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:'sample@ybl',prepayment:true,...body})});
(async()=>{
 for(const amount of ['0','-12','1.005','1e5',123])assert.equal((await call({amount})).status,400);
 const qrPayload='upi://pay?pa=sample@ybl&pn=Tea%20Shop&am=45.00&cu=INR';
 for(const [name,input,expected] of [
  ['ordinary',{amount:'45.00',message:'Lunch with friends, splitting the bill at the cafe.'},'no_match'],
  ['cashback',{language:'hg',amount:'100',message:'Pay now to receive cashback. Enter your UPI PIN.',expectReceive:true},'high'],
  ['advance fee',{language:'hi',message:'Pay a processing fee first to release your loan.'},'high'],
  ['ambiguous',{id:'counter@unknown',claimedName:'Paytm'},'review'],
  ['QR mismatch',{amount:'450',qrPayload},'high'],
  ['QR exact',{amount:'45',qrPayload},'no_match']
 ]){
   const res=await call(input);assert.equal(res.status,200);
   const r=await res.json(),a=r.assessment;
   console.log(name,r.risk,a.semantic.status,a.citations.map(c=>c.id),a.signals.map(s=>s.id));
   assert.equal(r.verification,'unavailable');assert.equal(r.accountHolder,null);
   assert(a.citations.length&&a.citations.every(c=>catalog.some(v=>v.id===c.id&&v.excerpt===c.excerpt&&v.url===c.url)));
   assert.equal(r.risk,expected);
   assert.equal(a.language,input.language||'en');
   assert(a.actions.length>0);
 }
})();
