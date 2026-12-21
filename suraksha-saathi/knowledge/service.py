"""Local retrieval only. No client content is logged or persisted."""
import json,re,sys,os,hashlib
from pathlib import Path
from http.server import HTTPServer,BaseHTTPRequestHandler
os.environ['HF_HOME']=str(Path(__file__).parent/'model'/'cache')
os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',TOKENIZERS_PARALLELISM='false')
import torch
torch.set_num_threads(3)
from sentence_transformers import SentenceTransformer
import faiss

root=Path(__file__).parent
model=SentenceTransformer(str(root/'model'),device='cpu',local_files_only=True,trust_remote_code=False)
raw=(root/'chunks.json').read_bytes()
rows=json.loads(raw)
path=root/'advisories.faiss'
def vector(texts):
    return model.encode(texts,normalize_embeddings=True,show_progress_bar=False,convert_to_numpy=True)

def digest():
    return hashlib.sha256(raw+path.read_bytes()+(root/'model/config.json').read_bytes()).hexdigest()
if __name__=='__main__' and '--build' in sys.argv:
    mat=vector([r['context']+'. '+r['excerpt'] for r in rows])
    index=faiss.IndexFlatIP(mat.shape[1])
    index.add(mat)
    faiss.write_index(index,str(path))
    (root/'index.sha256').write_text(digest())
    print(len(rows),'passages',index.d,'dimensions')
    sys.exit()
if digest()!=(root/'index.sha256').read_text():
    raise RuntimeError('Rebuild the advisory index')
index=faiss.read_index(str(path))
assert index.ntotal==len(rows)
# Domain routing limits unrelated nearest neighbours. Aliases are search features only.
routes=[
 ('proof settlement',r'screen\s*shot|payment proof|receipt|स्क्रीनशॉट|रसीद'),
 ('kyc',r'\bkyc\b|केवाईसी|account (?:freeze|block)'),
 ('arrest arrest-report',r'arrest|police.*(?:call|video|money)|गिरफ्तार|पुलिस|cbi'),
 ('telecom report',r'\bdot\b|disconnect|sim (?:card|band)|mobile number|सिम|मोबाइल.*बंद'),
 ('loan',r'loan|कर्ज|ऋण'),
 ('investment',r'trading|invest|stock market|guaranteed returns|निवेश'),
 ('recovery bank',r'1930|cybercrime|lost money|report.*(?:scam|fraud)|unauthori[sz]ed|fraud.*(?:report|complaint|ho gaya)|शिकायत|ठगी|पैसे कट'),
 ('dispute',r'debit.*credit|failed payment|payment stuck|charged twice|dispute'),
 ('payee',r'payee|beneficiary|merchant|upi id|किसे पैसे'),
 ('receive request',r'cashback|receive money|paise (?:lene|paane|mil)|पैसे (?:पाने|लेने)|collect request|reward'),
 ('qr receive',r'\bqr\b|क्यूआर'),
 ('otp',r'\botp\b|ओटीपी|पासवर्ड|(?:bank|share).*password|upi pin|पिन'),
 ('phishing domain smishing',r'phish|suspicious (?:url|link)|fake website|bank.*link|shortened|domain|नकली (?:वेबसाइट|लिंक)|फिशिंग'),
 ('prize',r'lottery|jackpot|इनाम')]
def retrieve(query,limit=2):
    q=' '.join(query.lower().split())[:800]
    for term,alias in [('केवाईसी','KYC'),('ओटीपी','OTP'),('क्यूआर','QR'),('यूपीआई','UPI')]:
        q=q.replace(term,alias.lower())
    topics=[]
    for names,pattern in routes:
        if re.search(pattern,q):
            topics.extend(names.split())
    if 'refund' in q and re.search(r'upi|bank|pin|scam|fraud|qr',q):
        topics.extend(['request','receive'])
    if 'qr' in topics and re.search(r'receive money|paise (?:lene|paane|mil)|पैसे (?:पाने|लेने)',q):
        topics.remove('qr')
    if not re.search(r'upi|pay(?:ment|ee)|bank|fraud|money|receipt|fake|scam|transaction|phish|suspicious|पैसे|भुगतान|फर्जी|धोखा|ठगी',q):
        topics=[t for t in topics if t not in ('proof','settlement','domain','phishing','smishing')]
    if not topics and not re.search(r'fraud|scam|financial|banking|upi|धोखाधड़ी|बैंक',q):
        return []
    # Normalize common transliterated fragments before multilingual encoding.
    q=re.sub('paise (lene|paane|milne)','receive money',q)
    q=q.replace('fraud ho gaya','lost money report fraud').replace('sim band','disconnect SIM')
    scores,ids=index.search(vector([q]),len(rows))
    found=[]
    for score,i in zip(scores[0],ids[0]):
        r=rows[int(i)]
        if topics and r['topic'] not in topics:continue
        if score<(.35 if topics else .61):continue
        found.append({k:r[k] for k in ('id','agency','title','url','excerpt')}|{'similarity':round(float(score),4)})
        if len(found)==limit:break
    return found

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def answer(self,status,payload):
        data=json.dumps(payload,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_POST(self):
        if self.path!='/retrieve':return self.answer(404,{})
        try:
            self.connection.settimeout(3)
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=8192:raise ValueError()
            body=json.loads(self.rfile.read(n))
            q=body['query']
            k=body.get('limit',2)
            if not isinstance(q,str) or not 1<=len(q.strip())<=1000 or type(k)!=int or not 1<=k<=5:raise ValueError()
        except (ValueError,KeyError,TypeError,OSError):
            return self.answer(400,{'error':'Invalid query'})
        try: matches=retrieve(q,k)
        except Exception:return self.answer(503,{'error':'Retrieval unavailable'})
        self.answer(200,{'matches':matches,'untrusted':True})

if __name__=='__main__':
    vector(['warmup'])
    print('Knowledge ready',flush=True)
    HTTPServer(('127.0.0.1',8769),Handler).serve_forever()
