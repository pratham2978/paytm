
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
/* ---------- Page UI ---------- */
$$('.signs button').forEach(b=>b.onclick=()=>{const o=b.getAttribute('aria-expanded')!='true';b.setAttribute('aria-expanded',o);$$('.sms mark[data-k="'+b.dataset.k+'"]').forEach(m=>m.classList.toggle('hot',o))});
const W={en:'Complaints have been reported about this account. Stop before you enter your UPI PIN.',hi:'इस खाते के बारे में पहले शिकायतें मिली हैं। UPI PIN डालने से पहले रुकिए।',mr:'या खात्याबद्दल यापूर्वी तक्रारी आल्या आहेत. UPI PIN टाकण्यापूर्वी थांबा.'};
$$('.lang button').forEach(b=>b.onclick=()=>{$$('.lang button').forEach(x=>x.setAttribute('aria-pressed',x==b));const w=$('#warn');w.textContent=W[b.dataset.l];w.lang=b.dataset.l});
const pb=$('#pb'),sa=$('#sa');
const V={
start:()=>{pb.innerHTML='<p class="muted">Collect request, simulated</p><p class="amt">₹5,000</p><p>To <b>kyc.update@ybl</b></p><p class="muted">Arrived minutes after an urgent KYC message.</p><div class="row"><button class="pri" data-a="pay">Pay ₹5,000</button><button data-a="cancel">Cancel</button></div>'},
pay:()=>{pb.innerHTML='<p class="muted">Waiting before PIN entry</p><p class="amt">₹5,000</p><p>To <b>kyc.update@ybl</b></p>';sa.innerHTML='<h3>Pause. Do not enter your PIN yet.</h3><p>In this simulation, Saathi flags the payment because:</p><ul><li>You have never paid this ID before.</li><li>The request followed an urgent suspension message.</li><li>The message said ₹10, this request is ₹5,000.</li><li>Entering a PIN is for sending money, so a "refund" or "verification" that needs it is a red flag.</li></ul><div class="row"><button class="pri" data-a="cancel">Cancel payment</button><button data-a="go">Continue anyway (simulated)</button></div>'},
cancel:()=>{pb.innerHTML='<p class="amt">₹0</p><p>Payment cancelled. Nothing was sent.</p><div class="row"><button data-a="reset">Run it again</button></div>';sa.innerHTML='<h3>Good call.</h3><p>You stopped before the PIN. If you want to be sure, open the official Paytm app yourself and look at your KYC status there, never through a link in a message.</p>'},
go:()=>{pb.innerHTML='<p class="amt">₹0</p><p>Simulation ended. No money moved.</p><div class="row"><button data-a="reset">Run it again</button></div>';sa.innerHTML='<h3>If this had been real, act now.</h3><ul><li>Note the amount, time, transaction ID and payee UPI ID.</li><li>Call 1930 as soon as you can. Early reports matter.</li><li>Report it at cybercrime.gov.in and tell your bank.</li><li>Keep the message and screenshots.</li></ul><p class="muted">Saathi helps you collect these. Recovery is never guaranteed.</p>'},
reset:()=>{V.start();sa.innerHTML='<h3>Saathi is watching this payment.</h3><p>Choose Pay or Cancel on the left to see what the pause looks like. All names, IDs and amounts here are invented.</p>'}};
pb.onclick=sa.onclick=e=>{const a=e.target.dataset&&e.target.dataset.a;if(a){V[a]();if(a=='pay'||a=='cancel'||a=='go'){const b=sa.querySelector('button');}}};
V.start();
/* ---------- Hero timeline state ---------- */
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches,END=8.8;
let T0=0,skipped=false,fx=$$('[data-at]');
const nowS=()=>performance.now()/1000;
const clock=()=>skipped||RM?END+(nowS()-skipT):nowS()-T0;let skipT=performance.now()/1000;
function setT(t){T0=nowS()-t}
function showAll(){fx.forEach(e=>e.classList.add('on'))}
function nogl(){document.documentElement.classList.add('nogl');showAll();$('.ctl').style.display='none'}
if(!window.THREE){nogl()}else{try{hero()}catch(e){console.warn(e);nogl()}}
function hero(){
const cvs=$('#c'),mob=()=>innerWidth<=880;
const R=new THREE.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'});
R.outputEncoding=THREE.sRGBEncoding;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=.92;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
const sc=new THREE.Scene();sc.background=new THREE.Color(0x0B1624);sc.fog=new THREE.FogExp2(0x0B1624,.024);
const cam=new THREE.PerspectiveCamera(28,1,.05,120);
/* procedural helpers */
const mk=n=>{const c=document.createElement('canvas');c.width=c.height=n;return c};
const hs=(x,y)=>{const h=Math.sin(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h)};
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return hs(i,j)*(1-u)*(1-v)+hs(i+1,j)*u*(1-v)+hs(i,j+1)*(1-u)*v+hs(i+1,j+1)*u*v};
const tex=(c,srgb)=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(srgb)t.encoding=THREE.sRGBEncoding;return t};
function walnut(){const n=512,c=mk(n),x=c.getContext('2d'),a=x.createImageData(n,n),P=[[33,20,13],[48,32,23],[73,48,30]],mx=(p,q,u)=>[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u,p[2]+(q[2]-p[2])*u];
for(let j=0;j<n;j++)for(let i=0;i<n;i++){const p=Math.floor(j/128),q=vn(i*.006+p*13,j*.04+p*5),g=.5+.5*Math.sin(j*.11+q*9+p*2),f=vn(i*.03+p*3,j*.7),l=vn(i*.002+p*7,j*.3);
let v=Math.min(Math.max((g*.45+f*.3+q*.15+l*.1-.12)/.72,0),1),k=(j*n+i)*4,o=v<.5?mx(P[0],P[1],v*2):mx(P[1],P[2],(v-.5)*2);if(j%128<2)o=[P[0][0]*.6,P[0][1]*.6,P[0][2]*.6];
a.data[k]=o[0];a.data[k+1]=o[1];a.data[k+2]=o[2];a.data[k+3]=255}
x.putImageData(a,0,0);return tex(c,1)}
function scr(base,n,brushed,cnt){const c=mk(512),x=c.getContext('2d');x.fillStyle='rgb('+base+','+base+','+base+')';x.fillRect(0,0,512,512);
for(let i=0;i<cnt;i++){const px=Math.random()*512,py=Math.random()*512,l=brushed?80+Math.random()*300:5+Math.random()*60,an=brushed?Math.PI/2+(Math.random()-.5)*.03:Math.random()*Math.PI;x.strokeStyle='rgba(255,255,255,'+(.03+Math.random()*(brushed?.1:.28))+')';x.lineWidth=brushed?.6:.5;x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(an)*l,py+Math.sin(an)*l);x.stroke()}
const d=x.getImageData(0,0,512,512);for(let i=0;i<d.data.length;i+=4){const g=(Math.random()-.5)*n;d.data[i]+=g;d.data[i+1]+=g;d.data[i+2]+=g}x.putImageData(d,0,0);const t=tex(c);t.repeat.set(.6,.6);return t}
/* environment */
const es=new THREE.Scene(),gc=mk(256),gx=gc.getContext('2d'),gg=gx.createLinearGradient(0,0,0,256);gg.addColorStop(0,'#3a2c1e');gg.addColorStop(.5,'#16110c');gg.addColorStop(1,'#050403');gx.fillStyle=gg;gx.fillRect(0,0,256,256);
es.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,16),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(gc),side:THREE.BackSide})));
[[[-16,13,15],[16,9],[3.4,2.2,1.05]],[[12,8,-15],[18,2.5],[.9,.9,.85]],[[22,3,7],[2.5,10],[2.2,1.3,.55]]].forEach(([p,s,c])=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(s[0],s[1]),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.material.color.setRGB(c[0],c[1],c[2]);m.position.set(...p);m.lookAt(0,1,0);es.add(m)});
const pm=new THREE.PMREMGenerator(R);sc.environment=pm.fromScene(es,.02).texture;
/* lights */
const key=new THREE.DirectionalLight(0xD6A064,1.7);key.position.set(-6,9,8);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-6,right:14,top:7,bottom:-6,near:1,far:32});key.shadow.bias=-.0004;key.shadow.normalBias=.02;key.target.position.set(4,0,0);sc.add(key,key.target);
sc.add(new THREE.HemisphereLight(0x8c7a66,0x1a120b,.38));
const rim=new THREE.DirectionalLight(0xdfe6ee,1.1);rim.position.set(7,4,-9);sc.add(rim);
const amb=new THREE.DirectionalLight(0xff9a45,.8);amb.position.set(-5,3.2,-8);sc.add(amb);
const hero1=new THREE.SpotLight(0xD6A064,0,30,.42,1,0);hero1.position.set(0,6,7.5);hero1.target.position.set(4.6,.6,0);sc.add(hero1,hero1.target);
/* floor */
const wc=walnut();wc.repeat.set(7,7);
const fl=new THREE.Mesh(new THREE.PlaneGeometry(90,90,128,128),new THREE.MeshLambertMaterial({map:wc,color:0xffffff}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
/* dominoes */
const Wd=1.05,H=2,t=.36,S=1.5,b=.035;
const r=.07,ex=(Wd-2*b)/2,ey=(H-2*b)/2;
function outline(){const sh=new THREE.Shape();sh.moveTo(-ex+r,-ey);sh.lineTo(ex-r,-ey);sh.quadraticCurveTo(ex,-ey,ex,-ey+r);sh.lineTo(ex,ey-r);sh.quadraticCurveTo(ex,ey,ex-r,ey);sh.lineTo(-ex+r,ey);sh.quadraticCurveTo(-ex,ey,-ex,ey-r);sh.lineTo(-ex,-ey+r);sh.quadraticCurveTo(-ex,-ey,-ex+r,-ey);return sh}
const fixG=g=>{g.translate(0,0,-(t-2*b)/2);g.rotateY(Math.PI/2);g.translate(0,H/2,0);return g};
const xo=n=>({depth:t-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:4,curveSegments:n});
const geo=fixG(new THREE.ExtrudeGeometry(outline(),xo(8)));
/* black tiles: pip sockets are real holes in the extrusion (faces point -x), ivory plugs sit recessed inside */
const PP={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]};
const PIPR=.12,PD=.05,PIPS=[[6,4],[5,3],[2,6],[4,1]];
const pipXY=([a,c2])=>{const o=[];[[a,.45],[c2,-.45]].forEach(([n,cy])=>PP[n].forEach(([dx,dy])=>o.push([-dx*.26,cy-dy*.26])));return o};
const pg=PIPS.map(pr=>{const sh=outline();pipXY(pr).forEach(([x,y])=>{const hp=new THREE.Path();hp.absarc(x,y,PIPR,0,Math.PI*2,true);sh.holes.push(hp)});return fixG(new THREE.ExtrudeGeometry(sh,xo(14)))});
const C=h=>new THREE.Color(h).convertSRGBToLinear();
const soft=(base,amp,fx,fy)=>{const c=mk(256),x=c.getContext('2d'),d=x.createImageData(256,256);for(let j=0;j<256;j++)for(let i=0;i<256;i++){const g=base+amp*(vn(i*fx,j*fy)-.5),k=(j*256+i)*4;d.data[k]=d.data[k+1]=d.data[k+2]=g;d.data[k+3]=255}x.putImageData(d,0,0);return tex(c)};
const sK=soft(236,34,.035,.035),sA=soft(226,26,.012,.9);
const M={
k:new THREE.MeshPhysicalMaterial({color:C(0x0b0b0c),metalness:0,roughness:.2,roughnessMap:sK,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:.85}),
b:new THREE.MeshPhysicalMaterial({color:C(0x0A9AE0),metalness:.92,roughness:.4,roughnessMap:sA,clearcoat:.25,clearcoatRoughness:.35,envMapIntensity:1.1}),
g:new THREE.MeshPhysicalMaterial({color:C(0x174D35),metalness:.05,roughness:.3,clearcoat:.6,clearcoatRoughness:.18,envMapIntensity:.7})};
const pat=(m,gain,rim)=>{m.customProgramCacheKey=()=>'dp'+gain+'_'+rim;m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );','float rf=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),3.);outgoingLight=outgoingLight*'+gain.toFixed(3)+'+vec3(1.,.62,.3)*rf*'+rim.toFixed(3)+';gl_FragColor = vec4( outgoingLight, diffuseColor.a );')}};
[M.k,M.b,M.g].forEach(m=>m.fog=false);pat(M.k,1,.26);pat(M.b,1.18,.12);pat(M.g,1.17,.12);
const brass=new THREE.MeshStandardMaterial({color:0xa98443,metalness:1,roughness:.32});brass.fog=false;
const bc=mk(128),bx=bc.getContext('2d'),bgd=bx.createRadialGradient(64,64,0,64,64,64);bgd.addColorStop(0,'rgba(0,0,0,.75)');bgd.addColorStop(1,'rgba(0,0,0,0)');bx.fillStyle=bgd;bx.fillRect(0,0,128,128);const blobT=new THREE.CanvasTexture(bc);
const D=[];
for(let i=0;i<6;i++){const g=new THREE.Group();g.position.set(i*S+t/2,0,0);const m=new THREE.Mesh(i<4?pg[i]:geo,i<4?M.k:i==4?M.b:M.g);m.position.x=-t/2;m.castShadow=m.receiveShadow=true;g.add(m);
if(i<4){const l=new THREE.Mesh(new THREE.BoxGeometry(t+.007,.016,Wd-.16),brass);l.position.set(-t/2,H/2,0);g.add(l)}
sc.add(g);
const bl=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.2),new THREE.MeshBasicMaterial({map:blobT,transparent:true,depthWrite:false,opacity:.6,fog:false}));bl.rotation.x=-Math.PI/2;bl.position.set(i*S,.004,0);sc.add(bl);D.push({g,bl})}
/* metallic gold rupee: a real bold glyph, with a blurred copy as emboss height map */
const rc=mk(512),rc2=mk(512),rx=rc.getContext('2d'),rb=rc2.getContext('2d');
const rt=new THREE.CanvasTexture(rc),rbT=new THREE.CanvasTexture(rc2);rt.anisotropy=rbT.anisotropy=8;
const RF='600 600px "Instrument Sans","Noto Sans","Segoe UI","Nirmala UI",Inter,Arial,sans-serif';
function drawRupee(){rx.fillStyle='#000';rx.fillRect(0,0,512,512);rx.fillStyle=rx.strokeStyle='#fff';rx.font=RF;rx.textAlign='center';rx.textBaseline='middle';rx.lineJoin='round';rx.lineWidth=26;rx.strokeText('\u20B9',256,276);rx.fillText('\u20B9',256,276);
rb.fillStyle='#000';rb.fillRect(0,0,512,512);rb.save();rb.font=RF;rb.textAlign='center';rb.textBaseline='middle';rb.lineJoin='round';rb.lineWidth=26;rb.fillStyle=rb.strokeStyle=rb.shadowColor='#fff';rb.shadowBlur=18;rb.shadowOffsetX=1024;rb.strokeText('\u20B9',256-1024,276);rb.fillText('\u20B9',256-1024,276);rb.restore();rt.needsUpdate=rbT.needsUpdate=true}
drawRupee();document.fonts&&document.fonts.load('600 100px "Instrument Sans"','\u20B9').then(drawRupee).catch(()=>{});
const rp=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),new THREE.MeshStandardMaterial({color:C(0xE2B652),emissive:C(0x6b4912),metalness:1,roughness:.24,alphaMap:rt,bumpMap:rbT,bumpScale:1.6,transparent:true,alphaTest:.4,envMapIntensity:2.8,polygonOffset:true,polygonOffsetFactor:-2}));
rp.rotation.y=-Math.PI/2;rp.position.set(-t-.003,1.02,0);rp.material.fog=false;D[5].g.add(rp);
/* ivory pips recessed in their sockets */
const ivory=new THREE.MeshPhysicalMaterial({color:C(0xeee5cf),roughness:.34,clearcoat:.5,clearcoatRoughness:.2,envMapIntensity:.9});
ivory.fog=false;pat(ivory,1,.1);
const plugG=new THREE.CylinderGeometry(PIPR-b+.004,PIPR-b+.004,t-2*PD,28);plugG.rotateZ(Math.PI/2);
PIPS.forEach((pr,i)=>pipXY(pr).forEach(([x,y])=>{const q=new THREE.Mesh(plugG,ivory);q.position.set(-t/2,1+y,-x);q.receiveShadow=true;D[i].g.add(q)}));
/* white paytm wordmark on the blue tile */
const wm=document.createElement('canvas');wm.width=1024;wm.height=512;const wmx=wm.getContext('2d'),wmT=tex(wm,1);
function drawWM(){wmx.clearRect(0,0,1024,512);wmx.fillStyle='#fff';wmx.font='700 250px "Instrument Sans",Arial,Helvetica,sans-serif';wmx.textAlign='center';wmx.textBaseline='middle';if('letterSpacing' in wmx)wmx.letterSpacing='-6px';wmx.fillText('paytm',512,262);wmT.needsUpdate=true}
drawWM();document.fonts&&document.fonts.load('700 100px "Instrument Sans"').then(drawWM).catch(()=>{});
const wp=new THREE.Mesh(new THREE.PlaneGeometry(.86,.43),new THREE.MeshStandardMaterial({map:wmT,transparent:true,roughness:.4,metalness:0,emissive:new THREE.Color(.34,.34,.34),emissiveMap:wmT,envMapIntensity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
wp.rotation.y=-Math.PI/2;wp.position.set(-t-.003,1,0);wp.material.fog=false;D[4].g.add(wp);
/* choreography: each tile falls freely until the next one supports it, then rides on it (no floating, no overlap) */
function solve(p){let lo=0,hi=1.5;const n=[-Math.cos(p),Math.sin(p)];for(let k=0;k<50;k++){const a=(lo+hi)/2,qx=-S+H*Math.sin(a),qy=H*Math.cos(a),f=n[0]*(qx+t*Math.cos(p))+n[1]*(qy-t*Math.sin(p));f>0?lo=a:hi=a}return lo}
const TC=solve(0),LUT=[];for(let k=0;k<=96;k++)LUT.push(solve(k/96*1.4));
const sv=p=>{p=Math.min(Math.max(p,0),1.4)*96/1.4;const k=Math.min(Math.floor(p),95),f=p-k;return LUT[k]*(1-f)+LUT[k+1]*f};
const ST=[1.8,2.8,3.6,4.25],TT=[1,.8,.65,.55];
const warp=w=>w<4.5?w:w<6?4.5+.4*(w-4.5):w<6.8?5.1+.4*(w-6)+.375*(w-6)**2:5.66+(w-6.8);
function own(i,s){const u=s-ST[i];if(u<=0)return 0;const T=TT[i],v0=i?.8*TC/T:0,al=2*(TC-v0*T)/(T*T);return Math.min(v0*u+.5*al*u*u,1.45)}
const AN=[0,0,0,0,0];
function angles(s){const e=s-(ST[3]+TT[3]);AN[4]=e>0?.02*Math.exp(-e*2.4)*(1-Math.cos(e*13))/2:0;
AN[3]=Math.min(own(3,s),sv(AN[4]));for(let i=2;i>=0;i--)AN[i]=Math.min(own(i,s),sv(AN[i+1]));return AN}
/* camera path: [t, pos, target] with Hermite interpolation */
const K=[[0,-4.2,1,3.7,1.5,1.15,0],[1.7,-3.4,.9,3.6,1.7,1.15,0],[2.4,-1.2,.65,4.3,2.4,1.2,0],[3.3,.8,.7,4.4,3.6,1.25,0],[4,2.2,.9,4.6,5,1.2,0],[4.7,3.4,1,5,6.6,1.2,0],[5.4,3.4,1.1,3.4,5.9,1.3,0],[6.3,2.3,1.5,4.6,5.6,1.2,0],[7.5,.9,1.5,8.4,5.2,1.1,0],[END,3.2,1.1,5.9,6.4,1.05,0]];
const cp=new THREE.Vector3(),ct=new THREE.Vector3();
function camAt(tm){tm=Math.min(tm,END);let i=0;while(i<K.length-2&&tm>K[i+1][0])i++;const a=K[i],c=K[i+1],h=c[0]-a[0],u=Math.min(Math.max((tm-a[0])/h,0),1),p=K[i-1],n=K[i+2],u2=u*u,u3=u2*u,o=[];
for(let j=1;j<7;j++){const m0=p?(c[j]-p[j])/(c[0]-p[0]):0,m1=n?(n[j]-a[j])/(n[0]-a[0]):0;o.push((2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*h*m0+(-2*u3+3*u2)*c[j]+(u3-u2)*h*m1)}
cp.set(o[0],o[1],o[2]);ct.set(o[3],o[4],o[5])}
/* real depth of field: colour pass + packed depth pass, then a depth-aware disc blur. Switched off automatically if frames run slow. */
let dofOn=true,rtC,rtD,dsz=new THREE.Vector2(1,1);
const gl2=R.capabilities.isWebGL2;
function mkRT(){rtC=gl2?new THREE.WebGLMultisampleRenderTarget(2,2,{format:THREE.RGBAFormat}):new THREE.WebGLRenderTarget(2,2,{format:THREE.RGBAFormat});rtC.texture.encoding=THREE.sRGBEncoding;
rtD=new THREE.WebGLRenderTarget(2,2,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat})}
mkRT();
const dMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
const dofMat=new THREE.ShaderMaterial({uniforms:{tC:{value:null},tD:{value:null},px:{value:new THREE.Vector2()},nf:{value:new THREE.Vector2(.05,120)},focus:{value:8},ap:{value:1},mx:{value:6}},
vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:`#include <packing>
varying vec2 vUv;uniform sampler2D tC,tD;uniform vec2 px,nf;uniform float focus,ap,mx;
float dist(vec2 uv){float d=unpackRGBAToDepth(texture2D(tD,uv));return nf.x*nf.y/(nf.y-(nf.y-nf.x)*d);}
float coc(float d){return min(ap*abs(d-focus)/d,1.)*mx;}
void main(){float d0=dist(vUv),c0=coc(d0);vec3 acc=texture2D(tC,vUv).rgb;float ws=1.;
float ang=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
for(int i=0;i<20;i++){float fi=float(i)+.5,r=sqrt(fi/20.),th=fi*2.39996323+ang;vec2 o=vec2(cos(th),sin(th))*r*mx;vec2 uv=vUv+o*px;float ds=dist(uv),cs=coc(ds);float lim=ds<d0?cs:min(cs,c0);float l=length(o);float w=smoothstep(l-1.,l+1.,lim);acc+=texture2D(tC,uv).rgb*w;ws+=w;}
gl_FragColor=vec4(acc/ws,1.);}`,depthTest:false,depthWrite:false});
const qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),dofMat));
/* size */
let w=1,h=1,PR=1,fov0=31,FV=31;function size(){const p=PR=Math.min(devicePixelRatio||1,mob()?1.5:2);w=cvs.clientWidth;h=cvs.clientHeight;R.setPixelRatio(p);R.setSize(w,h,false);const a=w/h;cam.aspect=a;cam.fov=mob()?(a>1.3?28:Math.min(58,28+(1.3-a)*38)):31;fov0=cam.fov;cam.updateProjectionMatrix();
const q=Math.min(p,1.5);rtC.setSize(Math.round(w*q),Math.round(h*q));rtD.setSize(Math.round(w*q/2),Math.round(h*q/2));dofMat.uniforms.px.value.set(1/rtC.width,1/rtC.height);dofMat.uniforms.mx.value=(mob()?5:7)*q}
addEventListener('resize',()=>{size();frame(true)});size();
/* controls */
function play(){skipped=false;fx.forEach(e=>e.classList.remove('on'));setT(0);$('#skip').style.visibility='visible';run=true;kick()}
function skip(){skipped=true;skipT=nowS();showAll();$('#skip').style.visibility='hidden';run=true;kick()}
$('#rep').onclick=e=>{if(e.detail)e.currentTarget.blur();RM?0:play()};$('#skip').onclick=skip;
const LB=$$('.lb'),LP=LB.map((e,i)=>new THREE.Vector3(i*S+(i<4?.3:0),2.28,0)),pv=new THREE.Vector3(),copyEl=$('.copy');let LS=null;
const meas=()=>{LS=LB.map(e=>{e.style.removeProperty('--lead');return[e.offsetWidth,e.offsetHeight-10]})};
addEventListener('resize',()=>{LS=null});document.fonts&&document.fonts.ready.then(()=>{LS=null;fk=''});
/* labels never hide once their domino is in frame: overlaps are resolved by lifting the label (longer leader line) */
function placeLabels(tm){if(!LS)meas();const ox=cvs.offsetLeft,gone=tm>=5.7,hr=cvs.getBoundingClientRect(),cr=copyEl.getBoundingClientRect(),X=[cr.left-hr.left-12,cr.top-hr.top-8,cr.right-hr.left+12,cr.bottom-hr.top+8],rs=[],fin=tm>=END-1.2,hit=(r,q)=>r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1];
const Y=i=>(-pv.copy(LP[i]).project(cam).y*.5+.5)*h,ya=Math.min(Y(4),Y(5));
for(const i of [5,4,3,2,1,0]){const e=LB[i];if(i<4&&gone){e.classList.remove('in');continue}pv.copy(LP[i]).project(cam);let x=(pv.x*.5+.5)*w,y=(-pv.y*.5+.5)*h;const[lw,th]=LS[i],m=lw/2+8;
if(i>3)y=ya;let ok=pv.z<1&&x>m*.5&&x<w-m*.5&&y>h*.06&&y<h*.97;if(fin)x=Math.min(Math.max(x,m),w-m);else if(ok&&(x<m||x>w-m))x=Math.min(Math.max(x,m),w-m);
const top=h*.12,room=Math.max(0,y-th-3-top),dm=Math.max(0,lw/2-8),ds=[0,-.35,.35,-.7,.7,-1,1].map(f=>f*dm),box=(L,dx)=>[x+dx-lw/2-8,y-(th+L+3)-6,x+dx+lw/2+8,y-L+1];
let L=9,dx=0,best=1e9;
for(let l=9;l<=9+room;l+=8)for(const d of ds){const r=box(l,d);if(!hit(r,X)&&!rs.some(q=>hit(r,q))){const c=(l-9)*6+Math.abs(d)*.6;if(c<best){best=c;L=l;dx=d}}}
if(best>1e8)for(let g=0;g<3;g++)for(const q of rs)if(hit(box(L,dx),q))L=Math.max(L,Math.ceil(y+1-q[1])+2);
if(ok||fin){rs.push(box(L,dx));e.style.setProperty('--lead',L+'px');e.style.setProperty('--tx',(-dx).toFixed(1)+'px');e.style.transform='translate('+(ox+x+dx-lw/2).toFixed(1)+'px,'+(y-th-L-3).toFixed(1)+'px)'}
e.classList.toggle('in',ok||fin)}}
let run=true,vis=true,raf=0,last=0,ema=16,fn=0,first=true;
new IntersectionObserver(e=>{vis=e[0].isIntersecting;kick()}).observe($('#hero'));
document.addEventListener('visibilitychange',kick);
const sstep=(a,b,x)=>{x=Math.min(Math.max((x-a)/(b-a),0),1);return x*x*(3-2*x)};
/* final framing: solves camera distance and target so all six dominoes sit inside the free part of the viewport (clear of the headline) */
let fk='';const tc=new THREE.PerspectiveCamera(),tp=new THREE.Vector3(),FP=[];
for(const x of[-.05,7.7])for(const y of[0,2])for(const z of[-.52,.52])FP.push(new THREE.Vector3(x,y,z));
function fitFinal(){
const m=mob(),a=w/h,fv=Math.max(20,fov0*.65),TS=Math.tan(fv*Math.PI/360),sx=m?0:.24,sy=m?.38:.1,psi=.44,sn=Math.sin(psi),cs=Math.cos(psi);
let lo=m?-.77:-.79,hi=m?.77:.73,yl=-.8,yh=.62,cyd=.18;
if(m){const hr=cvs.getBoundingClientRect(),cr=copyEl.getBoundingClientRect();yl=Math.max(yl,1-2*(cr.top-hr.top)/h+.03);if(yl>yh-.15)yl=yh-.15;cyd=(yl+yh)/2}
const cxd=(lo+hi)/2;let Tx=3.75,Ty=1,dh=10;FV=fv;tc.fov=fv;tc.aspect=a;tc.near=.05;tc.far=120;tc.updateProjectionMatrix();
const ext=()=>{tc.position.set(Tx-dh*sn,Ty+.1,dh*cs);tc.lookAt(Tx,Ty,0);tc.updateMatrixWorld();let x0=9,x1=-9,y0=9,y1=-9;for(const p of FP){tp.copy(p).project(tc);const X=tp.x+sx,Y=tp.y+sy;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}return[x0,x1,y0,y1]};
for(let it=0;it<8;it++){let l=3,u=120;for(let k=0;k<26;k++){dh=(l+u)/2;const e=ext();(e[1]-e[0]<=hi-lo&&e[3]-e[2]<=yh-yl)?u=dh:l=dh}dh=u;const e=ext();Tx+=((e[0]+e[1])/2-cxd)*dh*TS*a/cs;Ty+=((e[2]+e[3])/2-cyd)*dh*TS}
const ce=new THREE.Vector3(Tx-dh*sn,Ty+.1,dh*cs),k=K[K.length-1];
if(m){const Z=2.05;k[1]=Tx+1.1+(ce.x-Tx)/Z;k[2]=Ty+(ce.y-Ty)/Z;k[3]=ce.z/Z;k[4]=Tx+1.1;k[5]=Ty;k[6]=0}else{k[1]=ce.x;k[2]=ce.y;k[3]=ce.z;k[4]=Tx;k[5]=Ty;k[6]=0}}
function frame(force){const fkey=w+'x'+h+(mob()?'m':'d');if(fkey!==fk){fk=fkey;fitFinal()}let tm=clock();const s=warp(Math.min(tm,END)),A=angles(s);
for(let i=0;i<4;i++){D[i].g.rotation.z=-A[i];D[i].bl.material.opacity=.6*Math.max(0,1-A[i]/.6)}
D[4].g.rotation.z=-A[4];
camAt(tm);const dr=tm>END?Math.min((tm-END)/3,1):0,sw=Math.sin((tm-END)*.35)*.35*dr;cp.x+=sw;cp.y+=Math.sin((tm-END)*.27)*.08*dr;
const sm=sstep(1.3,3.6,tm);hero1.intensity=2.3*sstep(0,1.5,tm);
if(mob()){cp.x-=1.1*sm;ct.x-=1.1*sm;cp.sub(ct).multiplyScalar(1+1.05*sm).add(ct)}cp.y=Math.max(cp.y,.3);
cam.fov=fov0+(FV-fov0)*sstep(6.3,END,tm);cam.position.copy(cp);cam.lookAt(ct);sc.fog.density=.024*Math.min(1,Math.max(.4,8/cp.distanceTo(ct)));
if(mob())cam.setViewOffset(w,h,0,h*.19*sm,w,h);else cam.setViewOffset(w,h,-w*.12,h*.05*sstep(6.5,END,tm),w,h);
if(dofOn){R.setRenderTarget(rtC);R.render(sc,cam);
const bg=sc.background;sc.background=null;R.setClearColor(0xffffff,1);sc.overrideMaterial=dMat;R.shadowMap.autoUpdate=false;R.setRenderTarget(rtD);R.render(sc,cam);R.shadowMap.autoUpdate=true;sc.overrideMaterial=null;sc.background=bg;
R.setRenderTarget(null);const U=dofMat.uniforms;U.tC.value=rtC.texture;U.tD.value=rtD.texture;U.focus.value=cp.distanceTo(ct);U.ap.value=1.9-1.15*sstep(0,4.5,tm);R.render(qs,qc)}
else R.render(sc,cam);
placeLabels(tm);
fx.forEach(el=>{if(!el.classList.contains('on')&&tm>=parseFloat(el.dataset.at))el.classList.add('on')});
if(tm>=END)$('#skip').style.visibility='hidden';
return tm}
/* exactly one rAF loop: kick() is a no-op while a frame is already scheduled */
function tick(ts){raf=0;if(!run||!vis||document.hidden)return;if(first){first=false;if(!skipped)setT(0)}
if(last){const d=ts-last;if(d<250)ema+=(d-ema)*.08}last=ts;
const tm=frame();if(dofOn&&++fn>60&&ema>40)dofOn=false;
if(RM||tm>END+40){/* idle drift stops after a while to save battery */run=false;return}
raf=requestAnimationFrame(tick)}
function kick(){if(!raf&&run&&vis&&!document.hidden){last=0;raf=requestAnimationFrame(tick)}}
if(RM){showAll();frame(true);run=false;$('#skip').style.display='none';$('#rep').style.display='none'}else{setT(0);kick()}
}
