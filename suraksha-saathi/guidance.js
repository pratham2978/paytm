const Guidance=(()=>{
  // Send only detector summaries and bounded message text, never image bytes or raw QR payloads.
  function summarize(r,payee,language){
    const kind=payee?'payee':r.screenshot?'screenshot':r.qr?'qr':r.link?'url':'text';
    const signals=[];
    const add=(source,id,level='info')=>{
      if(typeof id!=='string'||!/^[A-Z][A-Z0-9_]{1,55}$/.test(id))return;
      if(!signals.some(s=>s.source===source&&s.id===id&&s.level===level))signals.push({source,id,level});
    };
    const findings=(source,items=[])=>{
      for(const f of items)add(source,f.id,f.severity==='high'||f.level==='stop'?'high':'review');
    };
    const link=l=>{
      if(!l)return;
      if(l.intel?.status==='listed')add('url','URL_LISTED','high');
      if(l.unavailable||l.intel?.status==='unavailable')add('url','URL_INTEL_UNAVAILABLE','unknown');
      if(l.rdap?.status==='unavailable')add('url','REGISTRATION_UNKNOWN','unknown');
      if(l.recent)add('url','RECENT_DOMAIN','review');
      findings('url',l.findings);
      add('url','URL_CHECK');
    };
    function message(m){
      if(!m)return;
      const label=m.sms||m.label;
      if(label)add('ml',label==='unavailable'?'ML_UNAVAILABLE':label.toUpperCase(),label==='unavailable'?'unknown':'info');
      findings('rules',m.policy?.findings||m.findings);
      m.policy?.links?.forEach(link);
    }
    function scan(q){
      if(!q?.qr)return;
      findings('qr',q.qr.flags);
      if(q.qr.payment||q.qr.urls?.length||q.qr.flags?.length)add('qr','QR_PAYMENT');
      message(q.analysis);q.linkChecks?.links?.forEach(link);
    }
    function identity(p){
      findings('payee',p.findings);
      add('payee','PAYEE_UNVERIFIED','unknown');
      p.contexts?.forEach(message);
      if(p.risk==='high')add('payee','PAYEE_RISK','high');
    }
    if(r.v==='stop')add('engine','CHECKER_STOP','high');
    if(r.v==='careful')add('engine','CHECKER_REVIEW','review');
    link(r.link);
    if(payee)identity(r);
    if(r.screenshot){
      if(r.weak)add('ocr','LOW_CONFIDENCE','unknown');
      if(r.mismatch)add('ocr','ADDRESS_CONFLICT','review');
      if(r.proof){
        add('proof','PAYMENT_PROOF','review');
        add('proof','SETTLEMENT_UNKNOWN','unknown');
        if(r.proof.visual?.regions?.some(x=>x.correlated))add('proof','CORRELATED_EDIT','high');
        else if(!r.proof.visual)add('proof','VISUAL_UNAVAILABLE','unknown');
        if(r.proof.missing?.length)add('proof','INCOMPLETE_FIELDS','unknown');
        if(r.proof.issues?.length)add('proof','FIELD_CONFLICT','review');
        if(r.proof.repeat)add('proof','REPEATED_PROOF','review');
      }
      scan(r.embedded);r.payees?.forEach(identity);
    }
    if(r.qr)scan(r);else if(!payee)message(r.screenshot?r.analysis:r);
    const text=payee?'':r.qr?.payment?r.qr.fields?.get('tn'):r.screenshot||r.qr?r.analysis?.text:r.text;
    return {kind,language,text:(text||'').slice(0,4096),signals:signals.slice(0,80)};
  }
  const pending=new WeakMap();
  async function show(r,payee=false){
    const el=document.getElementById('official-guidance');
    if(!el||!r)return;
    const language=['hi','hg'].includes(lang)?lang:'en';
    if(payee&&r.assessment){
      const d=r.assessment;
      if(d.semantic.quote){
        const p=document.createElement('p');
        p.textContent='“'+d.semantic.quote+'”';el.append(p);
      }
      if(d.retrieval==='unavailable')el.textContent='Official guidance unavailable.';
      for(const row of d.citations){
        const p=document.createElement('p'),a=document.createElement('a');
        p.textContent=row.excerpt;
        a.textContent=row.agency+' · '+row.title+' ↗';
        a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';
        el.append(p,a);
      }
      return;
    }
    const payload=summarize(r,payee,language);
    if(!payload.text&&!payload.signals.length)return;
    if(pending.get(r)?.language!==language)pending.set(r,{language,result:fetch('/api/risk/analyze',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),
      signal:AbortSignal.timeout(8500)
    }).then(res=>res.ok?res.json():null).catch(()=>null)});
    const data=await pending.get(r).result;
    Activity.complete(r,data);
    if(!el.isConnected)return;
    if(!data){pending.delete(r);el.textContent='Combined analysis unavailable. The individual checks above are unchanged.';return}
    const panel=document.createElement('details');
    panel.className='panel';
    const label=document.createElement('summary');
    label.textContent=data.explanation;
    panel.append(label);
    const line=text=>{const p=document.createElement('p');p.textContent=text;panel.append(p)};
    data.actions.forEach(line);
    if(data.semantic.status!=='ok')line({en:'Rule-based explanation · AI unavailable',hi:'नियमों पर आधारित जानकारी · एआई उपलब्ध नहीं',hg:'Rules par aadharit jaankari · AI unavailable'}[language]);
    if(data.retrieval==='unavailable')line({en:'Official guidance unavailable.',hi:'आधिकारिक सलाह उपलब्ध नहीं है।',hg:'Official guidance abhi available nahi hai.'}[language]);
    if(data.semantic.quote){
      const cue={en:'Possible cue',hi:'संभावित संकेत',hg:'Possible signal'}[language];
      line(cue+' · “'+data.semantic.quote+'”');
    }
    for(const row of data.citations){
      const a=document.createElement('a');
      line(row.excerpt);
      a.textContent=row.agency+' · '+row.title+' ↗';
      a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';
      panel.append(a);
    }
    el.replaceChildren(panel);
  }
  return {show,summarize};
})();
