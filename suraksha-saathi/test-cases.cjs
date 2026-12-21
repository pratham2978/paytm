const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
 const p=await b.newPage({viewport:{width:390,height:850}});p.setDefaultTimeout(16000);await p.route('https://**',r=>r.abort());
 p.on('pageerror',e=>console.log(e.message.slice(0,100)));
 await p.goto('http://127.0.0.1:4173/#cases');
 const click=s=>p.locator(s).click();
 await click('[role=tab][data-t=rec]');
 await p.fill('[data-sos-key=amount]','-1');await click('[data-sos=prepare]');
 assert.equal(await p.locator('#draft').count(),0);
 await p.fill('[data-sos-key=amount]','100');
 await p.fill('[data-sos-key=notes]','RAW_TEST_ONLY');
 await p.fill('[data-sos-key=description]','A stranger asked me to share my OTP');
 const res=p.waitForResponse(r=>r.url().includes('risk/analyze'));
 await click('[data-sos=prepare]');
 const a=await (await res).json();console.log(a.semantic.status,a.retrieval);
 await p.fill('#draft',(await p.inputValue('#draft'))+' edited draft');
 await click('[data-sos=save]');
 assert(!(await p.inputValue('#case-draft')).includes('RAW_TEST_ONLY'));
 await p.fill('#case-title','test incident');await p.fill('#case-ref','TEST-REF');
 await p.selectOption('#case-status','1');await p.fill('#case-note','follow up tomorrow');
 await click('[data-step="0"]');await click('[data-case=update]');
 await p.getByText(/follow up tomorrow/).waitFor();
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=390));
 await p.reload();await click('[data-t=mine]');await click('[data-open-case]');
 assert.equal(await p.inputValue('#case-ref'),'TEST-REF');
 const dl=p.waitForEvent('download');await click('[data-case=export]');
 const text=require('fs').readFileSync(await (await dl).path(),'utf8');
 for(const s of ['edited draft','TEST-REF','follow up tomorrow'])assert(text.includes(s));
 console.log('edit, progress, reload and export passed');
 p.on('dialog',d=>d.accept());await click('[data-case=delete]');await p.getByText('No saved incidents').waitFor();
 await p.reload();await click('[data-t=mine]');await p.getByText('No saved incidents').waitFor();
 await p.route('**/api/risk/analyze',r=>r.abort());await click('[role=tab][data-t=rec]');await click('[data-sos=prepare]');await click('[data-sos=save]');await p.waitForSelector('#case-editor');
 console.log('deletion, outage and missing details passed');
}finally{await b.close()}
})();



