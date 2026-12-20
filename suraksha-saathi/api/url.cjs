const {domainToUnicode}=require('node:url');
const {isIP}=require('node:net');
const {parse}=require('tldts');
const {LinkifyIt}=require('linkify-it');
const {createSources}=require('./url-sources.cjs');
const sources=createSources();
const matcher=new LinkifyIt({fuzzyLink:true,fuzzyIP:true,fuzzyEmail:true})
  .tlds('xyz top site online info click link shop app dev live support finance bank cloud digital tech store vip space website test example'.split(' '),true);
const brands={
  paytm:['paytm.com','paytmbank.com'],phonepe:['phonepe.com'],google:['google.com','google.co.in'],
  npci:['npci.org.in'],rbi:['rbi.org.in'],sbi:['sbi.co.in','onlinesbi.sbi','bank.sbi','sbi.bank.in'],
  hdfcbank:['hdfcbank.com','hdfc.bank.in'],icicibank:['icicibank.com','icici.bank.in'],
  amazon:['amazon.in','amazon.com'],flipkart:['flipkart.com'],paypal:['paypal.com'],
  axisbank:['axisbank.com','axis.bank.in'],cybercrime:['cybercrime.gov.in']
};
const subs={'а':'a','ɑ':'a','α':'a','е':'e','ε':'e','о':'o','ο':'o','р':'p','ρ':'p','с':'c','ϲ':'c','у':'y','ү':'y','т':'t','τ':'t','м':'m','і':'i','ӏ':'l','ⅼ':'l','ѕ':'s','х':'x','κ':'k','ν':'v','0':'o','1':'l','3':'e','4':'a','5':'s','7':'t'};
function skeleton(s){
  return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').split('').map(c=>subs[c]||c).join('').replace(/-/g,'');
}
function oneEdit(a,b){
  if(Math.abs(a.length-b.length)>1||a===b)return false;
  if(a.length<b.length)return oneEdit(b,a);
  let i=0;
  while(i<b.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.slice(i+1)===b.slice(i);
  return a.slice(i+1)===b.slice(i+1)||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
const invalid=()=>({valid:false,risk:'review',reason:'Enter one well-formed HTTP or HTTPS address, such as https://example.com. No lookup was made.'});
function local(input){
  if(typeof input!=='string'||input.length>4096)return invalid();
  const raw=input.trim();
  if(!raw||/[\s\\<>\x00-\x1f\x7f]/u.test(raw)||/%(?![0-9a-f]{2})/i.test(raw))return invalid();
  const fixed=raw.replace(/^hxxp(s?):/i,'http$1:').replaceAll('[.]','.');
  if(/^[a-z][a-z\d+.-]*:/i.test(fixed)&&!/^https?:\/\//i.test(fixed)&&!/^[-\w.]+:\d+(?:[/?#]|$)/.test(fixed))return invalid();
  const target=/^https?:\/\//i.test(fixed)?fixed:fixed.startsWith('//')?'https:'+fixed:'https://'+fixed;
  const authority=target.split('://')[1]?.split(/[/?#]/)[0];
  if(!authority||authority.endsWith(':'))return invalid();
  let u;
  try{u=new URL(target)}catch{return invalid()}
  const host=u.hostname.replace(/\.$/,'');
  const ip=!!isIP(host.replace(/^\[|\]$/g,''));
  const labels=host.split('.');
  if(!ip&&(host.length>253||labels.length<2||labels.some(x=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/i.test(x))))return invalid();
  const registered=parse(host);
  const display=domainToUnicode(host);
  const findings=[];
  function add(id,severity,explanation,evidence=host){
    if(!findings.some(f=>f.id===id))findings.push({id,severity,explanation,evidence});
  }
  if(ip)add('IP_HOST','review','A numeric address hides the usual domain identity.');
  if(authority.includes('@'))add('USERINFO','high','Text before @ is not the destination. The actual host is shown here.');
  if(raw!==fixed||authority.includes('%')||/%(?:25|00|0a|0d|40|5c)|(?:%[\da-f]{2}){5,}|[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/i.test(raw))
    add('OBFUSCATION','review','Encoded or hidden characters can obscure the destination.','Unusual address encoding');
  if(u.protocol==='http:')add('HTTP','review','The address does not specify encrypted HTTPS transport.','HTTP');
  if(u.port)add('PORT','review','Non-default service port.',u.port);
  if(!ip){
    if(!registered.isIcann)add('SUFFIX','review','The suffix is not in the local public suffix data.');
    for(const label of display.split('.')){
      if(/\p{Script=Latin}/u.test(label)&&/[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(label))
        add('MIXED_SCRIPT','review','One label mixes scripts with similar-looking characters.');
    }
    const regLabel=domainToUnicode(registered.domainWithoutSuffix||'');
    const key=skeleton(regLabel);
    for(const [brand,domains] of Object.entries(brands)){
      if(domains.some(d=>host===d||host.endsWith('.'+d)))continue;
      if(domains.some(d=>host.startsWith(d+'.')||host.includes('.'+d+'.')))
        add('FALSE_SUBDOMAIN','high','A familiar domain appears before the actual registrable domain.',registered.domain||host);
      const parts=display.split('.');
      for(const part of parts.slice(0,-1)){
        const fold=skeleton(part);
        if(fold===brand&&/[^\x00-\x7f]/.test(part))
          add('HOMOGRAPH','high','Unicode characters visually resemble a known brand.',brand+' / '+host);
        else if(fold===brand&&part!==brand)
          add('LOOKALIKE','high','Substitutions or separators resemble a familiar brand.',brand+' / '+host);
        else if(fold===brand||((brand.length>=5&&fold.includes(brand))||fold.startsWith(brand))&&/secure|verify|kyc|support|refund|login|banking|update|paynow|reward|help|account|cashback/.test(fold))
          add('BRAND','review','Brand wording appears outside the reference domains. Verify ownership independently.',brand+' / '+host);
      }
      if(brand.length>=5&&oneEdit(key,brand))add('TYPO','review','The registrable label is one edit from a known brand.',brand+' / '+host);
    }
    if(labels.length>=6)add('DEEP_HOST','review','Multiple subdomains can obscure the registered domain.',registered.domain||host);
  }
  if([...u.searchParams].some(([k,v])=>/^(?:url|redirect|next|redirect_uri|return|target|continue|dest)$/i.test(k)&&/^(?:https?:)?\/\//i.test(v)))
    add('REDIRECT_PARAM','review','A parameter contains a second destination. It was not followed.','Nested URL');
  if(findings.some(f=>['BRAND','TYPO','MIXED_SCRIPT'].includes(f.id))&&/login|kyc|verify|password|otp|refund|secure|unlock/i.test(host+u.pathname))
    add('BRAND_LURE','high','A brand resemblance is paired with a sensitive action.');
  return {valid:true,host,domain:ip?null:registered.domain,ip,findings};
}

async function analyze(raw,providers=sources){
  const r=local(raw);
  if(!r.valid)return r;
  const skipped={status:'not_applicable'};
  const [intel,rdap]=await Promise.all(r.ip?[skipped,skipped]:[
    providers.reputation(r.host),providers.registration(r.domain)
  ]);
  const recent=rdap.status==='available'&&rdap.ageDays<30;
  const risk=intel.status==='listed'||r.findings.some(f=>f.severity==='high')?'high':
    r.findings.length?'review':'no_match';
  return {...r,intel,rdap,recent,risk,action:risk==='high'?'Do not use this link. Open the official app independently.':
    risk==='review'?'Pause and verify the address through a trusted channel.':'Confirm the destination independently before sharing information.'};
}

function extract(text){
  const normal=text.replace(/hxxp(s?):\/\//gi,'http$1://').replaceAll('[.]','.');
  const links=(matcher.match(normal)||[]).filter(m=>['http:','https:','','//'].includes(m.schema));
  return [...new Set(links.map(m=>m.raw))];
}
async function fromText(text){
  const candidates=extract(text);
  return {links:await Promise.all(candidates.slice(0,3).map(x=>analyze(x))),truncated:candidates.length>3};
}
async function check(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const fail=status=>res.writeHead(status).end('{"error":"Invalid link request"}');
  if(req.method!=='POST')return fail(405);
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415);
  let data;
  try{
    let body='';
    req.setEncoding('utf8');
    for await(const part of req){body+=part;if(body.length>26000)return fail(413)}
    data=JSON.parse(body);
  }catch{return fail(400)}
  if(typeof data?.url!=='string'||data.url.length>4096)return fail(400);
  const result=await analyze(data.url);
  res.writeHead(result.valid?200:400).end(JSON.stringify(result));
}
module.exports={analyze,check,fromText,local,extract};
