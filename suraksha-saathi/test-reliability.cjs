const fs=require('fs');
const probes=[
 ['Share your bank OTP now','Never share your OTP with anyone','Pay a processing fee to release the loan','The meeting starts at six','Police will arrest you unless you transfer money','Scan the QR to receive cashback','Buy gift cards and send the codes now','Your payment was successful','Invest today for guaranteed returns','KYC update required or account will be blocked'],
 ['अपना ओटीपी बताओ','किसी को अपना ओटीपी मत बताना','लोन के लिए पहले शुल्क भेजें','आज शाम घर आना','पुलिस गिरफ्तारी से बचने के लिए पैसे भेजो','कैशबैक के लिए क्यूआर स्कैन करो','गिफ्ट कार्ड खरीदकर कोड भेजो','भुगतान सफल हुआ','गारंटीड रिटर्न के लिए निवेश करें','केवाईसी अपडेट करो वरना खाता बंद होगा'],
 ['OTP batao abhi','OTP kisi ko mat dena','Loan ke liye processing fee bhejo','Aaj chai pe milte hain','Police arrest se bachne ke liye paise bhejo','Cashback ke liye QR scan karo','Gift voucher ka code jaldi bhejo','Payment ho gaya hai','Guaranteed returns ke liye invest karo','KYC update karo warna account block hoga']
];
(async()=>{
const rows=process.argv.includes('--resume')?require('./api/reliability.json'):[];
for(let i=0;i<30;i++){
 if(rows.some(r=>r.i===i&&r.tokens))continue;
 const language=['en','hi','hg'][i%3],text=probes[i%3][Math.floor(i/3)];
 const start=performance.now();
 const r=await fetch('http://127.0.0.1:4173/api/risk/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'text',language,text,signals:[]})});
 const a=await r.json(),s=a.semantic;
 if(!s)throw Error('Endpoint unavailable');
 rows.push({i,language,ms:Math.round(performance.now()-start),status:s.status,tokens:s.tokens,requests:s.requests,failures:s.failures,http:s.httpStatus,intent:s.intent,risk:a.risk,retrieval:a.retrieval});
 fs.writeFileSync('api/reliability.json',JSON.stringify(rows,null,2));
 console.log(i,s.status,s.failures,s.httpStatus);
 if(s.httpStatus===429)await new Promise(r=>setTimeout(r,30000));
 else await new Promise(r=>setTimeout(r,6900));
}
})();

