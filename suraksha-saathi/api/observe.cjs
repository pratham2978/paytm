const {AsyncLocalStorage}=require('node:async_hooks');
const {randomUUID}=require('node:crypto');
const context=new AsyncLocalStorage();
const paths=new Set(['/api/payee/check','/api/scam/text','/api/scam/url','/api/risk/analyze','/api/knowledge/retrieve','/health']);
function observe(req,res,handler){
 const started=performance.now();
 const row={at:new Date().toISOString(),requestId:randomUUID(),route:paths.has(req.url)?req.url:'other'};
 res.setHeader('X-Request-Id',row.requestId);
 res.once('close',()=>{
   row.status=res.writableFinished?res.statusCode:499;
   row.ms=Math.round(performance.now()-started);
   const line=JSON.stringify(row);
   console.info(line);
   if(process.env.SAATHI_AUDIT==='1')require('node:fs').appendFile(require('node:path').join(__dirname,'requests.log'),line+'\n',()=>{});
 });
 context.run(row,handler,req,res);
}
function risk({semantic,retrieval,risk}){
 const row=context.getStore();
 if(row)Object.assign(row,{risk,retrieval,groq:semantic.status,attempts:semantic.requests,tokens:semantic.tokens,failures:semantic.failures,providerStatus:semantic.httpStatus});
}
module.exports={observe,risk};
