const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root='http://127.0.0.1:4173';
const endpoint=root+'/api/payee/check';
const request=data=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
async function check(id,extra={}){
  const res=await request({id,...extra});
  assert.equal(res.status,200);
  const result=await res.json();
  if(result.syntax==='supported'){
    assert.equal(result.verification,'unavailable');
    assert.equal(result.accountHolder,null);
    assert.ok(!('reports' in result)&&!('score' in result));
  }
  return result;
}
(async()=>{
 const ids=['user.name@ptyes','9999999999@YBL','test_vpa@okaxis','a-1@okicici','brand@ptaxis','test@paytm','ab@ibl','name@okhdfcbank','name@oksbi','shop@ptsbi','shop@pthdfc'];
 for(const id of ids){
   const r=await check(id);assert.ok(r.psp);assert.equal(r.handle,id.split('@')[1].toLowerCase());assert.equal(r.risk,'no_match');
 }
 const invalid=['','hello','x@','@upi','@','a@b@c','a b@ybl','user..name@okaxis','abc@bank.com','abc@123','a?b@ybl','x\u200By@ybl','upi://pay?pa=a@b','name@bank\nabc'];
 for(const id of invalid)assert.equal((await check(id)).syntax,'unsupported',id);
 const unknown=await check('name@unknownbank');
 assert.equal(unknown.psp,null);assert.equal(unknown.risk,'no_match');
 console.log(ids.length,'recognized,',invalid.length,'unsupported, unknown and unavailable identity passed');
 const qrPayload='upi://pay?pa=shop@bank&pn=Shop+One&tn=Lunch';
 const fixtures=[
   ['paytm.support@ybl',{},'BRAND_ROLE'],
   ['amaz0n.refunds@oksbi',{},'LOOKALIKE'],
   ['refund.desk@ybl',{},'REFUND_DESK'],
   ['flipkart@bank',{claimedName:'Amazon'},'BRAND_CONFLICT'],
   ['random@bank',{claimedName:'Paytm Customer Care'},'BRAND_UNCORROBORATED'],
   ['shop@bank',{qrPayload,claimedName:'Shop Two'},'NAME_CONFLICT'],
   ['changed@bank',{qrPayload},'DESTINATION_CONFLICT'],
   ['shop@bank',{expectReceive:true},'RECEIVE_PAYMENT']
 ];
 for(const [id,data,flag] of fixtures)assert.ok((await check(id,data)).findings.some(x=>x.id===flag),flag);
 assert.equal((await check('shop@bank',{qrPayload,claimedName:'Shop One'})).risk,'no_match');
 const scam=await check('shop@bank',{message:'Paytm support: share your OTP immediately'});
 assert.equal(scam.risk,'high');assert.ok(scam.contexts[0].findings.some(f=>f.id==='SECRET_REQUEST'));
 assert.notEqual(scam.contexts[0].label,'unavailable');
 assert.equal((await check('shop@bank',{message:'Dinner payment today'})).risk,'no_match');
 assert.equal((await request({id:[]})).status,400);
 assert.equal((await fetch(endpoint)).status,405);
 console.log('8 risk cases, matching name, 2 messages with ML, 2 request validation checks passed');
 const b=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [390,1440]){
   const p=await b.newPage({viewport:{width,height:850}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('https://**',r=>r.abort());
   await p.goto(root+'/#protection');
   const act=a=>p.click('[data-act="'+a+'"]');
   await p.click('[data-t=payee]');
   await p.fill('#upi','alex@ybl');await act('payee');
   await p.waitForSelector('[data-risk=no_match]');
   assert.match(await p.innerText('#payee-result'),/Identity unverified/);
   await p.fill('#upi','bad');assert.equal(await p.locator('[data-risk]').count(),0);
   await act('payee');await p.getByText(/Unsupported UPI ID/).waitFor();
   await p.fill('#upi','paytm.support@ybl');
   await p.fill('#payContext','Share your OTP');await act('payee');
   await p.waitForSelector('[data-payee-flag=BRAND_ROLE]');await p.waitForSelector('[data-rule=SECRET_REQUEST]');
   await p.click('[data-t=check]');await p.click('[data-t=qr]');await act('sample');await act('run');await act('qr-payee');
   await p.waitForSelector('[data-payee-flag=QR_RECEIVE]');
   await p.fill('#expectedName','Tea Shop');await act('payee');
   await p.waitForSelector('[data-payee-flag=NAME_CONFLICT]');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await p.route('**/api/payee/check',r=>r.abort());await act('payee');
   await p.getByText(/Payee check unavailable/).waitFor();
   assert.equal(await p.locator('[data-risk]').count(),0);
   assert.deepEqual(errors,[]);
   console.log(width,'UI, QR handoff, stale result clearing, API outage passed');
  }
 }finally{await b.close()}
})();
