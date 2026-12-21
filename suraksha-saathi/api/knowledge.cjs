const catalog=new Map(require('../knowledge/chunks.json').map(row=>[row.id,row]));
async function check(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const send=(status,data)=>res.writeHead(status).end(JSON.stringify(data));
  if(req.method!=='POST')return send(405,{});
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{});
  let body='';
  try{
    req.setEncoding('utf8');
    for await(const chunk of req){
      body+=chunk;
      if(body.length>8192)return send(413,{});
    }
    const {query,limit=2}=JSON.parse(body);
    if(typeof query!=='string'||!query.trim()||query.length>1000||!Number.isInteger(limit)||limit<1||limit>5)return send(400,{});
    body=JSON.stringify({query,limit});
  }catch{return send(400,{})}
  try{
    const matches=await retrieve(body);
    return send(200,{matches,untrusted:true});
  }catch{return send(503,{error:'Guidance unavailable',matches:[],untrusted:true})}
}
async function retrieve(body){
    const response=await fetch('http://127.0.0.1:8769/retrieve',{
      method:'POST',headers:{'content-type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(1800)
    });
    if(!response.ok)throw Error();
    // Only return reviewed catalog text. Never forward arbitrary worker HTML or URLs.
    const matches=(await response.json()).matches.map(({id,similarity,excerpt:text,url:link})=>{
      const {agency,title,url,excerpt}=catalog.get(id);
      if(!Number.isFinite(similarity)||text!==excerpt||link!==url)throw Error();
      return {id,agency,title,url,excerpt,similarity};
    });
    return matches;
}
module.exports={check,retrieve};
