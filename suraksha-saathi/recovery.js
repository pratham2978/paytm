// Shared with the recovery branch of the risk service. Never forward arbitrary tokens.
const SosPolicy=(()=>{
 const restricted=/[#$@^*\x60’~|!]/u;
 const words=s=>s.toLowerCase().match(/[\p{L}\p{M}]+/gu)||[];
 const vocabulary=new Set(words(`got stating stated informed indicated subsequently later following requested contact contacted about regarding appeared pretending claiming identified themselves immediately afterwards declined provided disclose disclosed reveal refused details attempted assistance message via telephone representative individual person providing asked instructed required requesting request received financial identity personal private information to under notification application believe concerned matter told explained verified allegedly said that can does a an the this that it was were is are am be been being i me my we our us they them their he she his her him someone person stranger caller agent representative officer posing as claimed claiming from bank support customer care government police merchant seller buyer company service account wallet online social media app website phone mobile number email called received contacted sent message text call link clicked opened visited shared entered asked told said requested demanded instructed to for of by at in on with into through via over about and or but after before then when later again first next also only immediately urgent urgently blocked block would could should will if did do not never without no any permission consent authorised authorized unauthorized unauthorised know recognize noticed found saw realized realised suspected suspect believe appeared suspicious fraud scam reported report tried contact reply responded stopped answering refused help complaint payment receipt confirmation paid pay transfer transferred sent money amount debited debit credited credit balance transaction transactions charges fee fees advance refund cashback prize reward offer job investment order delivery product request collect qr code scan scanned upi pin otp password kyc verification verify update details information secure access complete completed approved approve cancelled failed pending successful lost loss screen screenshot evidence saved kept have had has asked provide share give make made more another multiple further still until now nothing anything happened actually required necessary refundable processing possible promised return returns promised did not get back receive goods services promised issue resolve close check checked statement immediately threatened arrest digital
 mujhe mere mera maine se par ek ka ki ke ne aur phir nahi nahin hua hui tha thi hai hain ko paise bheje diya bola aaya aayi manga maanga kiya liya gaya gayi baad mein mila mili bataya naam bank karne liye kaha
 मुझे मेरे मेरा मैंने से पर एक का की के ने और फिर नहीं हुआ हुई था थी है हैं को पैसे भेजे दिया बोला आया आई मांगा माँगा किया लिया गया गई बाद में मिला मिली बताया नाम बैंक करने लिए कहा फोन कॉल संदेश लिंक भुगतान खाता खाते राशि जमा निकासी ओटीपी पिन जानकारी साझा धोखाधड़ी किया जाँच शिकायत भुगतान तुरंत बंद संपर्क व्यक्ति`));
 function protect(s){
   return s.normalize('NFKC').toLowerCase()
    .replace(/\b(did|do|does|have|has|had|was|were|would|could|should|is|are)n['’]?t\b/g,'$1 not')
    .replace(/\b(?:cannot|can['’]?t)\b/g,'can not')
    .replace(/(?:https?:\/\/|www\.)\S+|\S*@\S+|\S*[\p{N}_]\S*/gu,' [private] ')
    .replace(/[^.।,?\s]+/gu,w=>vocabulary.has(w)?w:'[private]').replace(/(?:\[private\]\s*)+/g,'[private] ').replace(/\s+/g,' ').trim();
 }
 const length=s=>Array.from(s.trim().replace(/\s+/gu,' ')).length;
 const compatible=s=>length(s)>=200&&!restricted.test(s);
 const sufficient=s=>compatible(s)&&new Set(words(s)).size>=12;
 function grounded(s,input){
   if(typeof s!=='string'||s.length>2000||!sufficient(s)||/[\p{N}\[\]<>]/u.test(s))return false;
   const source=words(input),allowed=new Set([...source,...words('a an the to of for on at in by and with this that my me i was were is as from had have been regarding incident following subsequently concerning during thereafter')]);
   for(const pair of ['got received','phone telephone','person individual','asked requested','through via','then subsequently','told informed','share disclose','shared disclosed','after following','said stated','later afterwards','app application','link hyperlink']){
     const synonyms=pair.split(' ');
     if(synonyms.some(w=>allowed.has(w)))for(const w of synonyms)allowed.add(w);
   }
   
   if(words(s).join(' ')===source.join(' '))return false;
   const events=t=>t.filter(w=>/^(?:paid|sent|debited|credited|transferred|approved|cancelled|lost|opened|clicked|entered|received|got|shared|disclosed|not|never|without|no|नहीं|nahi|nahin)$/.test(w)).map(w=>w==='got'?'received':w==='disclosed'?'shared':w).join();
   if(events(words(s))!==events(source))return false;
   return words(s).every(w=>allowed.has(w))&&new Set(words(s)).size>=new Set(source).size*.6;
 }
 return {protect,restricted,length,compatible,sufficient,grounded};
})();
if(typeof module!=='undefined')module.exports=SosPolicy;

const Recovery=typeof document==="undefined"?null:(()=>{
 const tr=(e,h,g=e)=>lang==='hi'?h:lang==='hg'?g:e;
 const blank=()=>({provider:'',time:'',amount:'',to:'',ref:'',date:'',notes:'',status:''});
 let edited=null,rows=[blank()],description='',assessment=null,busy=false,version=0,error='';
 const fields=()=>({provider:tr('Bank, wallet or merchant','बैंक, वॉलेट या व्यापारी'),amount:tr('Fraud amount (₹)','धोखाधड़ी की राशि (₹)'),to:tr('Recipient · optional','प्राप्तकर्ता · वैकल्पिक','Kisko bheja · optional'),ref:tr('Transaction ID / UTR · 12 digits','यूटीआर / संदर्भ'),date:tr('Transaction date · DD/MM/YYYY','लेनदेन की तारीख · DD/MM/YYYY'),time:tr('Transaction time · HH:MM','लेनदेन का समय · HH:MM'),notes:tr('Evidence excerpt · optional','साक्ष्य का अंश · वैकल्पिक','Evidence text · optional')});
 const bank=()=>tr('Contact your bank or payment provider immediately through its official app.','तुरंत आधिकारिक ऐप से अपने बैंक या भुगतान प्रदाता से संपर्क करें।','Official app se bank ya payment provider ko turant contact karein.');
 const action=()=>tr('Call 1930 and report at cybercrime.gov.in.','1930 पर कॉल करें और cybercrime.gov.in पर रिपोर्ट करें।','1930 call karein aur cybercrime.gov.in par report karein.');
 const warning=()=>tr('Draft only. Nothing submitted. Recovery is not guaranteed.','केवल मसौदा। कोई शिकायत दर्ज नहीं हुई। वसूली की गारंटी नहीं है।','Sirf draft hai. Submit nahi hua. Recovery guaranteed nahi hai.');
 const tx=()=>tr('Transaction','लेनदेन','Transaction');
 const desc=()=>tr('What happened?','क्या हुआ?','Kya hua?');
 const checklist=()=>[action(),bank(),...rows.flatMap((r,i)=>{
   const missing=Object.keys(fields()).filter(k=>!['notes','to'].includes(k)&&!validField(k,r[k]));
   return missing.length?[tx()+' '+(i+1)+' · '+tr('Check your statement for','स्टेटमेंट में देखें','Statement mein dekhein')+' '+missing.map(k=>fields()[k]).join(', ')]:[];
 }),rows.some(r=>r.status)?tr('Keep the original screenshots privately.','मूल स्क्रीनशॉट सुरक्षित रखें।','Original screenshots sambhal kar rakhein.'):tr('Save receipts and messages.','रसीदें और संदेश सुरक्षित रखें।','Receipts aur messages save karein.'),
 ...(assessment?.semantic?.intent==='credential_request'?[tr('Ask the bank to secure account access.','बैंक से खाते की सुरक्षा के लिए कहें।','Bank se account secure karwayein.')]:[])];
 let meta={},portal='',fileError='',photoError='';
 const incidentFields=()=>[['day',tr('Incident date','घटना की तारीख')],['clock',tr('Incident time','घटना का समय')]];
 const optional=()=>Object.entries({
   sites:tr('Suspected URLs','संदिग्ध वेबसाइट'),handles:tr('Social media handles','सोशल मीडिया हैंडल'),
   mobile:tr('Suspect mobile','संदिग्ध का मोबाइल'),email:tr('Email','ईमेल'),account:tr('Bank account number','खाता संख्या'),
   address:tr('Address','पता'),other:tr('Other identification documents available · types only','अन्य पहचान दस्तावेज · केवल प्रकार')
 });
 function validField(k,value){
   const v=value.trim();
   if(k==='ref')return /^\d{12}$/.test(v);
   if(k==='amount')return /^(?:INR\s*|Rs\.?\s*|₹\s*)?(?:\d{1,12}|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/i.test(v)&&/[1-9]/.test(v);
   if(k==='date'){
     const m=v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
     if(m){const [,d,b,y]=m.map(Number),date=new Date(y,b-1,d);return date.getFullYear()===y&&date.getMonth()===b-1&&date.getDate()===d}
     const p=PaymentProof.parse('Payment receipt\nDate '+v);
     return !!p?.fields.date.includes(v)&&!p.issues.length;
   }
   if(k==='time')return /^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*[ap]m)$/i.test(v);
   return !!v;
 }
 const idLabel=()=>tr('National ID ready · JPG/JPEG/PNG ≤ 5 MB. Upload directly on the official portal only.','राष्ट्रीय पहचान पत्र तैयार · JPG/JPEG/PNG ≤ 5 MB। केवल सरकारी पोर्टल पर अपलोड करें।');
 const evidenceLabel=()=>tr('All relevant evidence ready · ≤ 10 MB per file','सभी साक्ष्य तैयार · प्रति फ़ाइल ≤ 10 MB');
 const portalLabel=()=>tr('Portal incident description','पोर्टल हेतु घटना विवरण','Portal ke liye incident details');
 const missingLabel=()=>tr('Missing or needs correction','अधूरा या सुधार आवश्यक','Missing ya correction chahiye');
 function requirements(){
   const body=assessment?portal:description;
   return [...incidentFields().map(([k,v])=>[v,!!meta[k]]),
     [portalLabel()+' · '+SosPolicy.length(body)+'/200 '+tr('minimum','न्यूनतम'),SosPolicy.compatible(body)],
     ...rows.flatMap((r,i)=>Object.entries(fields()).filter(([k])=>!['notes','to'].includes(k)).map(([k,v])=>[tx()+' '+(i+1)+' · '+v,validField(k,r[k])])),
     [idLabel(),meta.id],[evidenceLabel(),meta.evidence&&!fileError&&!rows.some(r=>r.oversize)]];
 }
 function readiness(){
   const body=assessment?portal:description;
   const issue=SosPolicy.restricted.test(body)?tr('Remove restricted characters','प्रतिबंधित अक्षर हटाएँ')+' # $ @ ^ * &#96; ’ ~ | !':
     !SosPolicy.sufficient(body)?tr('Explain how it started, what was requested, your response and what happened next. Use only known facts.','शुरुआत, माँग, आपकी प्रतिक्रिया और परिणाम लिखें। केवल ज्ञात तथ्य दें।','Kaise shuru hua, kya maanga, aapne kya kiya aur phir kya hua?'):'';
   return '<p role="status">'+issue+'</p>'+[false,true].map(ok=>{
     const lines=requirements().filter(([,done])=>!!done===ok);
     return lines.length?'<b>'+(ok?tr('Completed','पूरा'):missingLabel())+'</b>'+lines.map(([v])=>'<p>'+esc(v)+'</p>').join(''):'';
   }).join('');
 }
 function refresh(){
   $('#sos-ready').innerHTML=readiness();$('#sos-list').innerHTML=list();
   const copy=$('[data-sos=copy]');if(copy)copy.disabled=!SosPolicy.compatible(portal);
 }
 function reset(){meta={};fileError=photoError=portal='';edited=null;rows=[blank()];description=''}
 function packageDraft(){
   return [scrub($('#draft').value),portalLabel()+(SosPolicy.compatible(portal)?'':' · '+missingLabel()),scrub(portal)].join('\n\n');
 }
 function report(){
   const a=assessment?.semantic;
   const category={
    credential_request:tr('Credential request','गोपनीय जानकारी की माँग','Secret code ki demand'),
    payment_pressure:tr('Payment pressure','भुगतान का दबाव','Payment ka pressure'),
    impersonation:tr('Impersonation','झूठी पहचान','Fake identity'),
    deceptive_link:tr('Misleading link','भ्रामक लिंक','Fake link'),
    investment_lure:tr('Investment lure','निवेश का लालच','Investment ka laalach'),
    payment_claim:tr('Payment claim','भुगतान का दावा','Payment ka daava')
   }[a?.intent];
   const closing=a?.request==='trace'?tr('Please investigate and trace any related transfers.','कृपया जाँच करें और संबंधित लेनदेन का पता लगाएँ।','Kripya related transfers trace karein.'):
   a?.request==='secure'?tr('Please investigate and help secure my account.','कृपया जाँच करें और मेरा खाता सुरक्षित करने में मदद करें।','Please jaanch karke mera account secure karein.'):
   tr('Please review this incident and advise on next steps.','कृपया घटना की जाँच करें और आगे की प्रक्रिया बताएँ।','Kripya jaanch karein aur agle steps batayein.');
   return [warning(),tr('Subject · Suspected financial fraud','विषय · संभावित वित्तीय धोखाधड़ी','Subject · Financial fraud ka shak')+(category?' · '+category:''),
    incidentFields().map(([k,v])=>meta[k]?v+' · '+meta[k]:'').filter(Boolean).join('\n'),
    a?.portal||description.trim(),...rows.flatMap((r,i)=>[tx()+' '+(i+1),...Object.entries(fields()).filter(([k])=>k!=='notes'&&r[k].trim()).map(([k,v])=>v+' · '+r[k].trim())]),
    closing].filter(Boolean).join("\n\n");
 }
 function appendix(){return [assessment?.explanation,...(assessment?.citations||[]).map(c=>c.agency+" · "+c.url),
    tr('Recovery checklist','अगले कदम','Recovery steps'),...checklist().map(x=>'☐ '+x)].filter(Boolean).join('\n\n');
 }
 function view(){
   const disabled=busy?'disabled':'';
   return `<div class="stack" id="sos"><div class="sos"><h2>${t('sos')}</h2><p>${bank()}</p><div class="row"><a class="btn dng" href="tel:1930">${t('call')}</a><a class="btn" href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">cybercrime.gov.in ↗</a></div></div>
   <div class="g2"><div class="stack"><div class="panel stack"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3>1. ${desc()}</h3><button class="chip" data-sos="demo">${tr('Fill Demo Values','डेमो विवरण भरें','Demo values bharein')}</button></div>
   ${incidentFields().map(([k,v])=>`<label>${v}<input type="${k==='day'?'date':'time'}" data-meta="${k}" value="${esc(meta[k]||'')}" ${disabled}></label>`).join('')}
   <textarea aria-label="${desc()}" data-sos-key="description" maxlength="1600" rows="4" ${disabled}>${esc(description)}</textarea>
   <p class="mu">${tr('Exclude PINs, OTPs and private identifiers. Only filtered words go to AI. Review for omissions. Review all OCR fields before drafting.','पिन, ओटीपी और निजी विवरण न लिखें। एआई को केवल छिपाए गए विवरण वाला वर्णन भेजा जाता है। सभी फ़ील्ड जाँचें।','PIN, OTP aur private details na likhein. AI ko masked description jayegi. OCR fields check karein.')}</p></div>
   ${rows.map((r,i)=>`<div class="panel stack" data-row="${i}"><h3>${tx()} ${i+1}</h3>
   <label class="drop"><input type="file" accept="image/png,image/jpeg" data-ocr="${i}" ${disabled}>${ic('up')}${tr('Read screenshot','स्क्रीनशॉट पढ़ें','Screenshot padhein')} · PNG/JPEG ≤ 10 MB</label>
   <p class="mu">${esc(r.status)}</p>
   ${Object.entries(fields()).map(([k,v])=>`<label>${v}${k==='notes'?`<textarea rows="3" data-sos-key="notes" maxlength="1800" ${disabled}>${esc(r.notes)}</textarea>`:`<input data-sos-key="${k}" value="${esc(r[k])}" maxlength="160" ${disabled}>`}</label>`).join('')}
   ${rows.length>1?`<button class="btn" data-remove="${i}" ${disabled}>${tr('Remove','हटाएँ','Hatayein')}</button>`:''}</div>`).join('')}
   <button class="btn" data-sos="add" ${disabled}>+ ${tx()}</button>
   <div class="panel stack">${[['id',idLabel()],['evidence',evidenceLabel()]].map(([k,v])=>`<label><input style="width:auto" type="checkbox" data-meta="${k}" ${meta[k]?'checked':''}> ${v}</label>`).join('')}
   <label>${tr('Check evidence sizes locally · optional, exclude ID','साक्ष्य का आकार यहाँ जाँचें · वैकल्पिक, पहचान पत्र न चुनें')}<input type="file" multiple data-size="evidence"></label><p id="file-status">${esc(fileError||meta.fileStatus||'')}</p></div>
   <details class="panel"><summary>${tr('Optional suspect details · download only','वैकल्पिक संदिग्ध विवरण · केवल डाउनलोड')}</summary>
   ${optional().map(([k,v])=>`<label>${v}<input data-meta="${k}" maxlength="300" value="${esc(meta[k]||'')}"></label>`).join('')}
   <label>${tr('Check suspect photo locally','संदिग्ध का फोटो जाँचें')} · JPG/JPEG/PNG ≤ 5 MB<input type="file" accept="image/jpeg,image/png" data-size="photo"></label><p id="photo-status">${esc(photoError||meta.photo||'')}</p></details></div>
   <div class="stack"><div class="panel stack"><h3>2. ${tr('Complaint draft','शिकायत का मसौदा','Complaint draft')}</h3><p>${warning()}</p>
   <p>${tr('Report immediately even if details are missing. Review all facts before using the draft.','विवरण अधूरे हों तब भी तुरंत रिपोर्ट करें। मसौदा जाँचें।','Details incomplete hon tab bhi turant report karein. Draft check karein.')}</p>
   <button data-sos="prepare" class="btn pri" ${disabled}>${busy?'…':tr('Prepare draft','मसौदा बनाएँ','Draft banayein')}</button>
   <p role="status">${esc(error)}</p>
   ${assessment?`<label>${portalLabel()}<textarea id="portal-description" rows="7">${esc(portal)}</textarea></label>
   <button class="btn" data-sos="copy" ${SosPolicy.compatible(portal)?'':'disabled'}>${tr('Copy Incident Description','घटना विवरण कॉपी करें')}</button><p id="copy-status" role="status"></p>
   <textarea id="draft" rows="16">${esc(edited??report())}</textarea><p class="mu">${tr("Encrypted on this browser. Anyone using this profile can open saved drafts. Raw evidence stays out of saved cases.","इस ब्राउज़र प्रोफ़ाइल में सहेजे मसौदे देखे जा सकते हैं। मूल साक्ष्य सहेजे नहीं जाते।","Is browser profile mein saved drafts dikhte hain. Raw evidence save nahi hota.")}</p><button class="btn pri" data-sos="save">${tr("Save to My Cases","मेरे मामलों में सहेजें","Case save karein")}</button><button class="btn" data-sos="download">${tr('Download report','रिपोर्ट डाउनलोड करें','Report download karein')}</button>
   <p>${esc(assessment.explanation||'')}</p>
   ${assessment.citations.map(c=>`<p>${esc(c.excerpt)} <a target="_blank" rel="noopener noreferrer" href="${esc(c.url)}">${esc(c.agency)} ↗</a></p>`).join('')}`:''}
   <div id="sos-ready">${readiness()}</div>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="chip" data-sos="demo">${tr('Fill Demo Values','डेमो विवरण भरें','Demo values bharein')}</button><button class="chip" data-sos="clear">${tr('Clear details','विवरण मिटाएँ','Details clear karein')}</button></div></div>
   <div class="panel stack"><h3>${tr('Recovery checklist','अगले कदम','Recovery steps')}</h3><div id="sos-list">${list()}</div></div>
<div class="panel stack"><h3>${tr('Your buffer','आपकी बचत','Savings buffer')}</h3><p>${tr('Estimated days of savings','बचत के अनुमानित दिन','Estimated savings days')} · ${d1(rw())}</p>
<button class="btn" data-sos="buffer">${S.lossOn?tr('Remove loss from buffer','बचत से नुकसान हटाएँ'):tr('Include entered amounts in loss estimate','नुकसान के अनुमान में राशि जोड़ें')}</button></div></div></div></div>`;
 }
 function list(){return checklist().map(x=>`<p>• ${esc(x)}</p>`).join('')}

 const scrub=s=>s.replace(/(?:otp|pin|cvv|password|ओटीपी|पिन)\s*[:=-]?\s*[\p{N} -]{3,}/giu,'[redacted]');
 const mask=s=>scrub(s).replace(/(?:\p{N}[\s-]*){4,}/gu,'[redacted] ').replace(/\S+@\S+|https?:\/\/\S+/gi,'[redacted]');
 document.addEventListener('input',e=>{
   if(e.target.id==='portal-description'){portal=e.target.value;$('#copy-status').textContent='';refresh();return}
   const key=e.target.dataset.meta;
   if(key){
     meta[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;
     if(incidentFields().some(([k])=>k===key)&&assessment){assessment=null;error='';draw()}else refresh();
     return;
   }
   if(e.target.id==="draft"){edited=e.target.value;return}const k=e.target.dataset.sosKey;if(!k)return;
   if(k==='description')description=e.target.value;
   else rows[e.target.closest('[data-row]').dataset.row][k]=e.target.value;
   if(assessment){assessment=null;error='';const pos=e.target.selectionStart;const index=[...document.querySelectorAll('[data-sos-key]')].indexOf(e.target);draw();const n=document.querySelectorAll('[data-sos-key]')[index];n.focus();n.setSelectionRange(pos,pos)}
   else refresh();
 });
 document.addEventListener('change',async e=>{
   if(e.target.dataset.size){
     const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
     const ok=tr('Size checked','आकार जाँचा');
     if(e.target.dataset.size==='photo'){
       const f=files[0];meta.photo='';
       photoError=tr('Use JPG/JPEG/PNG ≤ 5 MB','JPG/JPEG/PNG ≤ 5 MB चुनें');
       if(f.size&&f.size<=5*1024**2&&/\.(jpe?g|png)$/i.test(f.name)){
         const state=meta;
         try{const img=await createImageBitmap(f);img.close();if(state!==meta)return;
           const header=new Uint8Array(await f.slice(0,3).arrayBuffer());
           if(state!==meta)return;
           if(/\.png$/i.test(f.name)?header[0]===137&&header[1]===80&&header[2]===78:header[0]===255&&header[1]===216&&header[2]===255){meta.photo=ok;photoError=''}
         }catch{}
       }
       if($('#photo-status'))$('#photo-status').textContent=photoError||meta.photo;
     }else{
       fileError=files.some(f=>!f.size||f.size>10*1024**2)?tr('Replace empty or oversized files · 10 MB maximum each','खाली या 10 MB से बड़ी फ़ाइल बदलें'):'';
       meta.fileStatus=ok+' · '+files.length;
       $('#file-status').textContent=fileError||meta.fileStatus;refresh();
     }
     return;
   }
   const i=e.target.dataset.ocr,file=e.target.files?.[0];if(i===undefined||!file||busy)return;
   rows[i].oversize=file.size>10*1024**2;
   if(rows[i].oversize){error=tr('Maximum 10 MB per file','प्रति फ़ाइल अधिकतम 10 MB');draw();return}
   const id=++version;busy=true;assessment=null;error='OCR…';draw();
   try{
     const d=await Screenshot.evidence(file);if(id!==version)return;
     const f=PaymentProof.parse(d.text)?.fields||{},r=rows[i];
     r.status='OCR '+Math.round(d.confidence)+'% · '+tr('Check against original','मूल से मिलाएँ','Original se check karein');
     const single=k=>f[k]?.length===1?f[k][0]:'';
     if(!d.weak){
       r.amount||=single('amount');r.to||=single('recipient');r.ref||=single('reference');
       r.date||=single('date');r.time||=single('time');
     }
     const values=Object.values(f).flat();r.notes=mask(d.text.split('\n').filter(line=>d.weak||!values.some(v=>line.includes(v))).join('\n'));error='';
   }catch{if(id===version)error=tr('Unreadable image. Enter details manually.','चित्र नहीं पढ़ पाए। विवरण खुद भरें।','Image clear nahi hai. Details khud bharein.')}
   finally{if(id===version){busy=false;draw()}}
 });
 document.addEventListener('click',async e=>{
   const b=e.target.closest('[data-sos],[data-remove]');if(!b)return;
   const a=b.dataset.sos;
   if(a==='copy'){
     if(!SosPolicy.compatible(portal))return;
     const status=$('#copy-status');
     try{await navigator.clipboard.writeText(portal.trim());status.textContent=tr('Copied','कॉपी हुआ')}
     catch{$('#portal-description')?.select();status.textContent=tr('Select and copy manually','चुनकर कॉपी करें')}
     return;
   }
   if(a==='buffer'){
 const sum=rows.reduce((n,r)=>n+(Number(r.amount.replace(/^(?:INR|Rs\.?|₹)\s*/i,'').replaceAll(',',''))||0),0);
 if(S.lossOn||sum>0&&Number.isFinite(sum)){S.lossOn=!S.lossOn;S.loss=S.lossOn?sum:0;draw()}return;
}
if(a==='save'&&assessment){
     const draft=packageDraft();
     if(await Cases.create(draft,assessment,requirements().filter(([,ok])=>!ok).map(([label])=>missingLabel()+' · '+label))){
       assessment=null;reset();error='';version++;
     }
     return;
   }
   if(a==='download'&&assessment){
     download([packageDraft(),...optional().filter(([k])=>meta[k]).map(([k,v])=>v+' · '+scrub(meta[k])),meta.photo?'Photo · '+meta.photo:'',...requirements().map(([v,ok])=>(ok?'☑ ':'☐ ')+v),...rows.map(r=>scrub(r.notes)),appendix()].join('\n\n'));return;
   }
   const id=++version;assessment=null;error='';busy=false;
   if(a==='clear'){reset();S.loss=0;S.lossOn=false}
   if(a==='demo'){
     description='I received a phone call from someone claiming to be bank customer care support regarding KYC verification for my account. They asked me to click a link and approve a UPI collect request to verify my wallet balance. Without knowing it was a fraud scam, I approved the payment and ₹4,500 was debited from my Paytm UPI account immediately. Afterwards the caller stopped answering and refused to help.';
     rows=[{
       provider:'Paytm UPI / HDFC Bank',
       amount:'4500',
       to:'kyc-verify@okaxis',
       ref:'635412890123',
       date:'20/12/2026',
       time:'11:45',
       notes:'UPI collect request approved after fake KYC call.',
       status:''
     }];
     meta={
       day:'2026-12-20',
       clock:'11:40',
       sites:'https://paytm-kyc-demo.example',
       mobile:'+91-9800000000',
       email:'support-demo@example.com',
       id:true,
       evidence:true
     };
     portal='';
     edited=null;
   }
   if(a==='add')rows.push(blank());
   if(b.dataset.remove!==undefined)rows.splice(Number(b.dataset.remove),1);
   if(a==='prepare'){edited=null;
     for(const row of rows){
       if(row.amount.trim()&&!validField('amount',row.amount)){
         error=tr('Check the amount. Leave unknown fields blank.','राशि, दिनांक और संदर्भ जाँचें। अनजान विवरण खाली रखें।','Amount, date aur reference check karein. Unknown fields blank rakhein.');draw();return;
       }
     }
     if(scrub(description)!==description||rows.some(r=>Object.keys(fields()).some(k=>scrub(r[k])!==r[k]))){
       description=scrub(description);for(const r of rows)for(const k of Object.keys(fields()))r[k]=scrub(r[k]);
       error=tr('Private details masked. Review and prepare again.','निजी विवरण छिपाए गए। जाँचकर फिर बनाएँ।','Private details hide kiye. Check karke phir banayein.');draw();return;
     }
     busy=true;draw();
     try{
       const res=await fetch('/api/risk/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'recovery',language:['hi','hg'].includes(lang)?lang:'en',signals:[],text:SosPolicy.protect(description)}),signal:AbortSignal.timeout(9000)});
       if(!res.ok)throw Error();
       const data=await res.json();if(id!==version)return;
       assessment=data;
     }catch{if(id!==version)return;assessment={citations:[]}}
     const ai=assessment.semantic;
     if(ai?.portal&&(!SosPolicy.sufficient(description)||!SosPolicy.grounded(ai.portal,SosPolicy.protect(description))))delete ai.portal;
     portal=ai?.portal||description.trim();
     if(ai?.portal)error=tr('AI rewrite · compare with your original notes before copying.','एआई मसौदा · कॉपी करने से पहले मूल विवरण से मिलाएँ।','AI draft · original notes se compare karein.');
     else error=tr('Local draft from your notes · review and complete manually','स्थानीय मसौदा · स्वयं जाँचें और पूरा करें','Local draft · details check karke complete karein');
     busy=false;
   }
   draw();
 });
 function download(text){
   const link=document.createElement('a');link.download='incident-draft.txt';
   link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }
 return {view,download,scrub};
})();


