// No account lookup. All candidate values are transcribed, never inferred.
const PaymentProof=(()=>{
  const statusRE=/(?:payment|transaction|transfer|upi payment)\s+(?:was\s+)?(?:successful(?:ly)?|received|completed|pending|failed|declined|reversed|processing|cancelled)|paid successfully|money sent|successfully paid|भुगतान (?:सफल|विफल|लंबित)|पैसे भेजे|लेनदेन सफल/i;
  const recipientRE=/^(?:paid to|payment to|sent to|transferred to|beneficiary(?: name)?|recipient(?: name)?|payee(?: name)?|to|प्राप्तकर्ता|लाभार्थी)\s*(?:[:–-]\s*|\s+)(.+)$/i;
  const refRE=/\b(upi\s*(?:transaction|txn)?\s*(?:id|ref(?:erence)?(?:\s*(?:no\.?|number|id))?)|rrn|utr(?:\s*(?:no\.?|number))?|(?:transaction|txn)\s*(?:id|ref(?:erence)?|number|no\.?)|reference(?: number| id| no\.?)?)\s*[:#-]?\s*([a-z0-9][a-z0-9_-]{0,79})\b/i;
  const amountRE=/(?:₹|\b(?:rs\.?|inr))\s*\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:rupees|रुपये|INR\b)/ig;
  const dateRE=/\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}[- ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?[- ]\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4})\b/i;
  const timeRE=/\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?\b/i;
  const labels={amount:'Amount',recipient:'Recipient',status:'Payment status',date:'Date',time:'Time',reference:'Transaction reference'};
  const money=s=>Number(s.replace(/^[^\d]+/,'').replace(/[^\d.]/g,''));
  const key=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
  function parse(text,qr){
    // Currency symbols often OCR as letters. Require the full sentence and a digit,
    // but never reconstruct the numeric amount from a damaged currency token.
    const narrative=text.match(/\bpayment\s+of\s+[^\n]{0,10}\d[^\n]{0,22}?\s+to\s+(.{1,65}?)\s+was\s+(successful|failed|pending)\b/is);
    const response=/\btxn(?:id|ref)\b/i.test(text)&&/\b(?:responseCode|payment|upi)\b/i.test(text);
    const transactionLabel=/\b(?:upi\s+)?(?:transaction|txn)\s*(?:id|ref|number)\b/i.test(text);
    const lines=text.split(/\n/).map(x=>x.trim()).filter(Boolean);
    const fields=Object.fromEntries(Object.keys(labels).map(k=>[k,[]]));
    const issues=[];
    const refs=new Map(),states=new Set();
    function add(k,value){
      if(value&&!fields[k].some(v=>key(v)===key(value)))fields[k].push(value);
    }
    function issue(reason,value){if(!issues.some(f=>f.reason===reason))issues.push({reason,value})}
    if(narrative)add('recipient',narrative[1]);
    for(const [i,line] of lines.entries()){
      const next=lines[i+1]||'';
      const pair=line+' '+next;
      const recipient=line.match(recipientRE)?.[1]||line.match(/^(?:paid|sent|transferred)\s+(?:inr|rs\.?|₹)\s*[\d,.]+\s+to\s+(.+)$/i)?.[1]||
        (/^(paid to|recipient|sent to|payee|beneficiary|to)\s*:?$/i.test(line)?next:null);
      if(recipient&&!/^(?:amount|date|time|transaction|upi id|status)\b/i.test(recipient))add('recipient',recipient.split(/\s+(?:on|at|via|using|from)\s+|\s+(?:₹|INR|Rs\.)/i)[0]);
      if(!/\b(?:balance|fee|tax|cashback|rewards?)\b/i.test(line)){
        for(const value of line.match(amountRE)||[])add('amount',value);
        const bare=line.match(/^(?:amount|total|राशि)\s*[:=-]?\s*([\d,]+(?:\.\d{1,2})?)$/i);
        if(bare)add('amount',bare[1]);
      }
      if(/^amount\s*:?$/i.test(line)&&/^\d[\d,]*(?:\.\d{1,2})?$/.test(next))add('amount',next);
      const status=line.match(statusRE)?.[0]||line.match(/^(?:(?:payment |transaction )?status\s*[:\-]?\s*)?(success(?:ful)?|failed|pending|processing|reversed|completed|declined|cancelled|सफल|विफल|लंबित)$/i)?.[1]
        ||(response?line.match(/\bstatus["'”]?\s*[:=]\s*["'“]?(success(?:ful)?|failed|pending|failure)\b/i)?.[1]:null)
        ||(transactionLabel?line.match(/^[^\p{L}\d]{0,5}(successful|failed|pending)\b/iu)?.[1]:null)
        ||(narrative&&line.includes(narrative[2])?narrative[2]:null);
      if(status){
        add('status',status);
        states.add(/pending|processing|लंबित/i.test(status)?'pending':/declined|fail|reversed|cancelled|विफल/i.test(status)?'failed':'success');
      }
      add('date',line.match(dateRE)?.[0]);add('time',line.match(timeRE)?.[0]);
      const ref=line.match(/\b(txnId|txnRef)["'”]?\s*[:=]\s*["'“]?([a-z0-9_-]{6,80})\b/i)||line.match(refRE)||(/(?:reference|id|rrn|utr|no\.?)\s*:?$/i.test(line)?pair.match(refRE):null);
      if(ref&&!pair.includes(ref[2]+'@')&&!/^upi id$/i.test(ref[1].trim())){
        const [,tag,value]=ref;
        if(/^(?:amount|time|date|status|id|paid|to|upi|number|no)$/i.test(value))continue;
        const kind=/rrn|upi.*ref/i.test(tag)?'RRN':/utr/i.test(tag)?'UTR':key(tag);
        add('reference',value);
        if(refs.has(kind)&&refs.get(kind)!==value)issue('Different values appear for the same reference label.',value);
        refs.set(kind,value);
        if(kind==='RRN'&&!/^\d{12}$/.test(value))issue('A UPI retrieval reference normally has 12 digits. Check for OCR errors.',value);
        else if(value.length<6||/^([a-z0-9])\1{5,}$/i.test(value))issue('The reference looks short or repetitive. Formats vary by provider.',value);
      }
    }
    const marker=statusRE.exec(text)||/\b(?:paid to|payment receipt|transaction details|payment confirmation|money transferred|payment details)\b|भुगतान रसीद/i.exec(text);
    if(!marker&&!(fields.status.length&&(narrative||response||transactionLabel))&&!(fields.amount.length&&(fields.recipient.length||fields.reference.length)&&(fields.status.length||fields.reference.length)))return null;
    if(states.size>1)issue('Different payment statuses appear together. Check the latest bank entry.',fields.status.at(-1));
    if(states.has('pending')||states.has('failed'))issue('A status indicates the transaction may not have completed.',fields.status.find(x=>/pending|processing|declined|fail|reversed|cancelled|विफल|लंबित/i.test(x)));
    if(new Set(fields.amount.map(money)).size>1)issue('Multiple amounts appear. Check which is the actual payment.',fields.amount.at(-1));
    if(fields.recipient.length>1)issue('Multiple recipient labels differ. Check which recipient belongs to this payment.',fields.recipient.at(-1));
    const days=new Set();
    for(const d of fields.date){
      const normalized=d.replace(',','').split(/[ ./-]+/);
      if(/^[a-z]/i.test(d))[normalized[0],normalized[1]]=[normalized[1],normalized[0]];
      const parts=normalized.map(v=>/^[a-z]/i.test(v)?1+'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(v.slice(0,3).toLowerCase()):Number(v));
      if(parts.length!==3||parts.some(isNaN))continue;
      const [year,month,day]=parts[0]>999?[...parts]:parts.reverse();
      const when=new Date(Date.UTC(year<100?2000+year:year,month-1,day));
      if(when.getUTCDate()!==day||when.getUTCMonth()!==month-1)issue('This calendar date appears invalid in day-first or ISO format.',d);
      else days.add(when.getTime());
    }
    if(days.size>1)issue('Different dates appear. Compare the payment and posting dates.',fields.date.at(-1));
    for(const t of fields.time){
      const [hour,min,sec=0]=t.match(/\d+/g).map(Number);
      if(hour>23||min>59||sec>59||(/[ap]m/i.test(t)&&(hour<1||hour>12)))issue('Check the time format and digits.',t);
    }
    const am=qr?.fields.get('am'),pn=qr?.fields.get('pn');
    if(am&&Number.isFinite(+am)&&fields.amount.length&&!fields.amount.some(a=>money(a)===+am))
      issue('The embedded QR requests a different amount. It may refer to another transaction.',fields.amount[0]);
    if(pn&&fields.recipient.length&&!fields.recipient.some(n=>key(n)===key(pn)))
      issue('The QR label differs from the transcribed recipient. Neither is a verified banking name.',fields.recipient[0]);
    return {fields,issues,marker:marker?.[0]||fields.status[0]||fields.reference[0],missing:Object.keys(labels).filter(k=>!fields[k].length).map(k=>labels[k])};
  }

  const history=[];
  function compare(hash){
    if(!hash)return null;
    const repeat=history.some(old=>{
      let diff=0;
      for(let i=0;i<hash.length;i++)if(hash[i]!==old[i]&&++diff>5)return false;
      return true;
    });
    history.push(hash);
    if(history.length>50)history.shift();
    return repeat;
  }
  let cancel;
  function inspect(file,data,w,h){
    const lines=(data?.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines)).slice(0,80)
      .map(l=>({box:l.bbox,words:l.words.map(word=>word.bbox)}));
    return new Promise(resolve=>{
      const job=new Worker('/proof-worker.js');
      const finish=result=>{clearTimeout(timer);job.terminate();cancel=null;resolve(result)};
      const timer=setTimeout(()=>finish(null),18000);
      cancel=()=>finish(null);
      job.onmessage=e=>finish(e.data);
      job.onerror=()=>finish(null);
      job.postMessage({file,lines,w,h});
    });
  }
  function suspect(proof){
    return !!proof?.visual?.regions.some(r=>r.correlated);
  }
  function render(proof,url){
    const {fields,issues,visual:v,missing,repeat}=proof;
    const regions=v?.regions||[];
    const suspicion=suspect(proof);
    const title=suspicion?'Suspected manipulation · review required':missing.length?'Incomplete evidence':issues.length?'Inconsistent or unusual details':'Inconclusive';
    return `<div class="panel stack" data-receipt><h3>Payment claim</h3><p><b>${title}</b></p>
      <p>Settlement unverified. Confirm the credit in your own banking app or through an authorized transaction check. A screenshot cannot establish payment, fraud or how it was created.</p>
      <div class="kv" style="grid-template-columns:1fr">${Object.entries(fields).map(([k,values])=>`<div><span>${labels[k]}</span><bdi>${values.length?values.map(esc).join(' · '):'Not read'}</bdi></div>`).join('')}</div>
      ${missing.length?`<p class="mu">Incomplete evidence · ${missing.join(', ')} missing or unreadable. Cropping and OCR errors can explain this.</p>`:''}
      ${issues.map(i=>`<p data-proof-issue><bdi>${esc(i.value)}</bdi> · ${esc(i.reason)}</p>`).join('')}
      ${repeat?`<p data-repeat><b>Similar proof seen in this session.</b> This could be a resubmission or a similar layout. Compare transaction references independently.</p>`:''}
      <h3>Experimental visual checks</h3>
      ${!v?'<p>Image checks unavailable. Text findings only.</p>':`
      ${regions.length?`<div style="position:relative;max-width:540px"><img alt="Payment screenshot with numbered review regions" src="${url}" style="width:100%;display:block">${regions.map((r,i)=>`<span aria-hidden="true" style="position:absolute;left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%;outline:2px solid #e76b13"><b style="position:absolute;right:0;top:0;color:white;background:#853900;padding:0 4px;font-size:12px">${i+1}</b></span>`).join('')}</div>
      ${regions.map((r,i)=>`<p data-region><b>${i+1}.</b> ${esc(r.reason)}</p>`).join('')}`:'<p>No localized anomaly identified in the available text regions.</p>'}
      <p class="mu">${esc(v.meta)} ${esc(v.compression)} ${v.lines} OCR lines examined. Layout, styling, cropping and recompression can produce similar patterns. Visual checks are inconclusive on their own.</p>`}
      </div>`;
  }
  return {parse,inspect,compare,render,suspect,stop:()=>cancel?.()};
})();
if(typeof module!=='undefined')module.exports=PaymentProof;
