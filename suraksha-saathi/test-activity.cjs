const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
 const p=await b.newPage({viewport:{width:390,height:844}});
 const errors=[];p.on('pageerror',e=>errors.push(e.name));p.on('dialog',d=>d.accept());
 await p.route('https://**',r=>r.abort());
 const base='http://127.0.0.1:4173/';
 for(const f of ['ai/.env','api/.env','setup-info.txt','.env','api/groq.cjs'])assert.equal((await p.request.get(base+f)).status(),404);
 await p.goto(base+'#protection');
 const act=a=>p.click('[data-act="'+a+'"]'),tab=a=>p.click('[role=tab][data-t="'+a+'"]');
 const count=n=>p.waitForFunction(n=>S.act.length===n,n);
 await count(0);
 await p.fill('#ctext','PrivateFixture123 share your OTP immediately');await act('run');await count(1);
 await p.waitForSelector('#official-guidance details');
 await tab('link');await p.fill('#ctext','https://paytm.com.example.test');await act('run');await count(2);
 await tab('qr');await act('sample');await p.waitForFunction(()=>S.ck.file);await act('run');await count(3);
 await tab('shot');await act('sample');await p.waitForFunction(()=>S.ck.file);await act('run');await count(4);
 await tab('payee');await p.fill('#upi','sampletest@ybl');await act('payee');await count(5);
 await p.evaluate(()=>go('cases','act'));
 await p.waitForSelector('#activity-type');
 await p.waitForFunction(async()=> (await localCaseStore('activity:').list()).length===5);
 const snapshot=await p.evaluate(async()=>{
 const data=await localCaseStore('activity:').list();
 const db=await new Promise(ok=>{const r=indexedDB.open('saathi-recovery');r.onsuccess=()=>ok(r.result)});
 const rows=await new Promise(ok=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>ok(r.result)});
 return {kinds:data.map(x=>x.kind).sort(),private:/PrivateFixture|sampletest|example\.test|@ybl/.test(JSON.stringify(data)),encrypted:rows.every(x=>x instanceof CryptoKey?!x.extractable:x.data instanceof ArrayBuffer)};
 });
 console.log(snapshot);assert(snapshot.encrypted&&!snapshot.private);assert.deepEqual(snapshot.kinds,['payee','qr','screenshot','text','url']);
 await p.reload();await count(5);
 for(const [width,l,theme] of [[390,'hi','dark'],[1440,'hg','light'],[390,'en','light']]){
   await p.setViewportSize({width,height:844});await p.selectOption('#theme',theme);await p.selectOption('#lang',l);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await p.selectOption('#activity-type','text');assert.equal(await p.locator('[data-delete-check]').count(),1);
 await p.selectOption('#activity-risk','high');
 await p.click('details summary');await p.click('[data-delete-check]');await count(4);
 await p.waitForFunction(async()=> (await localCaseStore('activity:').list()).length===4);
 await p.goto(base+'#overview');await p.getByText('4 checks run').waitFor();
 await p.reload();await count(4);
 await p.route('**/api/**',r=>r.abort());await p.goto(base+'#protection');
 await p.fill('#ctext','Share your OTP');await act('run');await count(5);
 await p.waitForFunction(()=>S.act[0].limits.includes('COMBINED_CHECK_UNAVAILABLE'));
 assert.deepEqual(errors,[]);console.log('Navigation, privacy, themes, languages, deletion, totals and outage passed');
}finally{await b.close()}
})();
