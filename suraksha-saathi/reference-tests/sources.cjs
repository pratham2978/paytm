const {chromium}=require('playwright-core');
const official=[
  "https://business.paytm.com/all-in-one-sdk",
  "https://www.phonepe.com/press/phonepe-launches-upi-payments-for-indias-feature-phone-users",
  "https://www.phonepe.com/how_to_pay/",
  "https://developers.google.com/pay/india/api/web/getting-started"
];
const assets=[
  [
    0,
    "https://business.paytm.com/s3assets/images/all-in-one-sdk/retina/slider-img5_mobile@2x.png"
  ],
  [
    1,
    "https://www.phonepe.com/pressstatic/step_5_8654db2c6f.png"
  ],
  [
    2,
    "https://website.phonepe.com/how_to_pay/videos/pay_with_phonepe_iPhone.mp4"
  ],
  [
    2,
    "https://website.phonepe.com/how_to_pay/videos/webflow_optimized.mp4"
  ],
  [
    3,
    "https://developers.google.com/static/pay/india/api/images/web-pay-4.png"
  ]
];
async function session(fn){
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage();
 await p.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4173'&&r.request().method()==='GET'?r.continue():r.abort());
 const script=require('node:fs').readFileSync(require.resolve('../screenshot.js'),'utf8');
 await p.route('**/screenshot.js',r=>r.fulfill({contentType:'text/javascript',body:script.replace('return {input,choose,run,render,clear,evidence};','return {input,choose,run,render,clear,evidence,prepare,ocr:c=>read(c,revision)};')}));
 await p.goto('http://127.0.0.1:4173/#protection');
 await fn(p);
 }finally{await b.close()}
}
async function load(p,i){
 const [,url]=assets[i];
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error(String(r.status));
 const buf=Buffer.from(await r.arrayBuffer());
 if(require('node:crypto').createHash('sha256').update(buf).digest('hex')!==cases[i].sha256)throw Error('Asset changed. Review masks before use.');
 const mime=r.headers.get('content-type').split(';')[0];
 await p.route('**/reference-input',route=>route.fulfill({contentType:mime,body:buf,headers:{'Cache-Control':'no-store'}}),{times:1});
 return p.evaluate(async mime=>{
   const blob=await (await fetch('/reference-input')).blob();
   if(mime.includes('video')){
     const v=document.createElement('video');v.src=URL.createObjectURL(blob);v.muted=true;
     await new Promise((ok,fail)=>{v.onloadeddata=ok;v.onerror=fail});
     window.asset=v;return v.duration;
   }
   window.asset=await createImageBitmap(blob);return 0;
 },mime);
}
const cases=[
 ['Paytm SDK',0,[[149,453,305,38]],[459,450,99,52],'776b9025f2367cdc24d6ab7c707912044de5400d8877d4241141c70aaf60d7f4'],
 ['PhonePe UPI123Pay',0,[[21,352,74,20],[21,373,90,17]],[115,371,68,29],'5213c4f0afe2fa1b06b69be0aa401fdd32f84992a0c52d2dfccc8bf7d2fef077'],
 ['PhonePe iPhone',19.166667,[[63,86,153,14]],[218,85,52,23],'d3ed11dfb220720b6c8919626eccd3671a88af4e489867e377ff3768fdb176fe'],
 ['PhonePe checkout',38.726021,[[238,266,124,28]],[365,263,88,38],'fa8926e7de2159f02da19e58ad52aaae853ab4edffc67c6e868811476d060628'],
 ['Google Pay India developer response',0,[[151,864,403,38]],[563,858,157,65],'da07ada41b9d02df4173960c25d08c68968529662094bc4a7f70c81a29c8a24f']
].map(([name,time,crops,edit,sha256],i)=>({name,time,crops,edit,sha256,page:official[assets[i][0]],asset:assets[i][1]}));
module.exports={session,load,cases};
