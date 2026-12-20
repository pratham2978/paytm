const {assess}=require('./api/risk.cjs');
(async()=>{
for(const [kind,text,ids] of [
 ['qr','Refund Desk — Scan to receive refund',['QR_PAYMENT','RECEIVE']],
 ['payee','Scan to receive refund',['REFUND_DESK','QR_RECEIVE','PAYEE_UNVERIFIED']],
 ['screenshot','AUDIT TEST ONLY - NO REAL PAYMENT\nPayment successful\nPaid to Example Store\nAmount INR 1250.00\nUTR 123456789012\nDate 14/02/2026\nTime 10:45 AM',['PAYMENT_PROOF','SETTLEMENT_UNKNOWN']],
 ['text','KYC update karo warna account block hoga',['KYC_PRESSURE']]
]){
const a=await assess({kind,text,language:'en',signals:ids.map(id=>({id,level:'review',source:'engine'}))});
console.log(kind,a.semantic.status,a.semantic.reason,a.semantic.tokens,a.semantic.httpStatus);
}
})();
