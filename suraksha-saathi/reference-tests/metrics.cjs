const rows=require('./heldout.json');
const count=f=>rows.filter(f).length;
const tp=count(r=>r.edited&&r.alert),fp=count(r=>!r.edited&&r.alert);
const fn=count(r=>r.edited&&!r.alert),tn=count(r=>!r.edited&&!r.alert);
const ratio=(n,d)=>d?n/d:null;
console.log('Held-out synthetic', {tp,fp,fn,tn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),
  falsePositiveRate:ratio(fp,fp+tn),claims:count(r=>r.claim),localized:count(r=>r.edited&&r.iou>=.5),
  exactAmounts:count(r=>r.amount?.length===1&&r.amount[0]===(r.edited?'INR 516.80':'INR 413.50'))});
for(const file of ['baseline','results']){
  const entries=require('./'+file+'.json');
  console.log(file,entries.map(r=>[r.name,r.reference.claim,r.reference.alert,r.edited.claim,r.edited.alert,r.edited.overlap]));
}
