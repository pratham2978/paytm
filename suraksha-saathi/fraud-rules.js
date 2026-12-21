/* Shared by the Node route and the offline message checker. Offsets are UTF-16. */
const FraudRules = (() => {
  const sources = {
    RBI: "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244",
    NPCI: "https://www.npci.org.in/fraud-awareness",
    CERT: "https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6",
    LOAN: "https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf#page=16",
    TRADING: "https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf#page=17",
    DoT: "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2016613&lang=2&reg=48",
    I4C: "https://cybercrime.gov.in/pdf/Advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf"
  };
  // Normalize for matching only. Retain a map to the original characters for Autopsy.
  function normalize(raw) {
    let text="", offsets=[];
    for(let i=0;i<raw.length;i++){
      const ch=raw[i].normalize("NFKC").toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g,"");
      text+=ch;
      for(let j=0;j<ch.length;j++) offsets.push(i);
    }
    return {text,offsets};
  }

  function inspect(raw,label="unavailable"){
    const {text,offsets}=normalize(raw);
    const findings=[];
    const hits=re=>Array.from(text.matchAll(new RegExp(re.source,"gu")),m=>({
      start:m.index,end:m.index+m[0].length
    }));
    const before=h=>text.slice(Math.max(0,h.start-48),h.start);
    const after=h=>text.slice(h.end,h.end+38);
    const negated=h=>/(?:\b(?:never|not|don't|don’t|avoid|won't|will not|do not|no need to|beware of|mustn't)|मत|नहीं|ना|\b(?:mat|nahi|na))\s+(?:(?:ever|please|anyone|कभी|भी|kisi ko)\s+){0,3}$/.test(before(h)) ||
      /^\s*(?:न करें|ना करें|नहीं करें|मत करो|न करें|mat karo|na kare|nahi karna)/.test(after(h));
    const commands=re=>hits(re).filter(h=>!negated(h) &&
      !/(?:never|won't|will not|does not|don't|do not)\s+(?:ask|request|tell)(?: you)? (?:to )?$/.test(before(h)) &&
      !/(?:do not|don't|never|avoid)\s+(?:click|open|follow|tap|visit)[^.!?।;\n]{0,35}$/.test(before(h)) &&
      !/^(?:\s+करें)?\s*(?:नहीं|मत|न |ना |na |mat |nahi |nahin )/.test(after(h)));
    const near=(a,b,n)=>Math.max(a.start-b.end,b.start-a.end)<=n;
    const evidence=h=>{
      const start=offsets[h.start],end=offsets[h.end-1]+1;
      return {start,end,text:raw.slice(start,end)};
    };
    function add(id,severity,refs,explanation,action,...groups){
      if(findings.some(f=>f.id===id))return;
      for(const anchor of groups[0]){
        const matches=[anchor];
        for(const group of groups.slice(1)){
          const found=group.find(h=>matches.every(m=>near(h,m,120)));
          if(!found)break;
          matches.push(found);
        }
        if(matches.length===groups.length){
          findings.push({id,severity,explanation,action,sources:refs.map(k=>sources[k]),
            evidence:matches.sort((a,b)=>a.start-b.start).map(evidence)});
          return;
        }
      }
    }
    const secrets=hits(/\b(?:[o0][ ._-]*t[ ._-]*p|(?:upi[ -]*)?p[ ._-]*[i1][ ._-]*n|cvv|password|one[- ]time (?:password|code|passcode)|verification code|security code)\b|ओटीपी|ओ टी पी|पिन|पासवर्ड|सत्यापन कोड/);
    const share=commands(/\b(?:share|send|tell|disclose|forward|provide|reply(?: with)?|read (?:out|back)|give|confirm|relay|dictate|bhej(?:o|e|iye|na)?|bata(?:o|ye|iye|na)|bol[o]?)\b|भेज(?:ें|ो|िए|ना)?|बता(?:एं|एँ|ओ|ना|इए)|साझा|शेयर/);
    const requests=(s,h)=>{
      if(!near(s,h,32)||/^\s+(?:with (?:no one|nobody)|to nobody)/.test(after(s)))return false;
      const gap=text.slice(Math.min(h.end,s.end),Math.max(h.start,s.start));
      if(/[.!?।;\n]|\b(?:never|not|mat|nahi|na|your bank will|has been|will be)\b|मत|नहीं|कभी न| ना? /u.test(gap))return false;
      if(h.start<s.start)return !/\b(?:we|bank|banks|will|can i|i)\s*$/.test(before(h)) &&
        !/\b(?:you an?|money|payment|funds|receipt|details of)\b/.test(gap);
      return !/^\s*(?:is|for|hai|है|:|\d)/.test(after(s)) &&
        !/^\s*(?:money|payment|funds|a receipt)/.test(after(h));
    };
    const credential=secrets.filter(s=>share.some(h=>requests(s,h)));
    const safeShare=share.filter(h=>credential.some(s=>requests(s,h)));
    const kyc=hits(/\bk[ ._-]*y[ ._-]*c\b|केवाईसी|के वाई सी/);
    const block=hits(/\b(?:block(?:ed)?|suspend(?:ed)?|deactivat(?:e|ed|ion)|disconnect(?:ed|ion)?|freeze|frozen|band ho|band kar|band hoga|blocked ho)\b|बंद|ब्लॉक|निलंबित|फ्रीज|काट द/);
    const link=hits(/\bclick here\b|(?:https?:\/\/|hxxps?:\/\/|www\.)[^\s<>]+|\b[a-z0-9-]+(?:\.|\[\.\])(?:in|com|xyz|top|click|ly|net|org|site|online|info|co)(?:\/[^\s<>]*)?\b|\b(?:this|below|following|is) link\b|इस लिंक/);
    const open=commands(/\b(?:click|tap|open|follow|visit|log ?in|sign in|verify|update|activate|reactivate|unlock|validate|authenticate|khol[o]?|dabao)\b|क्लिक|खोलें|अपडेट|सत्यापित|सत्यापन/);
    const finance=hits(/\b(?:bank|sbi|hdfc|icici|paytm|banking|wallet|account|card|upi|refund|pan|aadhaar|netbanking|khata)\b|खाता|खाते|बैंक|कार्ड|यूपीआई/);
    const authority=hits(/\b(?:police|cbi|rbi|customs|narcotics|cyber cell|crime branch|enforcement directorate|fedex|officer)\b|पुलिस|सीबीआई|आरबीआई|कस्टम|अधिकारी/);
    const arrest=hits(/\b(?:digital arrest|under arrest|arrest warrant|arrested|arrest|giraftar|giraftari|money laundering|illegal parcel|jail|drug parcel)\b|डिजिटल अरेस्ट|गिरफ्तार|गिरफ़्तार|जेल|मनी लॉन्ड्रिंग/);
    const detention=commands(/\b(?:stay|remain|join|keep|connect|do not leave|don't disconnect|video call par raho|call mat kaatna)\b.{0,22}\b(?:call|skype|camera|online|video)\b|वीडियो कॉल.{0,15}(?:रह|जुड़)|कॉल मत काट/);
    const pay=commands(/\b(?:pay|transfer|deposit|remit|wire|send (?:money|funds|rs|inr)|paisa bhejo|paise bhejo|payment karo|paisa do|jama karo|bharo)\b|भुगतान|पैसे भेज|रुपये भेज|ट्रांसफर|जमा कर|भरो/).filter(h=>!/^\s*(?:was|has been|successful|completed|of |received|confirmed|हुआ|सफल|किया गया)/.test(after(h)));
    const receive=hits(/\b(?:receive|collect your|claim|refund|cash ?back|reward|prize|lottery|inaam|paane|pane ke liye|lene ke liye|jeeta)\b|कैशबैक|इनाम|रिफंड|पाने के लिए|प्राप्त कर/);
    const enter=commands(/\b(?:enter|type|input|put|daal[o]?|dalo|darj karo|lagao)\b|दर्ज|डालें|डालो/);
    const approve=commands(/\b(?:approve|accept|authorize|authorise|scan|confirm payment|accept karo)\b|स्वीकार|मंजूर|अप्रूव|स्कैन/);
    const collect=hits(/\b(?:collect request|payment request|upi request|mandate|qr(?: code)?|upi:\/\/pay)\b|पेमेंट रिक्वेस्ट|कलेक्ट रिक्वेस्ट|भुगतान अनुरोध|क्यूआर/);
    const fee=hits(/\b(?:processing fee|release fee|registration fee|advance fee|verification fee|security deposit|unlock fee|tax first|service charge|refundable fee)\b|प्रोसेसिंग फीस|शुल्क|अग्रिम राशि/);
    const pressure=hits(/\b(?:urgent(?:ly)?|immediately|right now|within \d+ (?:minutes?|hours?)|abhi|turant|jaldi)\b|तुरंत|अभी|फौरन/);
    const secrecy=hits(/\b(?:secret|confidential|safe account|verification account|personal account|do not tell|don't tell|kisi ko mat batana)\b|गुप्त|किसी को मत बताना|सुरक्षित खाते/);
    const invest=hits(/\b(?:invest(?:ment|ing)?|trad(?:e|ing)|stocks?|crypto|shares?|portfolio|nivesh|paisa lagao|mutual fund)\b|निवेश|ट्रेडिंग|शेयर|पैसा लगाओ/);
    const promise=hits(/\b(?:guaranteed?|assured|risk[- ]free|zero risk|no risk|double|triple|fixed daily|pakka|dugna|doguna|double karo)\b|गारंटी|दोगुना|बिना जोखिम|पक्का/).filter(h=>!negated(h)&&!/^\s*(?:नहीं|nahi|not)/.test(after(h))&&!/\bno $/.test(before(h)));
    const returns=hits(/\b(?:returns?|profits?|income|money|investment|paisa|munafa|daily|weekly|in days|in \d+ days)\b|\d+\s*%|मुनाफा|मुनाफ़ा|रिटर्न|कमाई|पैसा/);

    add("SECRET_REQUEST","high",["RBI","NPCI","CERT"],"Someone is asking you to disclose a private code or password.","Do not send the code. Contact the bank through its app.",credential,safeShare);
    add("KYC_PRESSURE","high",["RBI"],"KYC is paired with a threat, a link or a request for a secret.","Check KYC status directly with your bank.",kyc,[...credential,...link,...block]);
    add("TELECOM_IMPERSONATION","high",["DoT"],"A telecom authority is invoked to threaten disconnection or allege misuse.","End the call and contact your provider independently.",hits(/\b(?:dot|trai|department of telecommunications|telecom department)\b|दूरसंचार विभाग|ट्राई/),[...block,...hits(/illegal activit|misused|दुरुपयोग/)]);
    add("IMPERSONATION","high",["I4C","DoT","RBI"],"An apparent official or support agent is demanding money or private credentials.","Verify the caller through a separately sourced official number.",[...authority,...hits(/\b(?:bank manager|bank support|paytm support|customer care|bank officer|sbi support)\b|बैंक मैनेजर|कस्टमर केयर/)], [...credential,...pay]);
    add("DIGITAL_ARREST","high",["I4C"],"A criminal allegation or claimed arrest is paired with a demand or forced video contact.","End contact. Do not transfer money. Preserve the messages.",arrest,[...detention,...pay,...secrecy,...hits(/you are under|you are placed under|आपको डिजिटल|aap digital/)]);
    add("CASHBACK_LURE","high",["NPCI"],"The offer of money is linked to a PIN or a request for a secret.","Decline the request. Receiving money does not require a UPI PIN.",receive,[...enter,...safeShare],secrets);
    add("COLLECT_DECEPTION","high",["NPCI"],"A payment approval or scan is presented as a way to receive money.","Read the debit prompt and decline unexpected requests.",collect,approve,receive);
    const advance=[...pay,...commands(/\b(?:bhejo|send|bhejiye)\b|भेजें|भेजो/)];
    add("ADVANCE_PAYMENT","high",["LOAN","TRADING"],"A fee is requested before releasing promised funds.","Verify the fee and recipient with the provider independently.",advance,fee,[...receive,...hits(/loan|withdraw|लोन/)]);
    add("COERCED_PAYMENT","high",["NPCI","I4C"],"A payment demand is tied to secrecy, a threat or a supposed safe account.","Pause and verify the purpose and recipient independently.",pay,[...secrecy,...arrest,...block]);
    const verify=commands(/\b(?:verify|reactivate|unlock|validate|authenticate|confirm|update)\b|सत्यापित|सत्यापन|अपडेट/);
    add("ACCOUNT_THREAT","high",["RBI","CERT"],"An account restriction is used to push a verification demand.","Check for account restrictions directly in the official app.",finance,block,verify);
    add("PHISHING","high",["CERT","RBI"],"A link is tied to a verification demand or sensitive information.","Do not open the message link. Navigate to the official service yourself.",link,verify,[...finance,...kyc,...secrets,...block]);
    add("PHISHING","high",["CERT","RBI"],"A link is tied to private information or a threat.","Use the official app instead of the message link.",link,open,[...kyc,...secrets,...block,...hits(/hxxps?:|\[\.\]/)]);
    if(!findings.length)add("LINK_VERIFY","medium",["CERT"],"A financial message directs you to a link whose destination cannot be verified from the wording.","Open the official app independently.",link,open,finance);
    add("INVESTMENT_PROMISE","high",["TRADING","NPCI"],"An investment pitch promises unusually certain or multiplied returns.","Check broker registration independently before transferring money.",invest,promise,returns.filter(r=>!invest.some(i=>i.start===r.start)));
    if(!findings.length){
      add("PAYMENT_PRESSURE","medium",["NPCI"],"An accelerated payment request adds a verification concern.","Check the payee and purpose before approving.",collect,approve,pressure);
      add("LINK_PRESSURE","medium",["CERT"],"A pressured instruction directs you to a link.","Check the sender and destination separately.",open,link,pressure);
    }
    const risk=findings.some(f=>f.severity==="high")?"high":findings.length?"review":"no_match";
    const reason=risk==="high"?"A high-severity rule matched. Pause before acting.":
      risk==="review"?"A contextual rule suggests independent verification.":
      "No contextual fraud rule matched. This does not establish safety.";
    // Spam alone warrants a separate inbox review, never a fraud escalation.
    const action = risk==="high"?"pause":risk==="review"?"verify":
      label==="likely_spam"?"review_spam":label==="low_spam_signal"?"no_signal":"inconclusive";
    return {risk,findings,reason,action};
  }
  return {inspect,sources};
})();
if(typeof module!=="undefined")module.exports=FraudRules;
