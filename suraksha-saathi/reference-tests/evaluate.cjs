const {session,load,cases}=require('./sources.cjs');
const fs=require('node:fs');
async function compare({time,crops,edit,name}){
 if(time)await new Promise(ok=>{asset.onseeked=ok;asset.currentTime=time});
 const c=document.createElement('canvas'),g=c.getContext('2d');
 const W=c.width=asset.videoWidth||asset.width,H=c.height=asset.videoHeight||asset.height;
 g.fillStyle='white';g.fillRect(0,0,W,H);g.drawImage(asset,0,0);
 if(time)URL.revokeObjectURL(asset.src);
 const [x,y,w,h]=edit;
 async function inspect(){
   const file=await new Promise(ok=>c.toBlob(ok));
   const img=new Image();img.src=URL.createObjectURL(file);await img.decode();
   URL.revokeObjectURL(img.src);
   const {canvas}=Screenshot.prepare(img);
   const data=await Screenshot.ocr(canvas);
   const proof=PaymentProof.parse(data.text.trim().slice(0,4096),null);
   const v=await PaymentProof.inspect(file,data,canvas.width,canvas.height);
   if(!v)throw Error('OpenCV unavailable');
   const hits=v.regions.filter(r=>r.x*W/100<x+w&&(r.x+r.w)*W/100>x&&r.y*H/100<y+h&&(r.y+r.h)*H/100>y);
   return {confidence:data.confidence,claim:!!proof,status:!!proof?.fields.status.length,missing:proof?.missing,
     regions:v.regions.length,overlap:hits.length,correlatedOverlap:hits.some(r=>r.correlated),
     reasons:hits.map(r=>r.reason),alert:!!proof&&PaymentProof.suspect({...proof,visual:v})};
 }
 const reference=await inspect();
 const strip=document.createElement('canvas');strip.width=1240;strip.height=130;
 const s=strip.getContext('2d');s.fillStyle='white';s.fillRect(0,0,1240,130);
 s.fillStyle='#173458';s.font='bold 17px Arial';s.fillText(name+' / Public excerpt',12,24);s.fillText('Controlled edit / NOT PAYMENT PROOF',632,24);
 const scale=Math.min(580/(x+w-crops[0][0]),85/(y+h-crops[0][1]));
 function excerpt(offset,rects){
   for(const [a,b,m,n] of rects){
     const tile=document.createElement('canvas');tile.width=m;tile.height=n;
     tile.getContext('2d').putImageData(g.getImageData(a,b,m,n),0,0);
     s.drawImage(tile,offset+(a-crops[0][0])*scale,42+(b-crops[0][1])*scale,m*scale,n*scale);
   }
 }
 excerpt(12,crops);
 g.save();g.beginPath();g.rect(...edit);g.clip();g.fillStyle='#dedede';g.fillRect(...edit);
 g.fillStyle='black';g.font='bold '+Math.floor(h*.69)+'px Arial';g.fillText('TEST',x+2,y+.84*h,w-4);g.restore();
 excerpt(632,[...crops,edit]);
 return {reference,edited:await inspect(),strip:strip.toDataURL().split(',')[1]};
}
session(async p=>{
 const results=[];
 for(const [i,sample] of cases.entries()){
   await load(p,i);
   const {strip,...stats}=await p.evaluate(compare,sample);
   fs.writeFileSync(__dirname+'/pair-'+i+'.png',Buffer.from(strip,'base64'));
   results.push({...sample,...stats});console.log(i,stats.reference.claim,stats.edited.claim,stats.edited.alert,stats.edited.reasons);
 }
 fs.writeFileSync(__dirname+'/results.json',JSON.stringify(results,null,2)+'\n');
});

