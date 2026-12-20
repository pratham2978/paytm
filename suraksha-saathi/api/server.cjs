const http = require('node:http');
const {check,port} = require('./sms.cjs');
const payee = require('./payee.cjs');
const urls = require('./url.cjs');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Invalid API port');
}

function routeRequest(req,res){
  if (req.url === '/api/scam/text' || req.url === '/api/scam/url') {
    const route=req.url.endsWith('/url')?urls.check:check;
    return route(req,res).catch(()=>res.writeHead(503).end());
  }
  if (req.url === '/api/risk/analyze') return require('./risk.cjs').check(req,res);
  if (req.url === '/api/knowledge/retrieve') return require('./knowledge.cjs').check(req,res);
  if (req.url === '/api/payee/check') return payee.check(req,res);
  if (req.url !== '/health') return res.writeHead(404).end();
  if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ status: 'ok' }));
}
http.createServer((req,res)=>require('./observe.cjs').observe(req,res,routeRequest)).listen(port, '127.0.0.1');
