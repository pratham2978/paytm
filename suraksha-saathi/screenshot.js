// All image bytes stay in the browser. Only OCR text and decoded QR fields
// reach the existing local checkers. Do not put screenshot data in activity.
const Screenshot=(()=>{
  let selected,original,worker,revision=0,previousMatch;
  const unreadable='No readable message or QR found. Crop to the original message, improve focus and try again.';
  function clear(){
    revision++;
    worker?.terminate();
    worker=null;
    if(selected)URL.revokeObjectURL(selected);
    PaymentProof.stop();original=null;previousMatch=undefined;selected=null;
    Object.assign(S.ck,{file:null,loading:false,res:null,err:''});
  }
  function input(){
    return `<label class="drop"><input type="file" id="file" accept="image/png,image/jpeg">${ic('up')}
      <div><b>Choose a screenshot</b></div><div class="mu">English and हिन्दी · PNG or JPEG · 8 MB maximum</div></label>
      <p class="mu" style="margin-top:8px">Crop out private details. Images stay in this browser. Extracted text goes to local checkers. Link checks may send the registrable domain to its registry.</p>
      ${selected?`<div class="thumbs"><img src="${selected}" alt="Screenshot preview"></div>`:''}
      ${S.ck.loading?'<p class="mu" role="status" id="ocr-progress">Reading screenshot…</p>':''}`;
  }
  // Inspect dimensions before decoding to limit memory use on compressed images.
  function dimensions(bytes,type){
    const d=new DataView(bytes);
    if(type==='image/png'&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&d.getUint32(12)===0x49484452)
      return [d.getUint32(16),d.getUint32(20)];
    if(type==='image/jpeg'&&d.getUint16(0)===0xffd8){
      let i=2;
      while(i+9<d.byteLength&&d.getUint8(i)===255){
        while(d.getUint8(i)===255)i++;
        const marker=d.getUint8(i++),len=d.getUint16(i);
        if(len<2)break;
        if([192,193,194].includes(marker))return [d.getUint16(i+5),d.getUint16(i+3)];
        i+=len;
      }
    }
    throw Error();
  }
  async function choose(file){
    clear();
    const id=revision;
    try{
      if(!file){
        const c=document.createElement('canvas');c.width=850;c.height=280;
        const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,850,280);
        ctx.fillStyle='#152543';ctx.font='32px Arial';
        ['Example message','Your KYC expires today.','Share your OTP or your account will be blocked.'].forEach((line,i)=>ctx.fillText(line,30,60+i*75));
        file=await new Promise(resolve=>c.toBlob(resolve));
      }
      if(!file.size||file.size>8*1024*1024)throw Error();
      const [w,h]=dimensions(await file.arrayBuffer(),file.type);
      if(!w||!h||Math.max(w,h)>8192||w*h>12000000)throw Error();
      if(id!==revision)return;
      selected=URL.createObjectURL(file);
      const img=new Image();img.src=selected;await img.decode();
      if(id!==revision)return;
      original=file;S.ck.file=selected;
    }catch{
      if(id!==revision)return;
      clear();S.ck.err='Choose a valid PNG or JPEG up to 8 MB and 12 megapixels, with each side at most 8,192 pixels.';
    }
    draw();
  }
  function prepare(img){
    const size=Math.max(img.naturalWidth,img.naturalHeight);
    const scale=Math.min(2,2200/size);
    const canvas=document.createElement('canvas');
    const w=canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    const h=canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h),p=pixels.data;
    let qr;
    try{qr=jsQR(p.slice(),w,h,{inversionAttempts:'attemptBoth'})}catch{/* OCR can still run. */}
    let sum=0,lo=255,hi=0;
    for(let i=0;i<p.length;i+=4){
      const gray=Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2]);
      p[i]=gray;sum+=gray;lo=Math.min(lo,gray);hi=Math.max(hi,gray);
    }
    const dark=sum/(w*h)<125;
    // Stretch faded screenshots without amplifying near-uniform noise.
    const stretch=hi-lo>=32&&hi-lo<160;
    let edges=0;
    for(let i=0;i<p.length;i+=4){
      if(i>=4&&Math.abs(p[i]-p[i-4])>26)edges++;
      const value=stretch?(p[i]-lo)*255/(hi-lo):p[i];
      const gray=dark?255-value:value;
      p[i]=p[i+1]=p[i+2]=(gray-128)*1.35+128;
    }
    ctx.putImageData(pixels,0,0);
    if(qr?.data){
      const points=Object.entries(qr.location).filter(([k])=>k.endsWith('Corner')).map(([,v])=>v);
      const x=points.map(v=>v.x),y=points.map(v=>v.y);
      ctx.fillRect(Math.min(...x)-3,Math.min(...y)-3,Math.max(...x)-Math.min(...x)+6,Math.max(...y)-Math.min(...y)+6);
    }
    return {canvas,qr:qr?.data,blur:edges<Math.max(20,w*h/10000)};
  }
  async function read(canvas,id){
    const local=location.origin;
    const engine=await Tesseract.createWorker(['eng','hin'],1,{
      workerPath:local+'/worker.min.js',workerBlobURL:false,corePath:local+'/',langPath:local,
      cacheMethod:'none',errorHandler:()=>{},logger:info=>{
        const el=$('#ocr-progress');
        if(el&&id===revision&&info.status==='recognizing text')el.textContent='Reading text… '+Math.round(info.progress*100)+'%';
      }
    });
    if(id!==revision){await engine.terminate();return}
    worker=engine;
    try{
      await engine.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'0'});
      return (await engine.recognize(canvas,{},{text:true,blocks:true})).data;
    }finally{if(worker===engine){worker=null;await engine.terminate()}}
  }
  function entities(text){
    const matches=re=>[...new Set(Array.from(text.matchAll(re),x=>x[0].trim()))];
    const ids=matches(/(?<![\w.@-])[a-z0-9]+(?:[._-][a-z0-9]+)*@[a-z][a-z0-9]{1,63}(?![\w-]|\.\w)/gi);
    const phones=matches(/(?<![\d₹])(?:\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?![\d@])/g);
    const amounts=matches(/(?:₹|\b(?:rs\.?|inr))\s*\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:rupees|रुपये|INR\b)/gi);
    return {ids,phones,amounts};
  }
  async function payee(id,raw){
    try{
      const res=await fetch('/api/payee/check',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,qrPayload:raw||''}),signal:AbortSignal.timeout(22000)});
      if(res.ok)return {id,...await res.json()};
    }catch{/* Mark incomplete below. */}
    return {id,risk:'not_assessed'};
  }
  function highlight(r,start,end,why){
    if(start<0||r.m.some(m=>m.s<end&&m.e>start))return;
    r.m.push({s:start,e:end,why});
    r.m.sort((a,b)=>a.s-b.s);
  }
  async function analyze(data,raw,blur){
    const full=data?.text?.trim()||'';
    const text=full.slice(0,4096);
    const confidence=Number.isFinite(data?.confidence)?data.confidence:null;
    const weak=blur||confidence===null||confidence<65||full.length>4096||!/[\p{L}\p{N}]{2}/u.test(text);
    if(!raw&&(!text||confidence<20||!/[\p{L}\p{N}]/u.test(text)))return null;
    const found=entities(text);
    const qrID=raw?QrPayload.parse(raw).fields.get('pa'):null;
    const ids=[...new Set([qrID,...found.ids].filter(Boolean))];
    const [analysis,embedded,payees]=await Promise.all([
      text?checkText(text):null,raw?QrScanner.analyze(raw):null,
      Promise.all(ids.slice(0,3).map(id=>payee(id,id===qrID?raw:'')))
    ]);
    const proof=PaymentProof.parse(text,embedded?.qr);
    const receipt=proof?.marker;
    const mismatch=qrID&&found.ids.length&&!found.ids.some(x=>x.toLowerCase()===qrID.toLowerCase());
    if(mismatch&&analysis){
      const id=found.ids[0],i=text.indexOf(id);
      highlight(analysis,i,i+id.length,'This possible UPI ID differs from the QR destination. Compare the original before acting.');
    }
    const levels=[analysis?.v,embedded?.v];
    const partial=weak||analysis?.sms==='unavailable'||ids.length>3||payees.some(p=>p.risk==='not_assessed');
    if(partial||receipt||mismatch)levels.push('careful');
    for(const p of payees){
      if(p.risk==='high'||p.risk==='review'){
        levels.push(p.risk==='high'?'stop':'careful');
        const i=text.indexOf(p.id);
        if(analysis)highlight(analysis,i,i+p.id.length,p.findings[0]?.why||'Review the payment details.');
      }
    }
    if(analysis){
      if(receipt){
        for(const issue of proof.issues){
          const start=text.indexOf(issue.value);
          highlight(analysis,start,start+issue.value.length,issue.reason);
        }
        const start=text.indexOf(receipt);
        highlight(analysis,start,start+receipt.length,'A screenshot cannot establish that funds arrived. Check your own bank statement.');
      }
      for(const link of analysis.policy.links||[]){
        if(!link.host||link.risk==='no_match')continue;
        const i=text.toLowerCase().indexOf(link.host);
        highlight(analysis,i,i+link.host.length,link.findings[0]?.explanation||link.action);
      }
    }
    const v=levels.includes('stop')?'stop':levels.includes('careful')?'careful':'none';
    return {screenshot:true,v,analysis,embedded,payees,found,confidence,weak,mismatch,proof,truncated:full.length>4096,extra:ids.length>3};
  }
  async function run(){
    if(!selected){S.ck.err='Choose a screenshot first.';return draw()}
    const id=++revision;
    Object.assign(S.ck,{loading:true,err:'',res:null});draw();
    let timer;
    try{
      const img=new Image();img.src=selected;await img.decode();
      if(id!==revision)return;
      const {canvas,qr,blur}=prepare(img);
      const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),45000)});
      const data=await Promise.race([read(canvas,id),timeout]).catch(e=>{if(!qr)throw e;return null});
      if(id!==revision)return;
      const res=await analyze(data,qr,blur);
      if(id!==revision)return;
      if(res?.proof){
        const progress=$('#ocr-progress');
        if(progress)progress.textContent='Checking payment details and image regions…';
        const visual=await PaymentProof.inspect(original,data,canvas.width,canvas.height);
        if(id!==revision)return;
        if(previousMatch===undefined)previousMatch=PaymentProof.compare(visual?.hash);
        res.proof.repeat=previousMatch;
        if(visual)delete visual.hash;
        res.proof.visual=visual;
        if(PaymentProof.suspect(res.proof))res.v='stop';
      }
      S.sel=0;S.ck.res=res;
      if(!res)S.ck.err=unreadable;
      else Activity.record(res);
    }catch{
      if(id===revision)S.ck.err='Screenshot analysis could not finish. Try a clearer crop or paste the message instead.';
    }finally{
      clearTimeout(timer);
      if(id===revision){
        revision++;worker?.terminate();worker=null;S.ck.loading=false;draw();
      }
    }
  }
  function render(r){
    const level=r.v==='stop'?'Stop and verify':r.v==='careful'?'Review before acting':'No matching warning signals';
    const items=[['Possible UPI IDs',r.found.ids],['Possible phone numbers',r.found.phones],['Amounts',r.found.amounts]];
    return `<div id="shot-result" class="stack" style="overflow-wrap:anywhere">
      <div class="verdict v-${r.v}" role="status">${ic(VI[r.v])}<div><b>${level}</b><p class="mu">OCR confidence · ${r.confidence===null?'unavailable':Math.round(r.confidence)+' / 100'}. This estimates reading quality, not fraud risk.</p></div></div>
      ${r.weak?'<div class="panel"><b>Text may be incomplete or misread.</b> Check the original or upload a sharper crop.</div>':''}
      ${r.truncated?'<p>Only the first 4,096 characters were analyzed.</p>':''}
      ${r.mismatch?'<div class="panel"><h3>Different payment addresses</h3><p>The UPI ID read from the screenshot differs from the QR destination. OCR can make mistakes. Confirm both independently before paying.</p></div>':''}
      ${r.proof?PaymentProof.render(r.proof,selected):''}
      <div class="panel"><h3>Extracted details</h3>${items.map(([k,v])=>`<p style="margin-top:8px"><b>${k}</b> · ${v.length?v.map(esc).join(' · '):'None detected'}</p>`).join('')}
      <p class="mu">Confirm spelling, digits and context against the original. No account or phone ownership was verified.</p></div>
      ${r.payees.map(p=>`<div class="panel" data-shot-payee><h3>${esc(p.id)}</h3><p>${p.syntax==='supported'?esc(p.psp||'Unknown handle')+' · Identity verification unavailable':'Payee check unavailable or format unsupported'}</p>${(p.findings||[]).map(f=>`<p>${esc(f.why)}</p>`).join('')}</div>`).join('')}
      ${r.extra?'<p>Only three possible UPI IDs were checked.</p>':''}
      ${r.embedded?`<div class="panel" data-shot-qr><h3>Embedded QR · ${r.embedded.qr.kind}</h3><p>No destination was opened or payment initiated.</p>
        ${r.embedded.qr.flags.map(f=>`<p><b>${esc(f.why)}</b> ${esc(f.action)}</p>`).join('')}
        <details class="d"><summary>Decoded content</summary><div class="msg">${esc(r.embedded.qr.raw)}</div></details></div>
        ${LinkCheck.group(r.embedded.linkChecks)}${r.embedded.analysis?ruleDetails(r.embedded.analysis)+LinkCheck.group(r.embedded.analysis.policy):''}`:''}
      ${r.analysis?'<h3>Extracted text and evidence</h3>'+result(r.analysis,true):'<p>No readable screenshot text. Only the embedded QR was checked.</p>'}
    </div>`;
  }
  addEventListener('pagehide',()=>{if(S.ck.tab==='shot')clear()});
  async function evidence(file){
    if(!file.size||file.size>10*1024*1024)throw Error();
    const [w,h]=dimensions(await file.arrayBuffer(),file.type);
    if(!w||!h||Math.max(w,h)>8192||w*h>12000000)throw Error();
    const img=new Image();img.src=URL.createObjectURL(file);
    try{
      await img.decode();
      const {canvas,blur}=prepare(img),data=await read(canvas,revision);
      if(!data?.text.trim())throw Error();
      return {text:data.text.trim().slice(0,1800),confidence:data.confidence,weak:blur||data.confidence<65};
    }finally{URL.revokeObjectURL(img.src)}
  }
  return {input,choose,run,render,clear,evidence};
})();
