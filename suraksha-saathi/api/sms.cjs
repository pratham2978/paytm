const {inspect}=require('../fraud-rules.js');
const {fromText}=require('./url.cjs');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {parseEnv} = require('node:util');
const {PORT,AI_SERVICE_URL,AI_SERVICE_TIMEOUT_MS} = parseEnv(readFileSync(join(__dirname,'.env'),'utf8'));
const endpoint = new URL('/predict',AI_SERVICE_URL);
if (!['localhost','127.0.0.1'].includes(endpoint.hostname) || endpoint.protocol !== 'http:' || !endpoint.port)
  throw Error('SMS service requires a local HTTP endpoint');
endpoint.hostname='127.0.0.1';

async function check(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const fail = status => res.writeHead(status).end('{"error":"Message check failed"}');
  if(req.method!=='POST') return fail(405);
  if(req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415);
  let text;
  try {
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req) {
      body+=chunk;
      if(body.length>26000) return fail(413);
    }
    text=JSON.parse(body).text.trim();
    if(!text || text.length>4096) return fail(400);
  } catch {return fail(400)}
  const [assessment,urls]=await Promise.all([analyzeText(text),fromText(text)]);
  const high=urls.links.some(l=>l.risk==='high');
  if(high || (assessment.risk==='no_match' && (urls.truncated || urls.links.some(l=>l.risk==='review')))){
    assessment.risk=high?'high':'review';
    assessment.action=high?'pause':'verify';
    assessment.reason=high?'A link has a high-risk finding. Check the evidence below.':'Review the embedded links before acting.';
  }
  res.end(JSON.stringify({...assessment,...urls}));
}

async function analyzeText(text) {
  const reply=(label="unavailable",spam_score=null)=>({label,spam_score,...inspect(text,label)});
  try {
    const response=await fetch(endpoint,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),
      redirect:'error',signal:AbortSignal.timeout(Number(AI_SERVICE_TIMEOUT_MS))
    });
    if(!response.ok) return reply();
    const {label,spam_score}=await response.json();
    if(!['likely_spam','low_spam_signal','uncertain'].includes(label) ||
       !(spam_score===null || (Number.isFinite(spam_score)&&spam_score>=0&&spam_score<=1))) return reply();
    return reply(label,spam_score);
  } catch {return reply()}
}

module.exports={check,analyzeText,port:Number(PORT),mlPort:endpoint.port};
