// Read inert text only. No URL navigation, UPI intents or payee lookups.
const QrPayload = (() => {
  const urlPattern=/(?:\b(?:https?|hxxps?|ftp):\/\/|\bwww\.|\b[a-z0-9-]+(?:\.|\[\.\])(?:co\.in|in|com|org|net|xyz|click|top|ly|me|io|site|online)\b|(?:javascript|data|intent|file):)\S*/i;
  const controls=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
  const known=new Set('pa pn am cu tn tr tid mc mam url mode sign orgid mid msid mtid purpose category ver id refurl refcategory rev block validitystart validityend'.split(' '));
  function parse(value,expectReceive=false) {
    const raw=value.trim();
    const flags=[], fields=new Map();
    function flag(id,level,why,evidence,action) {
      if(!flags.some(f=>f.id===id))flags.push({id,level,why,evidence,action});
    }
    const stop='Do not pay. Ask for a fresh code and confirm the recipient independently.';
    const malformed=(why,ev)=>flag('INVALID','stop',why,ev,stop);
    const payment=/^upi\s*(?::|\/|%3a)/i.test(raw);
    const structured=/^(?:WIFI:|BEGIN:|MECARD:|otpauth:|tel:|geo:|mailto:|sms:)/i.test(raw);
    if(controls.test(raw))flag('HIDDEN','stop','Invisible or directional characters can disguise content.','Hidden formatting',stop);
    let context=structured?'':raw;
    let links=payment?[]:[raw];
    if(payment){
      context='';
      if(expectReceive)flag('UNEXPECTED','stop','You expected to receive money, but this code asks you to pay.','UPI payment instruction','Decline the payment and contact the sender independently.');
      if(!/^upi:\/\/pay\?/i.test(raw)||raw.includes('#')||/[\r\n]/.test(raw))malformed('Unsupported or malformed UPI payment address.',raw.slice(0,60));
      const query=raw.slice(raw.indexOf('?')+1).split('#')[0];
      const decode=s=>decodeURIComponent(s.replace(/\+/g,' '));
      for(const pair of query.split('&')){
        const pos=pair.indexOf('=');
        if(pos<1){malformed('A payment parameter has no key or value separator.',pair);continue}
        let k,v;
        try{k=decode(pair.slice(0,pos)).toLowerCase();v=decode(pair.slice(pos+1))}
        catch{malformed('Invalid percent encoding.',pair);continue}
        if(controls.test(v+k)||/[\r\n]/.test(v+k))flag('HIDDEN','stop','Hidden characters in a payment field.',k,stop);
        if(fields.has(k)){
          flag('DUPLICATE','stop','Repeated payment fields can be interpreted differently.',k+' = '+fields.get(k)+' / '+v,stop);
          fields.set(k,null);
        }else fields.set(k,v);
        if(!known.has(k))flag('UNKNOWN','careful','Unrecognized parameter. It may be provider-specific.',k,'Confirm the purpose with the merchant before paying.');
        if(/%(?:25|3a|2f|3d|26)|[&?](?:pa|pn|am|tn|cu)=/i.test(v))flag('NESTED','careful','Nested or double-encoded content.',k,stop);
        let probe=v;
        if(/%[0-9a-f]{2}/i.test(v)){try{probe=decodeURIComponent(v)}catch{/* retain the original */}}
        if(/^(?:url|refurl|redirect|callback|returnurl|link)$/.test(k)||urlPattern.test(probe.replace(/^[^@\s]+@[^@\s]+$/,'')))links.push(probe);
      }
      const pa=fields.get('pa'),am=fields.get('am'),cu=fields.get('cu');
      if(!/^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*$/i.test(pa||''))malformed('Missing or unusual UPI ID format.',pa||'pa missing or ambiguous');
      if(am!==undefined&&(!/^\d+(?:\.\d{1,2})?$/.test(am)||!Number.isFinite(Number(am))||Number(am)<=0))flag('AMOUNT','stop','Expected a positive amount with up to two decimal places.',am||'Empty amount',stop);
      if(cu!==undefined&&!/^INR$/i.test(cu))flag('CURRENCY','stop','Unexpected currency for this UPI payment.',cu||'Empty currency',stop);
      if(fields.has('mam')&&(!/^\d+(?:\.\d{1,2})?$/.test(fields.get('mam'))||Number(fields.get('mam'))>Number(am)))flag('MINIMUM','careful','Invalid or conflicting minimum amount.',fields.get('mam'),stop);
      context=[fields.get('pn'),fields.get('tn')].filter(Boolean).join(' — ');
      if(/\b(?:receive|claim|collect your|paane|pane ke liye|lene ke liye|mile[g]?a)\b|पाने के लिए|प्राप्त करें|मिलेगा/i.test(context)||
         /(?:refund|cash\s?back|reward|रिफंड|कैशबैक).{0,35}(?:scan|pin|approve|claim|स्कैन|पिन|pay\b)/i.test(context))
        flag('RECEIVE','stop','A payment request is presented as a way to receive money.',context,'Decline it. Receiving money does not require approving a payment.');
      if(!fields.get('pn'))flag('NAME','careful','No unambiguous payee name was declared.','pn missing or empty','Confirm the recipient outside this code.');
    }
    const found=links.map(s=>s.match(urlPattern)?.[0]).find(Boolean);
    if(found||(payment&&links.length))flag('LINK','careful','A link or external destination is embedded. Its safety is unknown.',found||links[0],'Leave it unopened and use an independently verified channel.');
    if(!payment&&found===raw)context='';
    const urls=structured?[]:payment?links.map(s=>s.match(urlPattern)?.[0]||s):found===raw?[raw]:[];
    return {raw,flags,fields,payment,context,urls,kind:payment?'UPI payment request':structured?'Non-payment data':found?'QR containing a link':'Non-payment text'};
  }
  return {parse};
})();
if(typeof module!=='undefined')module.exports=QrPayload;
