// Ephemeral worker. All pixel buffers, metadata and OpenCV allocations are
// released when the parent terminates the job. No image data leaves this page.
importScripts('/opencv.js','/exifr.js');

async function metadata(file){
  const type=file.type==='image/jpeg'?'JPEG':'PNG';
  try{
    const tags=await exifr.parse(file,{pick:['Software','ModifyDate','DateTimeOriginal','Make','Model'],tiff:true,exif:true,xmp:true});
    const details=[type+'.'];
    if(tags?.Software)details.push(/photoshop|gimp|canva|snapseed|lightroom|paint|picsart/i.test(String(tags.Software))?
      'An editing application is named in the software tag. Export alone can set this.':'Software tag present.');
    if(tags?.Make||tags?.Model)details.push('Device tag present.');
    if(tags?.ModifyDate||tags?.DateTimeOriginal)details.push('File timestamp metadata present.');
    if(details.length===1)details.push('No relevant metadata found. This is common for screenshots.');
    return details.join(' ');
  }catch{return type+'. Metadata unavailable.'}
}
function blocking(gray,w,h,jpeg,native){
  if(!jpeg)return 'PNG uses lossless compression. Prior compression is unknown.';
  if(!native)return 'JPEG block check skipped on resized images.';
  let edge=0,inside=0,n=0,m=0;
  for(let y=1;y<h;y++)for(let x=1;x<w;x++){
    const i=y*w+x,dx=Math.abs(gray[i]-gray[i-1]),dy=Math.abs(gray[i]-gray[i-w]);
    if(x%8===0){edge+=dx;n++}else{inside+=dx;m++}
    if(y%8===0){edge+=dy;n++}else{inside+=dy;m++}
  }
  const ratio=(edge/n+.1)/(inside/m+.1);
  return 'JPEG 8-pixel boundary contrast '+ratio.toFixed(2)+'× interior. '+(ratio>1.35?'Block artifacts may affect detail.':'No pronounced grid contrast.');
}
function fingerprint(cv,gray){
  const small=new cv.Mat();
  cv.resize(gray,small,new cv.Size(17,17),0,0,cv.INTER_AREA);
  let hash='';
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const i=y*17+x;
    for(const step of [1,17]){
      const d=small.data[i]-small.data[i+step];
      hash+=d>3?'1':d< -3?'2':'0';
    }
  }
  small.delete();
  return hash;
}
function median(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  return sorted[Math.floor(sorted.length/2)];
}
function findRegions(cv,gray,rows,sx,sy){
  const w=gray.cols,h=gray.rows;
  const edges=new cv.Mat(),contours=new cv.MatVector(),hierarchy=new cv.Mat();
  cv.Canny(gray,edges,17,42);
  cv.findContours(edges,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);
  const patches=[];
  const avg=(x,y,width,height)=>{
    const roi=gray.roi(new cv.Rect(x,y,width,height));
    const v=cv.mean(roi)[0];roi.delete();return v;
  };
  for(let i=0;i<Math.min(contours.size(),8000);i++){
    const c=contours.get(i),b=cv.boundingRect(c),area=cv.contourArea(c);
    c.delete();
    const {x,y,width:a,height:d}=b;
    if(a<45||d<16||a>w*.78||d>h*.32||x<5||y<5||x+a+5>=w||y+d+5>=h||area<.87*a*d)continue;
    const diff=Math.abs((avg(x+4,y+2,a-8,2)+avg(x+4,y+d-4,a-8,2)-
      avg(x+4,y-4,a-8,2)-avg(x+4,y+d+2,a-8,2))/2);
    if(diff>=12)patches.push(b);
  }
  const regions=[];
  for(const row of rows){
    const words=row.words.map(b=>{
      // OCR selects word candidates. Measure visible glyphs on the original
      // pixels using Otsu segmentation rather than trusting the OCR baseline.
      const x=Math.max(0,Math.floor(b.x0*sx)),y=Math.max(0,Math.floor(b.y0*sy));
      const width=Math.min(w-x,Math.ceil(b.x1*sx)-x),height=Math.min(h-y,Math.ceil(b.y1*sy)-y);
      if(width<6||height<9)return {height:0};
      const roi=gray.roi(new cv.Rect(x,y,width,height)),mask=new cv.Mat();
      cv.threshold(roi,mask,0,255,cv.THRESH_BINARY|cv.THRESH_OTSU);
      if(cv.countNonZero(mask)>width*height/2)cv.bitwise_not(mask,mask);
      const ink=cv.boundingRect(mask);
      roi.delete();mask.delete();
      return {x:x+ink.x,y:y+ink.y,end:x+ink.x+ink.width,base:y+ink.y+ink.height,height:ink.height};
    })
      .filter(b=>b.height>=9&&b.end-b.x>=6);
    if(words.length<2)continue;
    for(const word of words){
      const patch=patches.find(b=>word.x>=b.x-3&&word.end<=b.x+b.width+3&&word.y>=b.y-3&&word.base<=b.y+b.height+3&&
        b.height<word.height*3&&b.width<(word.end-word.x)*4);
      const why=[];
      if(patch)why.push('A rectangular contrast boundary surrounds text within a line.');
      // Keep the candidate and any other words inside its box out of the baseline.
      const peers=patch?words.filter(b=>b.end<=patch.x||b.x>=patch.x+patch.width):words;
      const typical=median(peers.map(b=>b.height)),base=median(peers.map(b=>b.base));
      if(peers.length>=2&&(patch||words.length>=3)){
        if(word.height>typical*1.45||word.height<typical*.58)why.push('Text height differs from neighboring words.');
        if(Math.abs(word.base-base)>typical*.32)why.push('Baseline differs from adjacent words.');
      }else if(patch&&peers.length===1){
        // With one peer require both edges displaced together, or a size AND baseline mismatch.
        const bottom=word.base-base,top=word.y-peers[0].y;
        const shift=top*bottom>0&&Math.abs(top)>typical*.32;
        const size=word.height>typical*1.45||word.height<typical*.58;
        if(Math.abs(bottom)>typical*.32&&(shift||size))
          why.push(shift?'Both text edges are vertically displaced from the neighboring word.':'Text size and baseline both differ from the neighboring word.');
      }
      if(!why.length)continue;
      const x=Math.max(0,patch?patch.x:word.x-3),y=Math.max(0,patch?patch.y:word.y-3);
      const width=patch?.width||word.end-x+3,height=patch?.height||word.base-y+3;
      const region={x:x*100/w,y:y*100/h,w:Math.min(w-x,width)*100/w,h:Math.min(h-y,height)*100/h,
        reason:why.join(' '),correlated:!!patch&&why.length>1};
      if(!regions.some(r=>r.x===region.x&&r.y===region.y))regions.push(region);
    }
  }
  return regions.sort((a,b)=>Number(b.correlated)-Number(a.correlated)).slice(0,6);
}
self.onmessage=async({data:{file,lines,w,h}})=>{
  try{
    const cv=await self.cv;
    const img=await createImageBitmap(file);
    const scale=Math.min(1,2000/Math.max(img.width,img.height));
    const canvas=new OffscreenCanvas(Math.round(img.width*scale),Math.round(img.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
    const src=cv.matFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height));
    const gray=new cv.Mat();
    cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);src.delete();
    const hash=fingerprint(cv,gray);
    const compression=blocking(gray.data,gray.cols,gray.rows,file.type==='image/jpeg',scale===1);
    const regions=findRegions(cv,gray,lines,gray.cols/w,gray.rows/h);
    gray.delete();
    self.postMessage({meta:await metadata(file),regions,hash,compression,lines:lines.length});
  }catch(e){self.postMessage(null)}
};
