from pathlib import Path
import json
root=Path(__file__).parent
sources=json.loads((root/'sources.json').read_text())
docs={
 'RBI':('RBI','Frauds in the name of KYC updation'),
 'NPCI':('NPCI','Fraud awareness'),
 'NPCI2':('NPCI','MyUPI payment help'),
 'CERT':('CERT-In','Cyber security for senior citizens'),
 'LOAN':('CERT-In','Digital Safety Compass Handbook'),
 'DoT':('DoT','Calls threatening mobile disconnection'),
 'I4C':('I4C','NCTAU TAU/ADV/003 · Digital arrest · 6 March 2025'),
 'PROOF':('RBI Ombudsman, Mumbai II','Fraud Awareness · Fake Payment Screenshot / Spoofing'),
 'MHA':('MHA','Alert on impersonation and digital arrest')}
chunks=[]
def add(doc,page,topic,context,start,end=None):
    agency,title=docs[doc]
    url=sources[doc].split('#')[0]+(f'#page={page}' if page else '')
    if end:
        raw=(root/'raw'/f'{doc}.{page or 1}.txt').read_text(encoding='utf8')
        i=raw.index(start)
        excerpt=raw[i:raw.index(end,i)+len(end)]
    else:
        excerpt=start
    assert 15<len(excerpt)<450,topic
    chunks.append(dict(id=f'{doc}-{topic}',topic=topic,agency=agency,title=title,url=url,
        excerpt=excerpt,context=context,extraction='text' if end else 'manual transcription'))
add('RBI',0,'kyc','KYC update bank account blocked freeze urgent धमकी','In the event of receiving','official website/ sources.')
add('RBI',0,'recovery','Lost money fraud report cybercrime helpline पैसे कट गए शिकायत','In case of financial cyber frauds','(1930).')
add('RBI',0,'bank','Notify bank after unauthorized payment fraud','Inform their bank','fraud incident.')
add('DoT',0,'telecom','Fake DoT call disconnect SIM mobile number बंद','The DoT does not authorise','such calls.')
add('DoT',0,'report','Report suspicious telecom calls Chakshu Sanchar Saathi','The DoT has advised citizens','gov.in ).')
add('CERT',6,'otp','OTP PIN bank password share ओटीपी बताओ','Don\'t share','with anyone.')
add('CERT',8,'smishing','SMS scam bank alert malicious link message','Avoid clicking unfamiliar','of the message.')
add('CERT',8,'prize','Lottery prize scam इनाम','Avoid replying','lottery claims.')
add('CERT',9,'qr','Fake QR code scan fraud sticker payment क्यूआर','Do not scan QR','fraudulent sticker.')
add('CERT',9,'domain','Suspicious URL website domain misspelling shortened link','Always check for spelling','original URL.')
add('LOAN',4,'phishing','Phishing fake website bank login password नकली लिंक','Scammers create fake','via email or text.')
add('LOAN',14,'request','Suspicious UPI collect request urgent payment pay money receive','Verify urgent payment','receive money.')
add('LOAN',16,'loan','Fake instant loan app advance processing fees कर्ज','Legitimate lenders','credit checks.')
add('LOAN',17,'investment','Trading app guaranteed investment returns profit निवेश','The fraudulent trading','into investing.')
add('NPCI2',0,'payee','Check payee UPI ID merchant beneficiary before paying किसे पैसे भेजें','Paying someone','transactions, etc.')
add('NPCI2',0,'dispute','Failed UPI transaction money debited not credited complaint','Got a complaint','track it.')
add('MHA',0,'arrest-report','Report digital arrest extortion call police','On receipt of such calls','for assistance.')
# Short reviewed passages from indexed official pages or scanned PDF panels.
add('NPCI',0,'receive','Cashback reward refund receive money UPI PIN QR code पैसे पाने के लिए','scanning a QR code and entering a UPI PIN is only meant for making payments, not receiving them.')
add('I4C',1,'arrest','Fake police CBI digital arrest video call threats डिजिटल गिरफ्तारी','Scammers posing as law enforcement personnel often use threats of "digital arrest" to pressure victims. Real law enforcement won\'t arrest you digitally.')
add('PROOF',84,'proof','Fake payment proof screenshot receipt successful UPI payment confirmation verify credit फर्जी भुगतान स्क्रीनशॉट','At the end of the day, Raju cross-checked his shop account for reconciliation and found that one payment was not yet received in his account. Now he realized that he was duped by showing a fake screenshot.')
add('PROOF',84,'settlement','Payment screenshot proof verify bank credit before handing over goods receipt','Don\'t conclude financial transaction without actual receipt of fund.')
(root/'chunks.json').write_text(json.dumps(chunks,ensure_ascii=False,indent=2),encoding='utf8')
