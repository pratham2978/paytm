const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
 const phase=process.argv[2],dir=__dirname+'/'+phase+'/';
 const geometry={},errors=[];
 for(const width of [1366,390]){
 const p=await b.newPage({viewport:{width,height:width===390?844:960},deviceScaleFactor:width===390?1:.65,colorScheme:'dark'});
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://**',r=>r.abort());
 await p.goto('http://127.0.0.1:4173/#overview');
 await p.waitForSelector('#main h1');
 if(phase==='after')assert.equal(await p.inputValue('#theme'),'light');
 for(const theme of ['light','dark']){
 await p.selectOption('#theme',theme);
 for(const view of ['overview','protection','money','cases']){
 await p.locator('[data-k='+view+']:visible').first().click();
 await p.waitForTimeout(230);
 const name=width+'-'+theme+'-'+view;
 geometry[name]=await p.locator('button:visible, a:visible, input:visible, select:visible,textarea:visible').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return [e.textContent,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]}));
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
 await p.screenshot({path:dir+name+'.png'});
 if(view==='protection'){
 await p.click('[data-t=payee]');await p.fill('#upi','bad');await p.click('[data-act=payee]');await p.waitForSelector('#payee-result .err');await p.click('[data-t=check]');
 }
 }
 }
 await p.reload();assert.equal(await p.inputValue('#theme'),'dark');
 await p.selectOption('#theme','system');await p.selectOption('#lang','hi');
 await p.close();
 }
 fs.writeFileSync(dir+'geometry.json',JSON.stringify(geometry));
 if(phase==='after')assert.deepEqual(geometry,require('./before/geometry.json'));
 assert.deepEqual(errors,[]);console.log('Passed',Object.keys(geometry).length);
}finally{await b.close()}
})();
