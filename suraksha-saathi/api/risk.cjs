const {inspect}=require('../fraud-rules.js');
const knowledge=require('./knowledge.cjs'),groq=require('./groq.cjs');
const prompts={
 KYC_PRESSURE:'KYC update bank account blocked',SECRET_REQUEST:'share OTP PIN online banking',
 TELECOM_IMPERSONATION:'Fake DoT call disconnect mobile number',DIGITAL_ARREST:'digital arrest police impersonation video call',
 CASHBACK_LURE:'UPI PIN cashback receive money',COLLECT_DECEPTION:'UPI collect request receive money',
 ADVANCE_PAYMENT:'loan app advance fees',INVESTMENT_PROMISE:'investment trading app guaranteed returns',
 PAYMENT_PRESSURE:'urgent payment collect request',COERCED_PAYMENT:'urgent payment collect request',
 ACCOUNT_THREAT:'bank account blocked phishing link',PHISHING:'phishing fake website bank login',
 LINK_VERIFY:'suspicious URL domain',LINK_PRESSURE:'suspicious URL domain',RECEIVE_PAYMENT:'UPI PIN refund receive money',
 PAYMENT_PROOF:'fake payment proof screenshot receipt verify bank credit',QR_PAYMENT:'QR code scan payment fraud sticker',
 PAYEE_UNVERIFIED:'check UPI ID payee beneficiary before paying',URL_CHECK:'phishing suspicious URL domain shortened link',
 RECOVERY:'report fraud lost money cybercrime 1930'
};
const copy={
 receive:['Decline the request. Receiving money does not require paying first.','अनुरोध अस्वीकार करें। पैसे पाने के लिए पहले भुगतान ज़रूरी नहीं है।','Request decline karein. Paise lene ke liye pehle payment zaroori nahi hai.'],
 fee:['Do not send an upfront fee to release funds. Contact the provider independently.','राशि पाने के लिए अग्रिम शुल्क न दें। प्रदाता से खुद संपर्क करें।','Paise paane ke liye advance fee na dein. Provider se khud contact karein.'],
 amount:['The QR amount differs from your entry. Confirm the bill independently.','क्यूआर राशि अलग है। बिल की राशि जाँचें।','QR amount alag hai. Bill dobara check karein.'],
 confirm:['Compare the name shown by your bank with your intended recipient.','बैंक में दिखाया नाम इच्छित प्राप्तकर्ता से मिलाएँ।','Bank mein dikhaya naam intended recipient se milayein.'],
 high:['Strong warning signals.','गंभीर चेतावनी के संकेत हैं।','Strong warning signals mile hain.'],
 review:['Independent checks are needed.','अलग से जाँच ज़रूरी है।','Alag se verify karein.'],
 inconclusive:['No strong signal established. Safety remains unknown.','ठोस संकेत नहीं मिला। सुरक्षा की पुष्टि नहीं हुई।','Koi strong signal nahi mila. Safety confirm nahi hui.'],
 stop:['Pause. Verify through the official app or bank.','रुकें। आधिकारिक ऐप या बैंक से जाँचें।','Rukiye. Official app ya bank se verify karein.'],
 verify:['Confirm the sender and purpose independently.','भेजने वाले और मकसद की अलग से पुष्टि करें।','Sender aur maksad alag se verify karein.'],
 proof:['Check the credit in your own bank statement.','अपने बैंक खाते में पैसे आने की जाँच करें।','Apne bank statement mein credit check karein.'],
 otp:['Never share a PIN or OTP.','पिन या ओटीपी साझा न करें।','PIN ya OTP share na karein.'],
 link:['Avoid the link. Open the official site independently.','लिंक न खोलें। आधिकारिक साइट खुद खोलें।','Link na kholein. Official site khud kholein.'],
 spam:['Spam classification does not establish fraud.','स्पैम का मतलब धोखाधड़ी की पुष्टि नहीं है।','Spam se fraud confirm nahi hota.'],
 recovery:['Contact your bank immediately and report financial cyber fraud on 1930.','तुरंत बैंक से संपर्क करें और साइबर वित्तीय धोखाधड़ी की सूचना 1930 पर दें।','Turant bank ko batayein aur financial cyber fraud 1930 par report karein.'],
 impersonation:['Possible impersonation.','झूठी पहचान का संदेह है।','Fake identity ka shak hai.'],
 payment_pressure:['Possible pressure to pay.','भुगतान का दबाव हो सकता है।','Payment ka pressure ho sakta hai.'],
 credential_request:['Possible request for private codes.','गोपनीय कोड माँगने का संकेत है।','Private code maangne ka signal hai.'],
 deceptive_link:['Possible misleading link.','भ्रामक लिंक हो सकता है।','Link misleading ho sakta hai.'],
 investment_lure:['Possible investment lure.','निवेश का लालच हो सकता है।','Investment ka laalach ho sakta hai.'],
 payment_claim:['Payment is unverified.','भुगतान की पुष्टि नहीं हुई।','Payment verify nahi hua.'],
 payee:['Payee identity is unverified.','प्राप्तकर्ता की पहचान की पुष्टि नहीं हुई।','Payee ki identity confirm nahi hui.']
};
const kinds=['text','url','qr','payee','screenshot','intercept','recovery'];
function valid(x){
 return x&&kinds.includes(x.kind)&&typeof x.text==='string'&&x.text.length<=4096&&
  ['en','hi','hg'].includes(x.language)&&Array.isArray(x.signals)&&x.signals.length<=80&&
  x.signals.every(f=>f&&/^[A-Z][A-Z0-9_]{1,55}$/.test(f.id)&&typeof f.id==='string'&&
    ['high','review','info','unknown'].includes(f.level)&&['url','qr','payee','ocr','proof','rules','ml','engine'].includes(f.source));
}
async function assess(input,{retrieve=knowledge.retrieve,semantic=groq.analyze}={}){
 if(!valid(input))throw TypeError('Invalid assessment');
 const {kind,language,text}=input;
 const t=id=>copy[id][['en','hi','hg'].indexOf(language)];
 const signals=input.signals.map(({source,id,level})=>({source,id,level:
   source==='ml'?id==='LIKELY_SPAM'?'review':'info':level}));
 const rules=inspect(text).findings;
 for(const f of rules)if(!signals.some(s=>s.id===f.id&&s.level===f.severity))
   signals.push({id:f.id,source:'rules',level:f.severity});
 if(kind==='recovery')signals.push({source:'engine',id:'RECOVERY',level:'review'});
 const ids=[...new Set(signals.map(s=>s.id))];
 const uncertainties=signals.filter(s=>s.level==='unknown').map(s=>s.id);
 if(text.length>1000)uncertainties.push('SEMANTIC_TEXT_TRUNCATED');
 const message=kind==='recovery'?require('../recovery.js').protect(text):groq.sanitize(text);
 const topics=[...new Set([...ids.filter(x=>['RECOVERY','PAYMENT_PROOF','URL_LISTED'].includes(x)),...ids]
   .map(id=>prompts[id]||(id==='URL_LISTED'?prompts.URL_CHECK:null)).filter(Boolean))].slice(0,2);
 if(!topics.length&&message)topics.push(message);
 let citations=[],retrieval='not_needed';
 if(topics.length){
   try{
     const sets=await Promise.all(topics.map(query=>retrieve(JSON.stringify({query,limit:2}))));
     citations=[...new Map(sets.flatMap(a=>a.slice(0,topics.length===2?1:2)).map(c=>[c.id,c])).values()];
     retrieval=citations.length?'ok':'no_match';
   }catch{retrieval='unavailable';uncertainties.push('RETRIEVAL_UNAVAILABLE')}
 }
 let ai={status:'skipped',requests:0};
 if(retrieval!=='unavailable'&&(message||(kind!=='payee'&&ids.length))){
   try{
     ai=await semantic({kind,...(kind==='recovery'?{language}:{}),message,signals:ids.slice(0,24),passages:citations.map(({id,excerpt})=>({id,excerpt}))});
   }catch{ai={status:'unavailable',requests:0}}
 }
 if(ai.status!=='ok')uncertainties.push('SEMANTIC_'+ai.status.toUpperCase());
 const concern=ai.status==='ok'&&!['ordinary','unclear'].includes(ai.intent);
 const high=signals.some(s=>s.level==='high'||s.id==='URL_LISTED'||s.id==='CORRELATED_EDIT');
 const risk=high?'high':concern||signals.some(s=>s.level==='review')?'review':'inconclusive';
 const has=id=>ids.includes(id);
 const receive=['CASHBACK_LURE','COLLECT_DECEPTION','RECEIVE_PAYMENT','QR_RECEIVE','QR_UNEXPECTED'].some(has);
 const intent=has('SECRET_REQUEST')?'credential_request':has('URL_LISTED')?'deceptive_link':
   has('DIGITAL_ARREST')||has('IMPERSONATION')||has('TELECOM_IMPERSONATION')?'impersonation':
   receive||has('ADVANCE_PAYMENT')?'payment_pressure':concern?ai.intent:
   has('PAYMENT_PROOF')?'payment_claim':has('PAYEE_UNVERIFIED')?'payee':
   has('INVESTMENT_PROMISE')?'investment_lure':has('LIKELY_SPAM')?'spam':
   signals.some(s=>s.source==='url'&&['review','high'].includes(s.level))?'deceptive_link':null;
 const actions=[high?'stop':'verify'];
 if(kind==='payee'){
   if(receive)actions.unshift('receive');
   if(has('ADVANCE_PAYMENT'))actions.unshift('fee');
   if(has('AMOUNT_CONFLICT'))actions.unshift('amount');
   actions.push('confirm');
 }
 if(has('SECRET_REQUEST')||intent==='credential_request')actions.push('otp');
 if(has('PAYMENT_PROOF'))actions.push('proof');
 if(has('URL_LISTED')||intent==='deceptive_link')actions.push('link');
 if(kind==='recovery')actions.unshift('recovery');
 if(ai.citation)citations.sort((a,b)=>Number(b.id===ai.citation)-Number(a.id===ai.citation));
 require('./observe.cjs').risk({semantic:ai,retrieval,risk});
 const translations=kind==='payee'?Object.fromEntries(['en','hi','hg'].map((code,i)=>[code,{
   explanation:[copy[risk][i],intent?copy[intent][i]:''].join(' ').trim(),actions:actions.map(id=>copy[id][i])
 }])):undefined;
 return {risk,language,translations,signals,evidence:rules.map(f=>({id:f.id,spans:f.evidence.map(({start,end})=>({start,end}))})),
   citations,uncertainties:[...new Set(uncertainties)],retrieval,semantic:ai,
   explanation:[t(risk),intent?t(intent):''].join(' ').trim(),actions:actions.map(t)};
}
async function check(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
 const send=(status,data)=>res.writeHead(status).end(JSON.stringify(data));
 if(req.method!=='POST')return send(405,{});
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{});
 let body='',input;
 try{
   req.setEncoding('utf8');
   for await(const part of req){body+=part;if(body.length>24000)return send(413,{})}
   input=JSON.parse(body);
   if(!valid(input))return send(400,{});
 }catch{return send(400,{})}
 try{return send(200,await assess(input))}catch{return send(503,{error:'Assessment unavailable'})}
}
module.exports={assess,check};

