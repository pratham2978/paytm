const QrScanner=(()=>{
  let stream, timer, epoch=0, fileURL,expectReceive=false;
  const retry='No readable QR found. Try a sharper image with all four edges visible, even lighting and one code.';
  function stop(){
    epoch++;
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    const box=document.querySelector('#qr-camera');
    if(box){box.hidden=true;box.querySelector('video').srcObject=null}
    const start=document.querySelector('#qr-start');
    if(start)start.disabled=false;
  }
  function clear(resetIntent=true){
    stop();
    if(resetIntent)expectReceive=false;
    if(fileURL)URL.revokeObjectURL(fileURL);
    fileURL=null;
    Object.assign(S.ck,{file:null,res:null,err:'',loading:false});
  }
  function choose(file){
    clear(false);
    if(!file)S.ck.file='qr-sample.png';
    else if(file.size>12*1024*1024||!/^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type))
      S.ck.err='Choose a PNG, JPEG, WebP, GIF or BMP image up to 12 MB.';
    else S.ck.file=fileURL=URL.createObjectURL(file);
    draw();
  }
  function input(){
    return `<label class="drop"><input type="file" id="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp">${ic("up")}<div><b>Choose a QR code image</b></div><div class="mu">Images stay on this device. Relevant text goes to the local message checker.</div></label>
      ${S.ck.file?`<div class="thumbs"><img src="${S.ck.file}" alt="QR preview"></div>`:''}
      <div class="chk"><label><input type="checkbox" id="qr-receive" ${expectReceive?'checked':''} ${S.ck.loading?'disabled':''}>I was asked to scan this to receive money</label></div>
      <button type="button" id="qr-start" class="btn" data-act="camera" style="margin-top:12px">Scan with camera</button>
      <div hidden id="qr-camera"><video muted autoplay playsinline style="display:block;width:100%;max-height:42vh;background:#111"></video>
      <p class="mu" role="status">Allow camera access and center one code. Scanning stops after a read.</p>
      <button class="btn" data-act="stop-camera">Stop camera</button></div>`;
  }
  function decode(source,max){
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
    if(!w||!h)return null;
    const canvas=document.createElement('canvas'),scale=Math.min(1,max/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    return jsQR(image.data,image.width,image.height,{inversionAttempts:'attemptBoth'})?.data;
  }
  function fail(message){
    stop();Object.assign(S.ck,{loading:false,err:message,res:null});draw();
  }
  async function upload(){
    if(!S.ck.file)return fail('Choose an image or scan with the camera first.');
    Object.assign(S.ck,{err:'',res:null,loading:true});draw();
    const token=epoch;
    try{
      const img=new Image();img.src=S.ck.file;await img.decode();
      if(token!==epoch)return;
      const raw=decode(img,1600)||decode(img,800);
      if(!raw?.trim())return fail(retry);
      await finish(raw);
    }catch{if(token===epoch)fail('Cannot read this image. Try exporting a clear PNG or JPEG.')}
  }
  async function camera(){
    clear(false);draw();
    if(!navigator.mediaDevices?.getUserMedia)return fail('Camera unavailable. Use HTTPS or localhost, or upload an image.');
    const token=epoch,box=$('#qr-camera'),video=box.querySelector('video');
    box.hidden=false;$('#qr-start').disabled=true;
    try{
      const live=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(token!==epoch){live.getTracks().forEach(t=>t.stop());return}
      stream=live;video.srcObject=live;await video.play();
      const deadline=Date.now()+30000;
      function scan(){
        if(token!==epoch)return;
        if(Date.now()>deadline||!live.active)return fail(retry);
        try{
          const raw=video.readyState>=2&&decode(video,900);
          if(raw?.trim?.()){stop();finish(raw);return}
        }catch{return fail('Camera frame unreadable. Try an image upload.')}
        timer=setTimeout(scan,250);
      }
      scan();
    }catch(e){
      if(token===epoch)fail(e.name==='NotAllowedError'?'Camera permission denied. Allow it in browser settings or upload an image.':'Camera unavailable or busy. Try an image upload.');
    }
  }
  function risk(qr,analysis,linkChecks){
    const levels=qr.flags.map(f=>f.level).concat(analysis?.v,linkChecks.links.map(LinkCheck.level));
    return levels.includes('stop')?'stop':levels.includes('careful')?'careful':'none';
  }
  async function analyze(raw,receiving=false){
    const qr=QrPayload.parse(raw,receiving);
    const targets=[...new Set(qr.urls.filter(url=>!qr.context.includes(url)))];
    const [analysis,links]=await Promise.all([
      qr.context?checkText(qr.context):null,
      Promise.all(targets.slice(0,3).map(LinkCheck.lookup))
    ]);
    const linkChecks={links,truncated:targets.length>3};
    const v=risk(qr,analysis,linkChecks);
    return {qr,analysis,linkChecks,v};
  }
  async function finish(raw){
    Object.assign(S.ck,{res:null,err:'',loading:true});draw();
    const token=epoch;
    const checked=await analyze(raw,expectReceive);
    if(token!==epoch)return;
    const {qr,v}=checked;
    S.ck.loading=false;S.ck.res=checked;S.sel=0;

    Activity.record(checked);draw();
  }
  function render({qr,analysis,linkChecks,v}){
    const safe=x=>esc(String(x).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'�'));
    const rows=[['pa','UPI ID'],['pn','Declared payee'],['am','Amount'],['cu','Currency'],['tn','Transaction note']];
    const title=v==='stop'?'Stop and verify':v==='careful'?'Review before acting':'No matching warning signals';
    return `<div class="stack" id="qr-result" style="overflow-wrap:anywhere">
      <div class="verdict v-${v}" role="status">${ic(VI[v])}<div><b>${title}</b><div class="mu">Decoded only. Nothing opened or paid.</div></div></div>
      <div class="panel"><h2>${qr.kind}</h2>
      ${qr.payment?`<div class="kv">${rows.map(([k,name])=>`<div><span>${name}</span><bdi>${qr.fields.get(k)===null?'Conflicting values':safe(qr.fields.get(k)||'Not supplied')}</bdi></div>`).join('')}</div>
      <p class="mu">These details come from the QR. Account-holder identity and payment history have not been verified.</p>
      ${qr.fields.get("pa")?`<button class="btn" data-act="qr-payee" style="margin-top:12px">Know Your Payee</button>`:""}`:''}
      <details class="d"><summary>Decoded content</summary><div class="msg" dir="auto">${safe(qr.raw)}</div></details></div>
      ${qr.flags.map(f=>`<div class="panel" data-qr-flag="${f.id}"><h3>${f.why}</h3><div class="msg">${safe(f.evidence)}</div><p>${f.action}</p></div>`).join('')}
      ${LinkCheck.group(linkChecks)}
      <div class="panel"><h3>What to do next</h3><p>${qr.payment?'Only proceed if you intended to pay. Check the recipient and amount independently. Never authorize a payment to receive money.':'Confirm the source independently. This scan does not establish safety.'}</p></div>
      ${analysis?`<div class="panel"><h3>Decoded text analysis</h3><p class="mu">Only the message content was checked below. This cannot validate the QR or its owner.</p></div>${result(analysis,true)}`:''}</div>`;
  }
  addEventListener('pagehide',stop);
  document.addEventListener('change',e=>{
    if(e.target.id!=='qr-receive')return;
    expectReceive=e.target.checked;
    const r=S.ck.res;
    if(r?.qr){
      r.qr=QrPayload.parse(r.qr.raw,expectReceive);
      r.v=risk(r.qr,r.analysis,r.linkChecks);
      draw();
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('#qr-camera')?.hidden===false)stop()});
  return {input,choose,upload,camera,stop,clear,render,analyze};
})();
