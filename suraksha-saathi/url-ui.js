// Submitted links are rendered as inert escaped host names only.
const LinkCheck=(()=>{
  const level=r=>r.risk==='high'?'stop':r.risk==='review'?'careful':'none';
  async function lookup(url){
    try{
      const response=await fetch('/api/scam/url',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({url}),signal:AbortSignal.timeout(16000)});
      if(response.status===400)return {valid:false,risk:'review'};
      if(!response.ok)throw Error();
      const r=await response.json();
      if(!r.valid||!r.intel||!r.rdap)throw Error();
      return r;
    }catch{return {unavailable:true,risk:'review'}}
  }
  function render(r){
    if(!r.valid)return `<div class="panel" role="alert">${r.unavailable?'Link checker unavailable. No destination was opened.':'Malformed or unsupported link. Enter one HTTP or HTTPS address, such as https://example.com.'}</div>`;
    const {intel,rdap}=r;
    const status={listed:'Exact hostname match on the warning list',not_listed:'No exact hostname match in this list',unavailable:'Warning list unavailable',not_applicable:'Domain list inapplicable to IP addresses'};
    const heading=intel.status==='listed'?'Listed domain':r.risk==='high'?'High-risk URL pattern':r.risk==='review'?'Review this link':intel.status==='unavailable'?'Local checks only · list unavailable':'No matching warning signals';
    const registry=rdap.status==='available'?`Registered ${esc(rdap.registered)} · ${rdap.ageDays} days ago`:
      rdap.status==='not_applicable'?'Not applicable to IP addresses':rdap.status==='unsupported'?'No supported registry for this suffix':'Registration information unavailable';
    const v=r.risk==='no_match'&&intel.status==='unavailable'?'careful':level(r);
    return `<div class="stack" data-link-check="${esc(intel.status)}" style="overflow-wrap:anywhere">
      <div class="verdict v-${v}">${ic(VI[v])}<div><b>${heading}</b><p class="mu">The destination was not opened. These checks cannot establish safety.</p></div></div>
      <div class="panel"><h3>Link destination</h3><div class="kv" style="grid-template-columns:1fr">
      <div><span>Host</span><bdi>${esc(r.host)}</bdi></div><div><span>Registrable domain</span><bdi>${esc(r.domain||'Not applicable')}</bdi></div></div>
      <p class="mu">International names are shown in ASCII. Paths, credentials and parameters are omitted.</p></div>
      <div class="g2"><div class="panel"><h3>Local URL checks</h3>
      ${r.findings.map(f=>`<p data-link-flag="${esc(f.id)}" style="margin-top:10px"><b>${esc(f.explanation)}</b><br><bdi class="mu">${esc(f.evidence)}</bdi></p>`).join('')||'<p>No local patterns matched.</p>'}
      <p class="mu" style="margin-top:10px">Pattern warnings are heuristic. They do not confirm fraud.</p></div>
      <div class="panel"><h3>Threat intelligence</h3><p>${status[intel.status]}</p>
      <p class="mu">CERT Polska Warning List · limited coverage${intel.fetched?' · retrieved '+esc(new Date(intel.fetched).toLocaleString()):''}</p>
      <h3 style="margin-top:14px">Domain registration</h3><p>${registry}</p>
      <p class="mu">RDAP${rdap.source?' · '+esc(rdap.source):''}${r.recent?' · Recently registered (under 30 days)':''}. Age alone cannot determine risk.</p></div></div>
      <div class="panel"><h3>Recommended</h3><p>${esc(r.action)}</p></div></div>`;
  }
  function group(policy){
    return (policy?.links||[]).map(render).join('')+(policy?.truncated?'<p class="mu">Only the first three distinct links were analyzed.</p>':'');
  }
  return {lookup,render,group,level};
})();
