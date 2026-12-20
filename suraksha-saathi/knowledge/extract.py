from pathlib import Path
from bs4 import BeautifulSoup
from pypdf import PdfReader
import re,json
root=Path(__file__).parent/'raw'
for k in ['NPCI2','RBI','DoT','MHA','CERT','LOAN','PROOF']:
 data=(root/k).read_bytes()
 if data.startswith(b'%PDF'):
  pages=[p.extract_text() for p in PdfReader(root/k).pages]
 else:
  soup=BeautifulSoup(data,'html.parser')
  if k=='NPCI2':soup=BeautifulSoup(json.loads(soup.find('script',type='__bundler/template').string),'html.parser')
  pages=[soup.get_text(' ',strip=True)]
 for i,p in enumerate(pages,1):
  p=' '.join(p.split())
  (root/f'{k}.{i}.txt').write_text(p,encoding='utf8')
  if re.search('screenshot|screen shot|fake payment|phishing|1930|QR code|PIN|digital arrest|KYC|UPI',p,re.I):print(k,i,len(p),p[:42])
