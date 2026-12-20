const {chromium}=require('playwright-core');
(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
await Promise.all([390,1440].map(async width=>{
const p=await browser.newPage({viewport:{width,height:width===390?844:900}});
p.setDefaultTimeout(30000);
p.on('pageerror',e=>console.log(e.message));p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,100))});
await p.route('https://**',r=>r.fulfill({body:''}));
await p.goto('http://127.0.0.1:4173/');
let click=s=>p.locator(s).first().click(),act=a=>click('[data-act="'+a+'"]'),nav=k=>click((width===390?'#bnav ':'#side ')+'[data-k="'+k+'"]');
await p.waitForSelector('#hero');
const hero=await p.locator('#hero').boundingBox();
if(hero.width!==width||hero.height!==p.viewportSize().height||await p.locator('#side,.top,#fab,#bnav,#lang,#theme').count())throw Error('Landing layout');
await click('#rep');await click('#skip');
console.log(width,await p.locator('.cta a,#rep,#fab,.copy').evaluateAll(es=>es.map(e=>[e.innerText,...['x','y','width','height'].map(k=>Math.round(e.getBoundingClientRect()[k]))])));

await click('.signs button');
await click('[data-l=hi]');
await click('[data-a=pay]');await click('[data-a=cancel]');await click('[data-a=reset]');
await click('.cta a');await p.waitForSelector('#main .cols');await click('#fab');await click('#chat button');
for(const [k,n] of [['money','mtab'],['protection','ptab'],['cases','ctab']]){
await nav(k);await p.waitForSelector('[data-act="'+n+'"]');
if(k==='protection'){await act('sample');await act('run');await p.waitForSelector('.verdict')}
for(const t of await p.locator('[data-act="'+n+'"]').all()){
await t.click();
const tab=await t.getAttribute('data-t');
if(tab==='payee')await act('psample');
if(tab==='inter'){
await click('[data-act=rec][data-i="1"]');await p.fill('#iamt','2000');
await act('pay');await act('cancelpay');
}
if(tab==='rec'){
await p.fill('#r_amt','2000');await p.fill('#r_to','Refund Desk');await act('mkcase');
await p.getByText(/Case CASE-DEMO/).first().waitFor();
}
if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))console.log('overflow',width,await t.innerText());
if(await p.locator('[data-act=contrib]').count())await act('contrib');
}}
await p.selectOption('#theme','dark');await p.selectOption('#lang','hi');await nav('overview');await p.waitForSelector('#main .cols');if(await p.locator('#hero').count())throw Error('Home route');
console.log(width,await p.locator('#main').innerText().then(s=>s.slice(0,165)));
}));
}finally{await browser.close()}
})();

