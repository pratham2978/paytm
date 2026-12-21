const fs=require('fs'),assert=require('node:assert/strict');
const rows=require('./api/reliability.json');
const successful=rows.filter(x=>x.status==='ok');
const live=rows.filter(x=>x.tokens);
for(const l of ['en','hi','hg']){
 const r=live.filter(x=>x.language===l);
 console.log(l,r.filter(x=>x.status==='ok').length,'accepted /',r.length);
}
for(const subset of [rows,live]){
 const times=subset.map(x=>x.ms).sort((a,b)=>a-b);
 console.log({total:subset.length,accepted:subset.filter(x=>x.status==='ok').length,
  firstPass:subset.filter(x=>x.status==='ok'&&x.requests===1).length,
  median:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],
  tokens:subset.reduce((s,x)=>s+(x.tokens||0),0),attempts:subset.reduce((s,x)=>s+x.requests,0),
  failures:subset.flatMap(x=>x.failures||[]),rateLimits:subset.filter(x=>x.http===429).length});
}
const lines=fs.readFileSync('api/requests.log','utf8').trim().split('\n').map(x=>JSON.parse(x));
for(const r of lines){
 assert(Object.keys(r).every(k=>['at','requestId','route','risk','retrieval','groq','attempts','tokens','failures','providerStatus','status','ms'].includes(k)));
 assert(!/gsk_|bearer |@|\?|OTP batao|Share your bank/i.test(JSON.stringify(r)));
}
console.log('Redaction checks passed',lines.length);
console.log('Unique live probes',new Set(live.map(x=>x.i)).size);
