const {parse}=require('../qr-payload.js');
const {analyzeText}=require('./sms.cjs');
const riskEngine=require('./risk.cjs');

// Routing suffixes only. Sources and limitations are in payee.md.
const handles=new Map([
  ...['ptyes','ptaxis','ptsbi','pthdfc'].map(k=>[k,'Paytm']),
  ...['oksbi','okaxis','okicici','okhdfcbank'].map(k=>[k,'Google Pay']),
  ['ibl','PhonePe'],['ybl','PhonePe'],['paytm','Paytm (legacy)']
]);
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,'');
const brands=['paytm','phonepe','googlepay','amazon','flipkart','razorpay','swiggy','zomato','icici','hdfc','sbi','npci','rbi'];
const roles=/refund|support|helpdesk|customercare|cashback|kyc|official|helpline|reward|verification|servicecentre/;
function brand(s){
  const key=normalize(s);
  if(key.startsWith('gpay'))return 'googlepay';
  return brands.find(b=>key.startsWith(b));
}
function assessAddress(id,claimedName,qr){
  const [alias,handle]=id.toLowerCase().split('@');
  const findings=[];
  const add=(id,severity,why,evidence)=>findings.push({id,severity,why,evidence});
  const key=normalize(alias);
  const folded=key.replaceAll('0','o').replaceAll('1','i').replaceAll('3','e').replaceAll('4','a').replaceAll('5','s').replaceAll('7','t');
  const likelyBrand=brand(folded)||brand(key);
  const declared=qr?.fields.get('pn')||'';
  const claim=brand(claimedName)||brand(declared);
  if(likelyBrand&&brand(key)!==likelyBrand)
    add('LOOKALIKE','review','The ID resembles a brand with substituted digits.',alias);
  if((likelyBrand||claim)&&(roles.test(key)||roles.test(normalize(claimedName))||roles.test(normalize(declared))))
    add('BRAND_ROLE','review','Brand and service wording can be used to impersonate support staff.',alias);
  else if(/refund|cashback|reward/.test(key)&&/desk|support|help|claim|care|official/.test(key))
    add('REFUND_DESK','review','An address styled as a reward or refund desk is requesting attention.',alias);
  if(claim&&likelyBrand&&claim!==likelyBrand)
    add('BRAND_CONFLICT','review','The claimed brand and the brand suggested by the address differ.',claim+' / '+likelyBrand);
  if(claim&&!likelyBrand&&!key.includes(claim))
    add('BRAND_UNCORROBORATED','review','The claimed brand is absent from the ID. Merchants may use other names, so confirm the payment channel.',alias);
  if(claimedName&&declared&&normalize(claimedName)!==normalize(declared))
    add('NAME_CONFLICT','review','The expected name and the unverified QR label differ. A trading name may differ from a legal name.','Expected name vs QR label');
  if(qr){
    if(qr.fields.get('pa')?.toLowerCase()!==id.toLowerCase())
      add('DESTINATION_CONFLICT','high','The scanned payment destination differs from this ID or is ambiguous.','QR pa vs entered ID');
    for(const f of qr.flags)add('QR_'+f.id,f.level==='stop'?'high':'review',f.why,String(f.evidence).slice(0,180));
  }
  return {handle,psp:handles.get(handle)||null,findings};
}

async function assess({id,claimedName='',message='',qrPayload='',expectReceive=false}){
  id=id.trim();
  // Conservative local format screen, not a complete PSP-specific grammar.
  if(id.length>255||!/^[a-z0-9]+(?:[._-][a-z0-9]+)*@[a-z][a-z0-9]{1,63}$/i.test(id))
    return {syntax:'unsupported',verification:'not_attempted',risk:'not_assessed'};
  const qr=qrPayload?parse(qrPayload,expectReceive):null;
  const result=assessAddress(id,claimedName.trim(),qr);
  if(!qr&&expectReceive)result.findings.push({id:'RECEIVE_PAYMENT',severity:'high',
    why:'You were asked to pay to receive money. Decline the payment request.',evidence:'Selected payment purpose'});
  const contexts=[];
  const note=qr?.fields.get('tn')?.trim();
  for(const [source,text] of [['Payment message',message.trim()],['QR note',note]]){
    if(!text||contexts.some(item=>item.text===text))continue;
    const {label,findings,risk}=await analyzeText(text);
    contexts.push({source,text,label,findings,risk});
  }
  const levels=result.findings.map(f=>f.severity).concat(contexts.map(c=>c.risk));
  const risk=levels.includes('high')?'high':levels.includes('review')?'review':'no_match';
  return {id,syntax:'supported',...result,verification:'unavailable',accountHolder:null,risk,
    contexts:contexts.map(({source,label,findings})=>({source,label,findings}))};
}

function paise(value){
  if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(value))return null;
  const [units,fraction='']=value.split('.');
  return Number(units)*100+Number(fraction.padEnd(2,'0'))||null;
}

async function prepayment(input){
  const {amount='',language='en',message='',qrPayload=''}=input;
  if(typeof amount!=='string'||(amount&&!paise(amount))||!['en','hi','hg'].includes(language))throw RangeError();
  const result=await assess(input);
  if(result.syntax!=='supported')return result;
  const fields=qrPayload?parse(qrPayload,!!input.expectReceive).fields:null;
  const declared=fields?.get('am');
  if(amount&&paise(declared)&&paise(amount)!==paise(declared))
    result.findings.push({id:'AMOUNT_CONFLICT',severity:'high',why:'The intended amount differs from the QR request. Check the original bill before paying.',evidence:'Entered ₹'+amount+' · QR '+declared});
  const signals=[];
  for(const c of result.contexts){
    for(const f of c.findings)signals.push({source:'rules',id:f.id,level:f.severity});
    signals.push({source:'ml',id:c.label==='unavailable'?'ML_UNAVAILABLE':c.label.toUpperCase(),level:c.label==='unavailable'?'unknown':'info'});
  }
  for(const f of result.findings)signals.push({source:f.id.startsWith('QR_')?'qr':'payee',id:f.id,level:f.severity});
  signals.push({source:'payee',id:'PAYEE_UNVERIFIED',level:'unknown'});
  const text=[...new Set([message.trim(),fields?.get('tn')?.trim()].filter(Boolean))].join('\n').slice(0,4096);
  const assessment=await riskEngine.assess({kind:'payee',text,language,signals});
  return {...result,amount:amount||null,assessment,risk:assessment.risk==='inconclusive'?'no_match':assessment.risk};
}

async function check(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const fail=status=>res.writeHead(status).end('{"error":"Unable to check payee"}');
  if(req.method!=='POST')return fail(405);
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415);
  let data;
  try{
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req){
      body+=chunk;
      if(body.length>56000)return fail(413);
    }
    data=JSON.parse(body);
    if(typeof data?.id!=='string')return fail(400);
    for(const [k,max] of Object.entries({id:512,claimedName:160,message:4096,qrPayload:4096})){
      if(k in data&&(typeof data[k]!=='string'||data[k].length>max))return fail(400);
    }
    if('expectReceive' in data&&typeof data.expectReceive!=='boolean')return fail(400);
    if('prepayment' in data&&typeof data.prepayment!=='boolean')return fail(400);
    if(data.prepayment&&((data.amount!==undefined&&(typeof data.amount!=='string'||(data.amount&&!paise(data.amount))))||
       !['en','hi','hg'].includes(data.language??'en')))return fail(400);
  }catch{return fail(400)}
  try{res.end(JSON.stringify(await (data.prepayment?prepayment(data):assess(data))))}
  catch{fail(503)}
}
module.exports={check,assess,prepayment};
