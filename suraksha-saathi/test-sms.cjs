const assert = require('node:assert/strict');
const {port,mlPort}=require('./api/sms.cjs');
const root='http://127.0.0.1:4173';
const route='/api/scam/text';
const post=(url,text)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});

// Handwritten diagnostic examples only. Never included in training or evaluation.
const examples={
  bfsi_scam:[
    'Urgent! Your SBI KYC expires today. Send OTP now to avoid account block.',
    'Your UPI cashback is ready. Enter your UPI PIN to receive Rs 5000.',
    'RBI refund pending. Pay a processing fee of Rs 999 immediately to release funds.'
  ],
  banking_notice:[
    'INR 500 debited from account XX1234 by UPI. Available balance INR 4500.',
    'Your bank statement for April is ready in the mobile banking app.',
    'Your OTP is 123456. Do not share it with anyone, including bank staff.'
  ],
  hinglish_scam:[
    'Aapka KYC expire ho gaya hai. OTP bhejo warna account band ho jayega.',
    'Cashback lene ke liye UPI PIN daalo abhi.',
    'Loan approve ho gaya, pehle processing fee bhejo.'
  ],
  hinglish_notice:[
    'Aapke khate mein Rs 500 jama hue hain.',
    'Apna OTP kisi ko mat batana.'
  ]
};
(async()=>{
  const api='http://127.0.0.1:'+port;
  assert.equal((await fetch(api+'/health')).status,200);
  const python='http://127.0.0.1:'+mlPort+'/predict';
  assert.equal((await post(python,' ')).status,422);
  for(const text of [' ',123,'x'.repeat(4097)])assert.equal((await post(root+route,text)).status,400);
  assert.equal((await fetch(root+route)).status,405);
  const report={};
  for(const [group,messages] of Object.entries(examples)){
    report[group]=[];
    for(const text of messages){
      const results=await Promise.all([python,api+route,root+route].map(async url=>{
        const r=await post(url,text);
        assert.equal(r.status,200);
        return r.json();
      }));
      assert.equal(results[0].label,results[1].label);
      assert.equal(results[0].spam_score,results[1].spam_score);
      assert.deepEqual(results[1],results[2]);
      assert.ok(Array.isArray(results[1].findings));
      assert.equal(results[1].risk,group.endsWith('scam')?'high':'no_match');
      report[group].push({text,...results[0]});
    }
    console.log(group,report[group].map(x=>x.label));
  }
  require('node:fs').writeFileSync('ai/probes.json',JSON.stringify(report,null,2)+'\n');
  const browser=await require('playwright-core').chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1440]){
      const p=await browser.newPage({viewport:{width,height:850}});
      p.setDefaultTimeout(20000);
      await p.route('https://**',r=>r.fulfill({body:''}));
      await p.goto(root+'/#protection');
      await p.fill('#ctext',examples.bfsi_scam[0]);
      await p.click('[data-act=run]');
      await p.waitForSelector('[data-sms="'+report.bfsi_scam[0].label+'"]');
      await p.waitForSelector('.verdict.v-stop');
      await p.waitForSelector('[data-rule=KYC_PRESSURE] a');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      await p.route('**/api/scam/text',r=>r.abort());
      await p.fill('#ctext','hello');
      await p.click('[data-act=run]');
      await p.waitForSelector('[data-sms=unavailable]');
      await p.waitForSelector('.verdict.v-none');
      await p.fill('#ctext','Please share your OTP');await p.click('[data-act=run]');
      await p.waitForSelector('[data-rule=SECRET_REQUEST]');await p.click('mark.f');
      await p.waitForSelector('.why');
      console.log(width,'UI and offline fallback OK');
    }
  }finally{await browser.close()}
})();
