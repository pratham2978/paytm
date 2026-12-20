const fs=require('node:fs');
const sources={...require('../fraud-rules.js').sources,PROOF:'https://cdn.s3waas.gov.in/s33493894fa4ea036cfc6433c3e2ee63b0/uploads/2022/10/2022101035.pdf',NPCI2:'https://www.npci.org.in/product/myupi.html'};
delete sources.TRADING;
sources.MHA='https://www.pib.gov.in/PressReleasePage.aspx?PRID=2020570&lang=2&reg=48';
fs.writeFileSync(__dirname+'/sources.json',JSON.stringify(sources,null,2));
fs.mkdirSync(__dirname+'/raw',{recursive:true});
async function download(key,url){
 if(fs.existsSync(__dirname+'/raw/'+key))return; const r=await fetch(url.split('#')[0],{signal:AbortSignal.timeout(75000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const b=Buffer.from(await r.arrayBuffer());
 console.log(key,b.length,new URL(r.url).hostname);
 fs.writeFileSync(__dirname+'/raw/'+key,b);
}
Promise.all(Object.entries(sources).map(([k,u])=>download(k,u).catch(e=>console.log(k,e.message,e.cause?.code))));

