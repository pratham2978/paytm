const fs=require('node:fs');
const {port}=require('./api/sms.cjs');
const ocrFiles=new Map([
 ['opencv.js','@techstark/opencv-js/dist/opencv.js'],
 ['exifr.js','exifr/dist/full.umd.js'],
 ['tesseract.min.js','tesseract.js/dist/tesseract.min.js'],
 ['worker.min.js','tesseract.js/dist/worker.min.js'],
 ...['eng','hin'].map(lang=>[lang+'.traineddata.gz','@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz']),
 ...['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js'].map(name=>[name,'tesseract.js-core/'+name])
]);
require('node:http').createServer((req,res)=>{
 if(['/api/risk/analyze','/api/knowledge/retrieve','/api/scam/text','/api/scam/url','/api/payee/check'].includes(req.url)){
   const proxy=require('node:http').request({hostname:'127.0.0.1',port,path:req.url,method:req.method,
     headers:{'content-type':req.headers['content-type']||''}},upstream=>{
       res.writeHead(upstream.statusCode,{'Content-Type':'application/json','Cache-Control':'no-store'});
       upstream.pipe(res);
     });
   proxy.on('error',()=>res.writeHead(503).end());
   return req.pipe(proxy);
 }
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(ocrFiles.has(file)||['screenshot.js','proof.js','proof-worker.js'].includes(file)){
   const path=ocrFiles.has(file)?'ocr-tools/node_modules/'+ocrFiles.get(file):file;
   res.setHeader('Content-Type',file.endsWith('.gz')?'application/gzip':'text/javascript');
   fs.createReadStream(path).on('error',()=>res.writeHead(404).end()).pipe(res);
   return;
 }
 const type={'cases.js':'text/javascript','recovery.js':'text/javascript','guidance.js':'text/javascript','url-ui.js':'text/javascript','payee-ui.js':'text/javascript','jsQR.js':'text/javascript','qr-payload.js':'text/javascript','qr-scanner.js':'text/javascript','qr-sample.png':'image/png','fraud-rules.js':'text/javascript','index.html':'text/html','app.js':'text/javascript','cinema.js':'text/javascript','three.min.js':'text/javascript','app.css':'text/css','cinema.css':'text/css'}[file];
 if(typeof type!=='string'){res.writeHead(404).end();return}
 res.setHeader('Content-Type',type+'; charset=utf-8');
 fs.createReadStream(file).pipe(res);
}).listen(4173,'127.0.0.1');
