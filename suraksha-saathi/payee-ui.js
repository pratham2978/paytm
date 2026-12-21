const PayeeUI=(()=>{
  const language=()=>['hi','hg'].includes(lang)?lang:'en';
  const tr=(en,hi,hg)=>({en,hi,hg})[language()];
  const buttonText=()=>tr('Check payee','प्राप्तकर्ता जाँचें','Payee check karein');
  const examples=['grocer.sharma@paytm','newseller99@ybl','refund.desk@ybl'];
  let revision=0, pending=false, error='', qr=null;
  function invalidate(){
    revision++;pending=false;error='';S.pay=null;
    const result=document.getElementById('payee-result');
    if(result)result.replaceChildren();
    const button=document.querySelector('[data-act=payee]');
    if(button){button.disabled=false;button.textContent=buttonText()}
  }
  function start(id,scan=null){
    qr=scan;
    F.upi=id;F.expectedName='';F.payContext='';F.payAmount='';
    F.receiving=!!scan?.flags.some(f=>f.id==='UNEXPECTED');
    S.tab.protection='payee';
    check();
  }
  async function check(){
    invalidate();
    const token=revision;
    const id=(F.upi||'').trim();
    const amount=(F.payAmount||'').trim();
    if(amount&&(!/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)){
      error=tr('Enter a positive INR amount with up to two decimal places.','शून्य से अधिक राशि दर्ज करें, अधिकतम दो दशमलव तक।','Positive INR amount daalein, do decimal places tak.');return draw();
    }
    if(!id){error='Enter a UPI ID like name@bank.';return draw()}
    pending=true;draw();
    try{
      const response=await fetch('/api/payee/check',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,prepayment:true,amount,language:language(),claimedName:F.expectedName||'',message:F.payContext||'',
          expectReceive:!!F.receiving,qrPayload:qr?.raw||''}),signal:AbortSignal.timeout(30000)
      });
      if(!response.ok)throw Error();
      const data=await response.json();
      if(token!==revision)return;
      if(data.syntax==='unsupported')error='Unsupported UPI ID format. Check the spelling, separators and handle after @. No account lookup was performed.';
      else if(data.syntax==='supported'&&data.verification==='unavailable'){
        S.pay=data;
        Activity.record(data,true);
      }else throw Error();
    }catch{
      if(token!==revision)return;
      error='Payee check unavailable. No verification or risk assessment was completed. Try again later.';
    }
    pending=false;draw();
  }
  function renderResult(r){
    const a=r.assessment,summary=a.translations[language()];
    const title={high:'Pause before paying',review:'Check the details independently',no_match:'No matching risk signals'};
    const rows=[['UPI ID',r.id],['Format','Matches supported syntax'],['Handle','@'+r.handle],
      ['PSP recognition',r.psp?r.psp+' · known suffix':'Not in local list'],
      ['Identity verification','Unavailable'],['Account-holder name','Not verified']];
    if(r.amount)rows.push([tr('Entered amount','दर्ज राशि','Entered amount'),'₹'+r.amount]);
    return `<div class="stack" data-risk="${esc(r.risk)}" style="margin-top:16px;overflow-wrap:anywhere">
      <div class="verdict v-${r.risk==='high'?'stop':'careful'}">${ic('warn')}<div><b>${language()==='en'?title[r.risk]+' · ':''}${esc(summary.explanation)}</b><p class="mu">${tr('Identity unverified. Account ownership and payment history are unavailable.','पहचान सत्यापित नहीं है। अधिकृत जाँच उपलब्ध नहीं है।','Identity verify nahi hui. Authorized verification available nahi hai.')}</p></div></div>
      <div class="g2"><div class="panel"><h3>Address and identity</h3>
        <div class="kv" style="grid-template-columns:1fr">${rows.map(([k,v])=>`<div><span>${k}</span><bdi>${esc(v)}</bdi></div>`).join('')}</div>
        <p class="mu">A handle identifies a routing convention. It cannot confirm the recipient, linked bank or account status. An unfamiliar suffix alone is not a warning.</p></div>
      <div class="panel"><h3>${tr('Risk indicators · not proof of fraud','जोखिम संकेत · धोखाधड़ी का प्रमाण नहीं','Risk signals · fraud ka proof nahi')}</h3>
        ${r.findings.map(f=>`<p style="margin-top:10px" data-payee-flag="${esc(f.id)}"><b>${esc(f.why)}</b><br><bdi class="mu">${esc(f.evidence)}</bdi></p>`).join('')}
        ${r.contexts.map(c=>`<p style="margin-top:10px">${esc(c.source)} · ${esc(c.label==='unavailable'?'Spam model unavailable':smsLabels[c.label])}</p>
        ${c.findings.map(f=>`<p data-rule="${esc(f.id)}"><b>${esc(f.explanation)}</b><br><bdi class="mu">${f.evidence.map(e=>esc(e.text)).join(' + ')}</bdi><br>${esc(f.action)}</p>`).join('')}`).join('')}
        ${r.risk==='no_match'?'<p>No contextual warning was found in the supplied details. This does not establish safety.</p>':''}
        <p class="mu" style="margin-top:12px">No reputation or fraud history was checked. Spam signals cannot verify a payee.</p></div></div>
      <div class="panel"><h3>${tr('Before paying','भुगतान से पहले','Pay karne se pehle')}</h3>${summary.actions.map(x=>'<p>'+esc(x)+'</p>').join('')}
      ${!['ok','skipped'].includes(a.semantic.status)?'<p class="mu">'+tr('AI unavailable · local checks only','एआई अनुपलब्ध · स्थानीय जाँच','AI unavailable · local checks only')+'</p>':''}</div>
      <div class="panel"><h3>${tr('Evidence and official guidance','साक्ष्य और आधिकारिक सलाह','Evidence aur official guidance')}</h3><div id="official-guidance" class="stack mu"></div></div><div class="row">${lnk("cases","act",Activity.title())}${lnk("cases","rec",t("sos"))}</div></div>`;
  }
  function view(){
    return `<div style="margin-top:14px"><div class="panel"><label for="upi">UPI ID</label>
      <input id="upi" data-f="upi" maxlength="255" placeholder="name@bank" value="${fv('upi')}" autocapitalize="off" spellcheck="false">
      ${qr?'<div class="row" style="margin-top:8px"><span class="mu">Comparing with scanned QR · unverified</span><button class="chip" data-act="detach-qr">Remove QR</button></div>':''}
      <div class="g2" style="margin-top:12px"><div><label for="expectedName">Expected person or business (optional)</label><input id="expectedName" data-f="expectedName" maxlength="160" value="${fv('expectedName')}"></div>
      <div><label for="payAmount">${tr('Payment amount (₹, optional)','भुगतान राशि (₹, वैकल्पिक)','Payment amount (₹, optional)')}</label><input id="payAmount" data-f="payAmount" inputmode="decimal" maxlength="15" placeholder="0.00" value="${fv('payAmount')}"></div></div>
      <div style="margin-top:12px"><label for="payContext">${tr('Payment context or message (optional)','भुगतान का कारण या संदेश (वैकल्पिक)','Payment ka reason ya message (optional)')}</label><textarea id="payContext" data-f="payContext" maxlength="4096" rows="2" placeholder="${tr('Leave out private codes and PINs','गोपनीय कोड या पिन न लिखें','Private codes aur PIN na likhein')}">${fv('payContext')}</textarea></div>
      <div class="chk"><label><input type="checkbox" id="receiving" ${F.receiving?'checked':''}>${tr('I was asked to pay to receive money','मुझे पैसे पाने के लिए भुगतान करने को कहा गया','Paise paane ke liye payment maangi gayi')}</label></div>
      <div class="row"><button class="btn pri" data-act="payee" ${pending?'disabled':''}>${pending?'Checking…':buttonText()}</button></div>
      <div class="row" style="margin-top:12px"><span class="mu" style="align-self:center">Example IDs</span>${examples.map(id=>`<button class="chip" data-act="psample" data-id="${id}">${id}</button>`).join('')}</div></div>
      <div id="payee-result" aria-live="polite">${error?`<div class="err" role="alert">${esc(error)}</div>`:S.pay?renderResult(S.pay):''}</div></div>`;
  }
  document.addEventListener('input',e=>{
    if(e.target.id==='receiving')F.receiving=e.target.checked;
    if(['upi','expectedName','payAmount','payContext','receiving'].includes(e.target.id))invalidate();
  });
  function detach(){qr=null;invalidate();draw()}
  return {start,check,view,detach};
})();
