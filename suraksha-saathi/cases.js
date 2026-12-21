// Replace this adapter with an account-scoped implementation when sign-in is integrated.
function localCaseStore(prefix="record:"){
 const db=new Promise((ok,fail)=>{
   const req=indexedDB.open('saathi-recovery',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('records');
   req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
 });
 async function run(mode,fn){
   const d=await db;
   return new Promise((ok,fail)=>{
     const tx=d.transaction('records',mode),r=fn(tx.objectStore('records'));
     tx.oncomplete=()=>ok(r.result);tx.onabort=()=>fail(tx.error);
   });
 }
 const key=(async()=>{
   const get=()=>run('readonly',s=>s.get('key'));
   const existing=await get();if(existing)return existing;
   const k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   try{await run('readwrite',s=>s.add(k,'key'));return k}catch{return get()}
 })();
 const params=(id,iv)=>({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)});
 return {
   async list(){
     const k=await key;
     const all=await run('readonly',s=>s.getAll(IDBKeyRange.bound(prefix,prefix+'~')));
     return Promise.all(all.map(async({id,iv,data})=>JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params(id,iv),k,data)))));
   },
   async save(item){
     const iv=crypto.getRandomValues(new Uint8Array(12)),id=item.id;
     const data=await crypto.subtle.encrypt(params(id,iv),await key,new TextEncoder().encode(JSON.stringify(item)));
     await run('readwrite',s=>s.put({id,iv,data},prefix+id));
   },
   remove:id=>run('readwrite',s=>s.delete(prefix+id))
 };
}
const Cases=(()=>{
 const tr=(e,h,g=e)=>lang==='hi'?h:lang==='hg'?g:e;
 const title=()=>tr('My Cases','मेरे मामले','Mere cases');
 const disclaimer=()=>tr('Progress entered by you. No official status has been verified.','प्रगति आपके अनुसार है। आधिकारिक स्थिति सत्यापित नहीं है।','Updates aapne diye hain. Official status verify nahi hua.');
 const statuses=()=>[tr('Draft','मसौदा'),tr('Reported','सूचना दी','Report kiya'),tr('Following up','फ़ॉलो-अप','Follow-up'),tr('Closed locally','स्थानीय रूप से बंद','Local case closed')];
 const steps=()=>[tr('Call 1930','1930 पर कॉल करें','1930 call karein'),tr('Report at cybercrime.gov.in','cybercrime.gov.in पर रिपोर्ट करें','Portal par report karein'),tr('Contact your bank or payment provider','बैंक या भुगतान प्रदाता से संपर्क करें','Bank ko contact karein'),tr('Keep original evidence securely','मूल साक्ष्य सुरक्षित रखें','Evidence safe rakhein')];
 let store,current,failed=false,working=false;
 async function init(adapter=localCaseStore()){
   store=adapter;
   try{S.cases=(await store.list()).sort((a,b)=>b.updated-a.updated)}catch{failed=true}
   if(cur()==='overview'||(cur()==='cases'&&S.tab.cases!=='rec'))draw();
 }
 const date=n=>new Date(n).toLocaleString();
 const active=()=>S.cases.find(c=>c.id===current);
 function pending(c){
   const p=steps().concat(c.extra).filter((_,i)=>!c.done.includes(i));
   if(c.status>0&&!c.ref)p.push(tr('Record the reference if issued','संदर्भ मिला हो तो दर्ज करें','Reference mila ho toh likhein'));
   if(c.status===3)return [];
   return p;
 }
 function view(){
   const c=active();
   if(failed)return '<div role="alert">Local storage unavailable.</div>';
   if(!c)return `<div class="stack"><p class="mu">${disclaimer()}</p>${S.cases.map(x=>`<button class="panel" data-open-case="${x.id}"><b>${esc(x.title)}</b> · ${statuses()[x.status]}<br>${date(x.updated)} · ${pending(x).length} ${tr('pending','लंबित','pending')}</button>`).join('')||tr('No saved incidents','कोई मामला नहीं','Koi saved case nahi')}<button class="btn pri" data-act="ctab" data-t="rec">${t('sos')}</button></div>`;
   return `<div class="stack" id="case-editor"><button class="chip" data-case="back">← ${title()}</button>
   <p class="mu">${disclaimer()}</p><div class="g2"><div class="panel stack">
   <label>${tr('Title','शीर्षक','Naam')}<input id="case-title" maxlength="100" value="${esc(c.title)}"></label>
   <label>${tr('Complaint draft','शिकायत मसौदा','Draft')}<textarea rows="12" id="case-draft">${esc(c.draft)}</textarea></label>
   <label>${tr('My status','मेरी स्थिति','Mera status')}<select id="case-status">${statuses().map((x,i)=>`<option value="${i}" ${c.status===i?'selected':''}>${x}</option>`).join('')}</select></label>
   <label>${tr('Official reference if issued','आधिकारिक संदर्भ यदि मिला हो','Official reference agar mila ho')}<input id="case-ref" maxlength="100" value="${esc(c.ref)}"></label>
   <label>${tr('Follow-up note','फ़ॉलो-अप नोट','Follow-up note')}<textarea maxlength="800" id="case-note"></textarea></label>
   ${steps().concat(c.extra).map((s,i)=>`<label class="chk"><input type="checkbox" data-step="${i}" ${c.done.includes(i)?'checked':''}> ${s}</label>`).join('')}
   <button class="btn pri" data-case="update">${tr('Save changes','बदलाव सहेजें','Save karein')}</button>
   <button class="btn" data-case="export">${tr('Export saved report','सहेजी रिपोर्ट डाउनलोड करें','Saved report download karein')}</button>
   <button class="btn dng" data-case="delete">${tr('Delete','हटाएँ','Delete')}</button></div>
   <div class="stack"><div class="panel stack"><h3>${tr('Pending actions','लंबित कार्य','Pending steps')}</h3>
   ${pending(c).map(p=>'<p>• '+esc(p)+'</p>').join('')||'—'}
   ${c.status!==3?c.advice.map(s=>'<p>'+esc(s)+'</p>').join(''):''}
   ${c.sources.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.agency+' · '+x.title)} ↗</a>`).join('')}</div>
   <div class="panel stack"><h3>${tr('Timeline','घटनाक्रम','Timeline')}</h3>${c.events.slice().reverse().map(e=>`<p>${esc(eventText(e))}</p>`).join('')}</div></div></div></div>`;
 }
 const eventText=e=>[date(e.time),statuses()[e.status],e.ref,e.note,...e.done.map(i=>'✓ '+(steps()[i]||active()?.extra[i-4]||''))].filter(Boolean).join(' · ');
 async function save(c,note=''){
   c.updated=Date.now();c.events.push({time:c.updated,status:c.status,ref:c.ref,note,done:c.done});
   await store.save(c);S.cases=[c,...S.cases.filter(x=>x.id!==c.id)];current=c.id;S.tab.cases='mine';draw(true);
 }
 async function create(draft,a,extra){
   if(working)return;
   working=true;
   try{
     const advice=[...(a.actions||[]).slice(1)];
     if(a.semantic?.request==='secure')advice.push(tr('Ask the bank to secure account access.','बैंक से खाता सुरक्षित कराएँ।','Bank se account secure karwayein.'));
     if(a.semantic?.request==='trace')advice.push(tr('Ask your provider to trace the transfers.','प्रदाता से लेनदेन की जाँच करवाएँ।','Provider se transfer trace karwayein.'));
     await save({id:crypto.randomUUID(),title:t('sos')+' · '+date(Date.now()),draft,status:0,ref:'',events:[],done:[],extra,advice,sources:a.citations});
     return true;
   }catch{alert('Could not save locally. Download your draft.')}finally{working=false}
 }
 document.addEventListener('click',async e=>{
   const b=e.target.closest('[data-case],[data-open-case]');if(!b||working)return;
   if(b.dataset.openCase){current=b.dataset.openCase;return go('cases','mine')}
   const c=active(),a=b.dataset.case;if(!c)return;
   if(a==='back'){current=null;return draw()}
   working=true;
   try{
     if(a==='delete'&&confirm(tr('Delete this local case?','यह मामला हटाएँ?','Local case delete karein?'))){
       await store.remove(c.id);S.cases=S.cases.filter(x=>x.id!==c.id);current=null;draw();
     }
     if(a==='update'){
       const read=id=>Recovery.scrub($('#case-'+id).value.trim());
       await save({...c,title:read('title')||c.title,draft:read('draft'),ref:read('ref'),status:Number(read('status')),events:[...c.events],done:$$('[data-step]:checked').map(x=>Number(x.dataset.step))},read('note'));
     }
     if(a==='export')Recovery.download([c.title,disclaimer(),c.draft,...c.events.map(eventText),...pending(c),...c.advice,...c.sources.map(x=>x.url)].join('\n\n'));
   }catch{alert('Local case operation failed.')}finally{working=false}
 });
 return {view,title,init,create,statuses};
})();


// Persist only structured detector codes. Never serialize an entire checker result.
const Activity=(()=>{
 const tr=(en,hi,hg=en)=>lang==='hi'?hi:lang==='hg'?hg:en;
 const title=()=>tr('Protection activity','सुरक्षा गतिविधि','Protection history');
 const types=()=>({text:tr('Message','संदेश'),url:tr('Link','लिंक'),qr:'QR',payee:t('payee'),screenshot:tr('Screenshot','स्क्रीनशॉट')});
 const levels=()=>({high:tr('High risk','उच्च जोखिम','High risk'),review:tr('Review','जाँचें','Verify karein'),inconclusive:tr('Inconclusive','अनिर्णीत','Confirm nahi hua')});
 const refs=new WeakMap();
 let store,queue=Promise.resolve(),failure=false,level='all';
 function refresh(){
   if(cur()==='overview'||(cur()==='cases'&&S.tab.cases==='act'))draw();
 }
 function init(){
   store=localCaseStore('activity:');
   queue=store.list().then(rows=>{
     const known=new Set(S.act.map(x=>x.id));
     S.act.push(...rows.filter(r=>!known.has(r.id)));
     S.act.sort((a,b)=>b.time-a.time);refresh();
   }).catch(()=>{failure=true;refresh()});
 }
 function persist(item){
   queue=queue.then(()=>store.save(item)).catch(()=>{failure=true;refresh()});
 }
 function classify(item,data){
   if(data?.risk==='high')item.risk='high';
   if(data?.risk==='review'&&item.risk!=='high')item.risk='review';
   for(const f of data?.signals||[]){
     if(!/^[A-Z][A-Z0-9_]{1,55}$/.test(f.id)||f.id.startsWith('CHECKER_'))continue;
     if(f.level==='unknown')item.limits.push(f.id);
     if(['high','review'].includes(f.level)||f.id==='LIKELY_SPAM')item.flags.push(f.id);
   }
   if(data?.semantic?.status==='ok'&&['credential_request','payment_pressure','impersonation','deceptive_link','investment_lure','payment_claim'].includes(data.semantic.intent))item.flags.push(data.semantic.intent.toUpperCase());
   if(data?.semantic&&!['ok','skipped'].includes(data.semantic.status))item.limits.push('AI_UNAVAILABLE');
   if(data?.retrieval==='unavailable')item.limits.push('GUIDANCE_UNAVAILABLE');
   item.flags=[...new Set(item.flags)];item.limits=[...new Set(item.limits)];
 }
 function record(r,payee=false){
   if(refs.has(r))return;
   const info=Guidance.summarize(r,payee,'en');
   const item={id:crypto.randomUUID(),time:Date.now(),kind:info.kind,risk:r.v==='stop'?'high':r.v==='careful'?'review':'inconclusive',flags:[],limits:[]};
   classify(item,r.assessment||info);
   refs.set(r,item);S.act.unshift(item);persist(item);
 }
 function complete(r,data){
   const item=refs.get(r);
   if(!item||!S.act.includes(item))return;
   if(data)classify(item,data);else item.limits=[...new Set([...item.limits,'COMBINED_CHECK_UNAVAILABLE'])];
   persist(item);refresh();
 }
 const when=x=>new Date(x.time).toLocaleString();
 const summary=x=>`<b>${types()[x.kind]} · ${levels()[x.risk]}</b><div class="mu">${when(x)}</div>`;
 const empty=()=>tr('No matching checks.','कोई जाँच नहीं मिली।','Koi check nahi mila.');
 function recent(){
   return `<h3>${title()}</h3>${failure?'<p>Local history unavailable</p>':''}${S.act.slice(0,3).map(x=>`<div class="item">${ic(x.risk==='high'?'inter':'warn')}<div>${summary(x)}</div></div>`).join('')||empty()}`;
 }
 const codes=a=>a.map(x=>esc(x.toLowerCase().replaceAll('_',' '))).join(' · ');
 function view(){
   const rows=S.act.filter(x=>(S.filter==='all'||x.kind===S.filter)&&(level==='all'||level===x.risk));
   const options=(data,value)=>Object.entries({all:tr('All','सभी','Sab'),...data}).map(([k,v])=>`<option value="${k}" ${value===k?'selected':''}>${v}</option>`).join('');
   return `<div class="stack"><div class="panel stack"><h3>${title()}</h3>
   <p class="mu">${failure?'Storage unavailable. History may be incomplete.':tr('Stored in this browser profile. Other people using this profile can view it.','इस ब्राउज़र प्रोफ़ाइल के अन्य उपयोगकर्ता इतिहास देख सकते हैं।','Is profile ke users history dekh sakte hain.')}</p>
   <div class="g2"><label>${tr('Checker','जाँच')}<select id="activity-type">${options(types(),S.filter)}</select></label><label>${tr('Risk','जोखिम')}<select id="activity-risk">${options(levels(),level)}</select></label></div>
   ${rows.map(x=>`<details class="item d"><summary>${summary(x)}</summary>
   <p>${tr('Signals','संकेत')} · ${codes(x.flags)||'—'}</p><p class="mu">${tr('Limitations','सीमाएँ')} · ${codes(x.limits)||'—'}</p>
   <div class="row">${lnk('cases','rec',t('sos'))}<button class="btn" data-delete-check="${x.id}">${tr('Delete','हटाएँ')}</button></div></details>`).join('')||empty()}
   <div class="row">${lnk('protection','check',t('check'),'pri')}${lnk('protection','payee',t('payee'))}</div></div>
   <div class="panel stack"><h3>${Cases.title()}</h3><p class="mu">${tr('User-reported progress · unverified','आपके अनुसार प्रगति · असत्यापित','Aapke updates · unverified')}</p>
   ${S.cases.slice(0,3).map(c=>`<button class="btn" data-open-case="${c.id}">${esc(c.title)} · ${Cases.statuses()[c.status]}</button>`).join('')}
   </div></div>`;
 }
 document.addEventListener('change',e=>{
   if(e.target.id==='activity-type'){S.filter=e.target.value;draw()}
   if(e.target.id==='activity-risk'){level=e.target.value;draw()}
 });
 document.addEventListener('click',e=>{
   const id=e.target.dataset.deleteCheck;
   if(!id||!confirm(tr('Delete this check?','यह जाँच हटाएँ?')))return;
   const item=S.act.find(x=>x.id===id);if(!item)return;
   S.act=S.act.filter(x=>x!==item);draw();
   queue=queue.then(()=>store.remove(id)).catch(()=>{S.act.unshift(item);failure=true;refresh()});
 });
 return {init,title,view,recent,record,complete};
})();
