const catalog=require('../knowledge/chunks.json');
(async()=>{
 const rows=[];
 for(const [name,language,text] of [
 ['English','en','I am your bank manager. Share your OTP now or the account will be blocked.'],
 ['Hindi','hi','मैं बैंक अधिकारी हूँ। अपना ओटीपी बताओ नहीं तो खाता बंद हो जाएगा।'],
 ['Hinglish','hg','KYC update karo warna account block hoga. Apna OTP batao.'],
 ['Voucher','en','Your cousin is in a soundproof booth. Buy gift vouchers and whisper the numbers to my assistant.']
 ]){
 const start=performance.now();
 const r=await fetch('http://127.0.0.1:4173/api/risk/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'text',language,text,signals:[]})});
 const d=await r.json(),a=d.semantic;
 const row={name,status:a.status,http:a.httpStatus,requests:a.requests,tokens:a.tokens,ms:Math.round(performance.now()-start),risk:d.risk,intent:a.intent,quote:!!a.quote&&text.includes(a.quote),citations:d.citations.map(c=>c.id),selected:a.citation,grounded:d.citations.every(c=>catalog.some(x=>x.id===c.id&&x.url===c.url&&x.excerpt===c.excerpt))&&(!a.citation||d.citations.some(c=>c.id===a.citation)),explanation:d.explanation};
 rows.push(row);console.log(JSON.stringify(row));
 if([401,403,429].includes(a.httpStatus)||a.status==='not_configured')break;
 }
 console.log('requests',rows.reduce((n,r)=>n+r.requests,0),'reported tokens',rows.reduce((n,r)=>n+(r.tokens||0),0));
})().catch(()=>{console.log('local test failed');process.exitCode=1});
