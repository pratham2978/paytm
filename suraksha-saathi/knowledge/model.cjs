const fs=require('node:fs'),path=require('node:path');
const repo='https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/e8f8c211226b894fcb81acc59f3b34ba3efd5f42/';
async function get(name){
 const file=path.join(__dirname,'model',name);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 if(fs.existsSync(file))return;
 const r=await fetch(repo+name);
 if(!r.ok)throw Error('HTTP '+r.status);
 await require('node:stream/promises').pipeline(r.body,fs.createWriteStream(file+'.part'));
 fs.renameSync(file+'.part',file);console.log(name,fs.statSync(file).size);
}
Promise.all('model.safetensors 1_Pooling/config.json config.json config_sentence_transformers.json modules.json sentence_bert_config.json special_tokens_map.json tokenizer.json tokenizer_config.json sentencepiece.bpe.model'.split(' ').map(n=>get(n).catch(e=>console.log(n,e.message,e.cause?.code))));
