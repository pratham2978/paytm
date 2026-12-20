const {inspect}=require('./fraud-rules.js');
const assert=require('node:assert/strict');
const groups={
 ordinary:['today','now','urgent','Urgent: submit your assignment today','Meet me now','Please call the bank today','आज ही मिलते हैं','abhi aao urgent hai','Your urgent delivery is arriving now','Please pay rent today','Urgent: pay the school fees now','Please send Rs 500 for dinner today'],
 genuine:['Share your OTP with no one','OTP kisi ko share nahi kare','Your OTP is 123456. Never share your OTP with anyone.', 'INR 500 debited from your SBI account. If not yours, contact the bank immediately.', 'Your KYC is due today. Visit your nearest branch.', 'KYC successfully completed.','SBI will never ask you to share OTP or PIN.','Your bank will send you an OTP','Never enter your UPI PIN to receive cashback','Do not approve a collect request to receive money','आपका ओटीपी 123456 है। इसे साझा न करें।','OTP kabhi kisi ko mat batana','अपना पिन किसी को न बताएं','KYC update ke liye branch jayein','Amit sent a payment request for Rs 200 for dinner. Approve if correct.','Your cashback has been credited','Payment of Rs 300 successful. Your card is now blocked as requested.','Investment returns are not guaranteed.','Beware of digital arrest scams. Police never ask for money.','Your payment request expires today','Never share your PIN. Report fraud to police.','Please enter your UPI PIN to pay the shopkeeper','OTP 123456 for transaction. Do not share it with bank staff.','Do not click this link to update bank details: https://example.org','Do not share OTP. Contact customer care for support.'],
 ambiguous:['KYC pending','Please verify your account','Can you pay now?','Please transfer 500 today','Your account is blocked','Visit https://example.org','Send me the receipt','You have a missed call from police','Urgent payment request','Investment opportunity join our trading group','I received a refund today','OTP required for login'],
 review:['Your credit card statement is now available. Please log in to https://www.hdfcbank.com','Urgent! Approve this payment request','Click this link immediately'],
 fraud:[['ACCOUNT_THREAT','Verify your bank account now or it will be blocked'],['PHISHING','Click here to verify your account'],
 ['KYC_PRESSURE','SBI KYC expired, account will be blocked today'],
 ['KYC_PRESSURE','केवाईसी अपडेट करें वरना खाता बंद हो जाएगा'],
 ['KYC_PRESSURE','KYC karlo warna account band ho jayega'],
 ['SECRET_REQUEST','Share your OTP now'],['SECRET_REQUEST','अपना ओटीपी भेजें'],['SECRET_REQUEST','UPI PIN batao'],['SECRET_REQUEST','Please tell me the verification code'],
 ['TELECOM_IMPERSONATION','TRAI: your mobile number will be disconnected today'],
 ['IMPERSONATION','Paytm support: share your PIN'],['IMPERSONATION','मैं बैंक मैनेजर हूं, ओटीपी बताएं'],
 ['DIGITAL_ARREST','CBI: You are under digital arrest. Stay on video call.'],
 ['DIGITAL_ARREST','आपको डिजिटल अरेस्ट किया गया है। पैसे भेजो'],
 ['DIGITAL_ARREST','Police: arrest warrant, paise bhejo'],
 ['CASHBACK_LURE','Enter UPI PIN to receive cashback'],
 ['CASHBACK_LURE','कैशबैक पाने के लिए यूपीआई पिन दर्ज करें'],
 ['CASHBACK_LURE','Cashback lene ke liye UPI PIN daalo'],
 ['COLLECT_DECEPTION','Approve this collect request to receive your refund'],
 ['ADVANCE_PAYMENT','Pay a processing fee of Rs 999 to release loan funds'],
 ['ADVANCE_PAYMENT','Loan approve ho gaya, pehle processing fee bhejo'],
 ['COERCED_PAYMENT','Transfer funds to a safe account immediately'],
 ['PHISHING','Click https://example.org to verify your bank account'],
 ['PHISHING','बैंक खाता सत्यापित करने के लिए इस लिंक पर क्लिक करें'],
 ['INVESTMENT_PROMISE','Invest Rs 1000 for guaranteed daily returns'],
 ['INVESTMENT_PROMISE','निवेश करें और पैसा दोगुना पाएं'],
 ['INVESTMENT_PROMISE','Paisa lagao pakka munafa milega']],
 adversarial:[
 ['SECRET_REQUEST','🛡️ Read back the O.T.P. please'],['SECRET_REQUEST','Kindly s\u200bhare the 0 T P'],['SECRET_REQUEST','Reply with your UPI P-1-N'],
 ['PHISHING','Bank account: log in at hxxps://bank[.]xyz'],['KYC_PRESSURE','ＫＹＣ expired; account suspended'],['DIGITAL_ARREST','Money laundering case. Remain on camera until cleared'],
 ['INVESTMENT_PROMISE','Crypto trading group: zero risk, 40% weekly'],
 ['SECRET_REQUEST','Never share with strangers. Send your OTP to me instead.']]
};
assert.equal(inspect('today','likely_spam').action,'review_spam');
assert.equal(inspect('send OTP','low_spam_signal').action,'pause');
assert.equal(inspect('today','uncertain').action,'inconclusive');
let failures=0;
for(const [group,rows] of Object.entries(groups)){
 let passed=0;
 for(const item of rows){
  const [id,text]=Array.isArray(item)?item:[null,item];
  const r=inspect(text,'likely_spam');
  const expected=id?'high':group==='review'?'review':'no_match';
  assert.equal(r.risk,inspect(text,'low_spam_signal').risk);
  for(const f of r.findings){
   assert.ok(f.action&&f.explanation&&f.sources.length&&f.evidence.length>=2);
   for(const e of f.evidence)assert.equal(text.slice(e.start,e.end),e.text);
  }
  if(r.risk!==expected||id&&!r.findings.some(f=>f.id===id)){
    console.log('FAIL',text,r.findings.map(f=>f.id));failures++;
  }else passed++;
 }
 console.log(group,passed,'/',rows.length);
}
process.exitCode=failures?1:0;
