// Only these registry bases (IANA RDAP DNS bootstrap) and the fixed warning
// list may be contacted. No host, port or scheme comes from submitted URLs.
const https=require('node:https');
const dns=require('node:dns');
const ipaddr=require('ipaddr.js');
const {domainToASCII}=require('node:url');
const {getDomain}=require('tldts');
const feedURL='https://hole.cert.pl/domains/v2/domains.txt';
const registries=new Map(Object.entries({
  com:'rdap.verisign.com/com/v1',net:'rdap.verisign.com/net/v1',
  org:'rdap.publicinterestregistry.org/rdap',in:'rdap.nixiregistry.in/rdap',
  xyz:'rdap.centralnic.com/xyz',app:'pubapi.registry.google/rdap',
  dev:'pubapi.registry.google/rdap',uk:'rdap.nominet.uk/uk',
  info:'rdap.identitydigital.services/rdap',online:'rdap.radix.host/rdap',
  site:'rdap.radix.host/rdap',top:'rdap.zdnsgtld.com/top',click:'rdap.registry.click/rdap'
}));
function publicLookup(host,options,done){
  dns.lookup(host,{all:true,family:4},(err,addresses)=>{
    if(err||!addresses.length||addresses.some(a=>ipaddr.parse(a.address).range()!=='unicast'))
      return done(Error('Provider address unavailable'));
    // Return a checked address directly to the TLS socket, without a second lookup.
    done(null,addresses[0].address,4);
  });
}
function read(url,max,timeout){
  return new Promise((resolve,reject)=>{
    const req=https.get(url,{lookup:publicLookup,family:4,agent:false,signal:AbortSignal.timeout(timeout),
      headers:{'Accept-Encoding':'identity','Accept':url===feedURL?'text/plain':'application/rdap+json, application/json'}},res=>{
      res.on('error',reject);
      if(res.statusCode!==200){res.destroy();return reject(Error('Provider unavailable'))}
      const parts=[];
      let size=0;
      res.on('data',chunk=>{
        size+=chunk.length;
        if(size>max)return res.destroy(Error('Provider response too large'));
        parts.push(chunk);
      });
      res.on('end',()=>resolve(Buffer.concat(parts).toString('utf8')));
    });
    req.on('error',reject);
  });
}
function createSources(get=read){
  let feed, pending, next=0, active=0;
  const cache=new Map();
  async function download(){
    try{
      const text=await get(feedURL,16*1024*1024,9000);
      const entries=text.trim().split(/\r?\n/);
      const names=new Set();
      for(const row of entries){
        const name=domainToASCII(row.trim().replace(/^\*\./,''));
        if(name.includes('.')&&/^[a-z0-9.-]+$/.test(name))names.add(name);
      }
      if(names.size<100||names.size<entries.length*0.9)throw Error('Invalid list');
      feed={names,at:Date.now()};
      next=feed.at+30*60*1000;
    }catch{next=Date.now()+60000}
    finally{pending=null}
  }
  async function reputation(host){
    if(Date.now()>=next&&!pending)pending=download();
    if(pending)await pending;
    const source='CERT Polska Warning List';
    if(!feed||Date.now()-feed.at>2*3600000)return {source,status:'unavailable'};
    return {source,status:feed.names.has(host)?'listed':'not_listed',fetched:new Date(feed.at).toISOString()};
  }
  async function registration(domain){
    const unavailable={status:'unavailable'};
    if(!domain||domain.length>253||!/^[a-z0-9.-]+$/.test(domain)||domain.includes('..')||
       getDomain(domain)!==domain)return unavailable;
    const base=registries.get(domain.split('.').at(-1));
    if(!base)return {status:'unsupported'};
    const source=base.split('/')[0];
    const old=cache.get(domain);
    if(old?.expires>Date.now())return old.promise;
    if(active>=6)return unavailable;
    if(cache.size>=500)cache.delete(cache.keys().next().value);
    const entry={expires:Date.now()+60000};
    active++;
    entry.promise=(async()=>{
      try{
        const body=JSON.parse(await get('https://'+base+'/domain/'+domain,600000,4500));
        if(body.ldhName?.toLowerCase()!==domain||body.objectClassName!=='domain')throw Error();
        const when=Date.parse(body.events.find(e=>e.eventAction==='registration').eventDate);
        if(!Number.isFinite(when)||when>Date.now())throw Error();
        entry.expires=Date.now()+6*3600000;
        return {status:'available',source,registered:new Date(when).toISOString().slice(0,10),
          ageDays:Math.floor((Date.now()-when)/86400000)};
      }catch{return {...unavailable,source}}
      finally{active--}
    })();
    cache.set(domain,entry);
    return entry.promise;
  }
  return {registration,reputation};
}
module.exports={createSources,publicLookup};
