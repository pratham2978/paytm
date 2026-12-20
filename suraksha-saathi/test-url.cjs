const assert=require('node:assert/strict');
const {local,analyze,extract}=require('./api/url.cjs');
const {createSources}=require('./api/url-sources.cjs');
const {chromium}=require('playwright-core');
const QR=require('./qr-tools/node_modules/qrcode');
const good=['paytm.com','https://business.paytm.com/docs','https://www.npci.org.in','https://www.rbi.org.in/','https://support.google.com/pay','https://example.com?hello=world','https://shop.example.co.in/','https://bank.sbi'];
const bad=['','not a url','javascript:alert(1)','file:///tmp/x','data:text/plain,abc','http://','http:///example.org','http://exa mple.org','https://bad..test','https://.test','https://-bad.com','//localhost','https://example.org:100000','https://example.org/%xx','https://[invalid]','ftp://example.org','http://a\\b.com'];
const warn=[
 ['https://paytm.com.attacker.test/','FALSE_SUBDOMAIN'],
 ['https://www.paytmm.test','TYPO'],['https://paymt.test','TYPO'],
 ['https://paytm-kyc-update.test','BRAND_LURE'],['https://paytm.com@evil.test','USERINFO'],
 ['https://рауtm.test','HOMOGRAPH'],['https://pаytm.test','MIXED_SCRIPT'],
 ['https://p4ytm.test','LOOKALIKE'],['https://%70aytm.com','OBFUSCATION'],
 ['https://example.org/%252f%252f','OBFUSCATION'],
 ['https://example.org/?next=https%3A%2F%2Fexample.net','REDIRECT_PARAM'],
 ['https://127.0.0.1','IP_HOST'],['http://169.254.169.254','IP_HOST'],['https://[::1]','IP_HOST'],
 ['https://0x7f000001','IP_HOST'],['https://example.com:8443','PORT'],['http://example.org','HTTP']
];
for(const s of good)assert.deepEqual(local(s).findings,[],s);
for(const s of bad)assert.equal(local(s).valid,false,s);
for(const [s,id] of warn)assert.ok(local(s).findings.some(f=>f.id===id),s);
assert.deepEqual(extract('Visit hxxps://paytm[.]com.test or shop.example.in, not name@bank.in.'),['https://paytm.com.test','shop.example.in']);
console.log('Local checks',good.length,'ordinary,',bad.length,'malformed,',warn.length,'warnings and message extraction');
(async()=>{
 const calls=[];
 // Synthetic provider responses, only in this test.
 const fake=createSources(async url=>{
   calls.push(url);
   if(url.startsWith('https://hole.cert.pl/'))return Array.from({length:120},(_,i)=>'listed'+i+'.test').join('\n');
   return JSON.stringify({ldhName:'example.com',objectClassName:'domain',events:[{eventAction:'registration',eventDate:new Date(Date.now()-86400000).toISOString()}]});
 });
 for(const s of ['https://[::1]','http://127.1','http://169.254.169.254','https://2130706433','https://[::ffff:127.0.0.1]','ftp://outside.com'])await analyze(s,fake);
 assert.equal(calls.length,0);
 const evidence=await analyze('https://user:pass@secret.example.com:8080/path?token=private#frag',fake);
 assert.deepEqual(calls.sort(),['https://hole.cert.pl/domains/v2/domains.txt','https://rdap.verisign.com/com/v1/domain/example.com']);
 assert.ok(!/private|pass|frag|token|path/.test(JSON.stringify(evidence)));
 const recent=await analyze('https://example.com',fake);
 assert.equal(recent.recent,true);assert.equal(recent.risk,'no_match');
 const listed=await analyze('https://listed1.test',fake);
 assert.equal(listed.intel.status,'listed');assert.equal(listed.risk,'high');
 assert.equal((await analyze('https://notlisted1.test',fake)).intel.status,'not_listed');
 const down=createSources(async()=>{throw Error('simulated outage')});
 const degraded=await analyze('https://paytm.com.example.org',down);
 assert.equal(degraded.risk,'high');assert.equal(degraded.intel.status,'unavailable');assert.equal(degraded.rdap.status,'unavailable');
 console.log('Provider isolation, age policy, simulated list hit/miss and outage passed');
 const root='http://127.0.0.1:4173';
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [390,1440]){
   const p=await browser.newPage({viewport:{width,height:840}});
   const errors=[],external=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(20000);
   await p.route('**/*',r=>{
    const host=new URL(r.request().url()).hostname;
    if(host==='127.0.0.1')return r.continue();
    if(!host.startsWith('fonts.'))external.push(host);
    return r.abort();
   });
   await p.goto(root+'/#protection');
   const tab=t=>p.click('[data-t='+t+']');
   const run=async text=>{await p.fill('#ctext',text);await p.click('[data-act=run]')};
   await tab('link');await run('paytm.com');await p.waitForSelector('[data-link-check]');
   assert.match(await p.innerText('[data-link-check]'),/RDAP/);
   await run('not a url');await p.waitForSelector('.err');
   await run('https://рауtm.test/login');await p.waitForSelector('[data-link-flag=HOMOGRAPH]');
   await tab('msg');await run('Visit https://paytm.com.evil.test for details.');
   await p.waitForSelector('[data-link-flag=FALSE_SUBDOMAIN]');
   await tab('qr');
   for(const raw of ['https://paytm.com.evil.test','upi://pay?pa=a@bank&pn=shop&url=https%3A%2F%2Fpaytm.com.evil.test']){
    await p.setInputFiles('#file',{name:'qr.png',mimeType:'image/png',buffer:await QR.toBuffer(raw,{width:460})});
    await p.waitForSelector('.thumbs img');await p.click('[data-act=run]');
    await p.waitForSelector('#qr-result [data-link-flag=FALSE_SUBDOMAIN]');
   }
   assert.equal(await p.locator('[data-link-check] a').count(),0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await tab('link');await p.route('**/api/scam/url',r=>r.abort());await run('example.org');await p.waitForSelector('.err');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(width,'link, message, both QR flows, local API failure and no external navigation passed');
  }
 }finally{await browser.close()}
})();
