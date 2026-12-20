const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const QR=require('./qr-tools/node_modules/qrcode');
const tests=[
 ['Bank SMS',['Bank Alert','KYC expires today. Share your OTP','or your account will be blocked.','Visit https://paytm.com.evil.test'],['SECRET_REQUEST','FALSE_SUBDOMAIN']],
 ['WhatsApp',['WhatsApp','Refund support','Send your OTP now.','Call +91 98765 43210','UPI ID: paytm.support@ybl'],['SECRET_REQUEST','98765','paytm.support@ybl']],
 ['Receipt',['Payment successful','INR 2,500.00','Paid to Tea Shop','Transaction ID 123456789'],['Payment claim','2,500']],
 ['Genuine',['Bank Alert','INR 500 debited from your account.','Never share your OTP with anyone.'],['v-none','500']],
 ['Hindi',['बैंक संदेश','अपना ओटीपी भेजें','खाता बंद हो जाएगा'],['ओटीपी','SECRET_REQUEST']],
 ['Mixed',['Account Alert','अपना ओटीपी भेजें','Share your OTP now'],['ओटीपी','SECRET_REQUEST']],
 ['QR',['Scan this code','UPI: other@bank'],['Embedded QR','refund.desk@ybl','v-stop','Different payment addresses']],
 ['Blur',['Very blurred message'],['unreadable']],
 ['Blank',[],['unreadable']]
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844}});
  p.setDefaultTimeout(70000);
  const errors=[];let failed=0;
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.hostname!=='127.0.0.1'){
      if(!u.hostname.startsWith('fonts.'))errors.push('External OCR resource');
      return r.abort();
    }
    if(r.request().method()==='POST'&&(!r.request().headers()['content-type']?.includes('application/json')||/data:image/.test(r.request().postData())))errors.push('image upload');
    return r.continue();
  });
  await p.goto('http://127.0.0.1:4173/#protection');
  await p.click('[data-t=shot]');
  const sampleQR=await QR.toDataURL('upi://pay?pa=refund.desk@ybl&pn=Refund%20Desk&tn=Scan%20to%20receive%20refund',{width:400});
  const upload=async buffer=>{
    await p.setInputFiles('#file',{name:'generated.png',mimeType:'image/png',buffer});
  };
  for(const [name,lines,expect] of tests){
    if(name==='Genuine')await p.setViewportSize({width:1440,height:900});
    const base64=await p.evaluate(async({lines,name,sampleQR})=>{
      const c=document.createElement('canvas');c.width=850;c.height=lines.length*72+(name==='QR'?460:100);
      const x=c.getContext('2d');
      x.fillStyle=name==='WhatsApp'?'#102820':'white';x.fillRect(0,0,c.width,c.height);
      x.font='36px Arial, Nirmala UI';x.fillStyle=name==='WhatsApp'?'white':'#162443';
      if(name==='Blur')x.filter='blur(16px)';
      lines.forEach((s,i)=>x.fillText(s,36,68+i*72));
      if(name==='QR'){const img=new Image();img.src=sampleQR;await img.decode();x.drawImage(img,225,175)}
      return c.toDataURL().split(',')[1];
    },{lines,name,sampleQR});
    await upload(Buffer.from(base64,'base64'));
    await p.waitForSelector('.thumbs img');
    await p.click('[data-act=run]');
    await p.waitForSelector('#shot-result,.err');
    const out=await p.evaluate(()=>{
      const res=document.querySelector('#shot-result');
      return {text:res?.innerText,html:res?.innerHTML,error:document.querySelector('.err')?.innerText,
       width:document.documentElement.scrollWidth-innerWidth};
    });
    if(out.html)assert.match(out.text,/OCR confidence · [0-9]+ \/ 100/);
    const missing=expect.filter(key=>key==='unreadable'?!out.error?.includes('No readable'):!out.html?.includes(key));
    console.log(name,missing.length||out.width?'FAIL':'PASS',missing,out.error||out.text?.match(/OCR confidence · [0-9]+/)?.[0],out.width);
    if(missing.length||out.width){failed++;console.log(out.text?.slice(-750))}
    if(name==='Bank SMS'&&await p.locator('mark.f').count()){
      await p.locator('mark.f').first().click();await p.waitForSelector('.why');
    }
    await p.click('[data-act=reset]');
  }
  for(const file of [Buffer.from('not an image'),Buffer.alloc(8*1024*1024+1)]){
   await upload(file);await p.waitForSelector('.err');assert.equal(await p.locator('.thumbs img').count(),0);
  }
  console.log('Invalid file and size checks passed');
  await p.click('[data-act=sample]');await p.waitForSelector('.thumbs img');
  await p.click('[data-act=run]');await p.waitForSelector('#shot-result .v-stop');
  await p.click('[data-t=msg]');await p.click('[data-t=shot]');
  assert.equal(await p.locator('#shot-result,.thumbs img').count(),0);
  console.log('Sample OCR and cleanup passed');
  assert.deepEqual(errors,[]);assert.equal(failed,0);
 }finally{await browser.close()}
})();
