// The Squeezebox, rebuilt. Metres; back wall at z=0, visitor at the door looking towards -z.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from './tex.js';
import {mesh,sdf} from './shapes.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z),PI=Math.PI,R=T.R,rr=(a,b)=>a+R()*(b-a);
export const ROOM={x0:-4.2,x1:4.2,z0:0,z1:7.4,h:3.05};
export async function build(){
 const scene=new THREE.Scene(),S=(o)=>new THREE.MeshStandardMaterial(o),lamps=[],tl=new THREE.TextureLoader();
 const img=async f=>{const i=new Image();i.src=f;await i.decode();return i};
 const photo=async f=>{const t=await tl.loadAsync(f);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
 T.reseed(11);
 const nrm=k=>new THREE.Vector2(k,k);
 const M={
  oak:S({...T.wood(0x3c2415,0x8a5f3a,{gloss:.36,seedo:1}),normalScale:nrm(.5)}),
  dark:S({...T.wood(0x20130b,0x553621,{gloss:.28,seedo:2}),normalScale:nrm(.4)}),
  mahog:S({...T.wood(0x321a0e,0x7d4b2a,{gloss:.3,seedo:3}),normalScale:nrm(.3)}),
  honey:S({...T.wood(0x6a4526,0xb98a57,{gloss:.3,seedo:4}),normalScale:nrm(.4)}),
  floor:S({...T.planks(0x4a3524,0x9c7b56,9),normalScale:nrm(.8)}),
  green:S({...T.wood(0x1d3a2e,0x31574a,{gloss:.34,seedo:5,contrast:.3}),normalScale:nrm(.35)}),
  paper:S({...T.damask(0x123626,0x2f5c3b),normalScale:nrm(.6)}),
  wall:S({...T.plaster(0xc9b893,.13,1024),normalScale:nrm(.6)}),
  ale:S({...T.weave(0x3c1410,0x6a2a22,{kind:'tweed',n:60})}),
  plaster:S({...T.plaster(0xd2c4a4,.14),normalScale:nrm(.7)}),
  brick:S({...T.brick(),normalScale:nrm(1)}),
  slate:S({...T.stone(0x34363a),normalScale:nrm(.6)}),
  oxblood:S({...T.leather(0x6a1512),normalScale:nrm(.7)}),
  hide:S({...T.leather(0x5d3016),normalScale:nrm(.8)}),
  velvet:S({...T.velvet(0x6e2a26),side:THREE.DoubleSide}),
  tile:S({color:0x0f4a38,roughness:.12}),
  brass:S({color:0xd9a441,metalness:1,roughness:.24}),
  gilt:S({color:0xc8933a,metalness:1,roughness:.42}),
  chrome:S({color:0xe8e4dc,metalness:1,roughness:.12}),
  iron:S({color:0x17171a,metalness:.7,roughness:.5}),
  black:S({color:0x0b0b0c,roughness:.35}),
  cream:S({color:0xefe2c4,roughness:.4}),
  stout:S({color:0x120603,roughness:.08}),
  foam:S({color:0xf0dfba,roughness:.85}),
  glass:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.03,metalness:0,transparent:true,opacity:.16,depthWrite:false}),
  wax:S({color:0xf3e3bf,roughness:.5,emissive:0xff9a40,emissiveIntensity:.25}),
 };
 const glow=(c,i)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i)});
 // world-scale UVs with the grain along the longest side
 function uvBox(g,k=1){g=g.index?g.toNonIndexed():g;g.computeBoundingBox();const s=g.boundingBox.getSize(V(0,0,0)),p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2),a=[s.x,s.y,s.z],L=a.indexOf(Math.max(...a)),ox=R(),oy=R();
  const q=[0,0,0];for(let f=0;f<p.count;f+=3){let nx=0,ny=0,nz=0;for(let j=0;j<3;j++){nx+=Math.abs(n.getX(f+j));ny+=Math.abs(n.getY(f+j));nz+=Math.abs(n.getZ(f+j))}const ax=nx>ny&&nx>nz?0:ny>nz?1:2,o=[0,1,2].filter(i=>i!==ax),U=o.includes(L)?L:o[0],W=o.find(i=>i!==U);
   for(let j=0;j<3;j++){q[0]=p.getX(f+j);q[1]=p.getY(f+j);q[2]=p.getZ(f+j);uv[(f+j)*2]=q[U]*k+ox;uv[(f+j)*2+1]=q[W]*k+oy}}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));return g}
 const add=(g,m,x=0,y=0,z=0,par=scene,o={})=>{const b=new THREE.Mesh(g,m);b.position.set(x,y,z);b.castShadow=o.cast!==false;b.receiveShadow=o.recv!==false;if(o.r)b.rotation.set(...o.r);par.add(b);return b};
 const box=(w,h,d,m,x,y,z,par,o={})=>add(uvBox(new RoundedBoxGeometry(w,h,d,o.seg||2,Math.min(o.rad??.006,w/2.01,h/2.01,d/2.01)),o.k||1),m,x,y,z,par,o);
 const lathe=(pts,m,x,y,z,par,o={})=>add(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),o.seg||40),m,x,y,z,par,o);
 const cyl=(a,b,h,m,x,y,z,par,o={})=>add(new THREE.CylinderGeometry(a,b,h,o.seg||28),m,x,y,z,par,o);
 const sph=(r,m,x,y,z,par,o={})=>add(new THREE.SphereGeometry(r,o.seg||24,o.seg?o.seg*.7|0:16),m,x,y,z,par,o);
 const tube=(pts,r,m,par,o={})=>add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>V(...p)),!!o.closed),o.n||40,r,o.rs||10,!!o.closed),m,0,0,0,par,o);
 const group=(x,y,z,ry=0,par=scene)=>{const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;par.add(g);return g};
 // moulding: a profile [out,up] swept along a straight run
 const mould=(prof,len,m,par,x,y,z,ry=0)=>{const s=new THREE.Shape();s.moveTo(0,prof[0][1]);prof.forEach(p=>s.lineTo(p[0],p[1]));s.lineTo(0,prof[prof.length-1][1]);const g=uvBox(new THREE.ExtrudeGeometry(s,{depth:len,bevelEnabled:false}));const b=new THREE.Mesh(g,m);b.castShadow=b.receiveShadow=true;const p=group(x,y,z,ry,par);b.rotation.y=-PI/2;b.position.x=len/2;p.add(b);return p};
 const CORN=[[.03,0],[.035,.03],[.06,.045],[.08,.075],[.12,.1],[.125,.13],[.15,.14],[.15,.17]],DADO=[[.02,0],[.03,.012],[.05,.02],[.055,.04],[.045,.055],[.02,.06]],SK=[[.03,0],[.03,.12],[.022,.14],[.012,.16]];
 const {x0,x1,z0,z1,h:H}=ROOM,W=x1-x0,D=z1-z0,CX=0,CZ=D/2;

 /* shell */
 const plane=(w,h,m,x,y,z,ry,rx=0,k=1,ky=k)=>{const g=new THREE.PlaneGeometry(w,h),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*w*k,u.getY(i)*h*ky);return add(g,m,x,y,z,scene,{r:[rx,ry,0],cast:false})};
 const fl=plane(D,W,M.floor,0,0,CZ,0,-PI/2,.55);fl.rotation.set(-PI/2,0,PI/2);
 plane(W,D,M.plaster,0,H,CZ,0,PI/2,.5);
 const DH=1.08;
 for(const[len,x,z,ry]of[[W,0,z0,0],[D,x0,CZ,PI/2],[D,x1,CZ,-PI/2],[W,0,z1,PI]]){
  const g=group(x,0,z,ry);const p=new THREE.Mesh(new THREE.PlaneGeometry(len,H-DH),M.wall);{const u=p.geometry.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*len*.45,u.getY(i)*(H-DH)*.45)}p.position.y=DH+(H-DH)/2;p.receiveShadow=true;g.add(p);
  box(len,DH,.03,M.green,0,DH/2,.005,g);mould(DADO,len,M.green,g,0,DH-.02,.015);mould(SK,len,M.green,g,0,0,.02);mould(CORN,len,M.dark,g,0,H-.17,0);
  const n=Math.round(len/.6),pw=len/n;for(let i=0;i<n;i++){const px=-len/2+pw*(i+.5);
   for(const s of[-1,1]){box(.022,.72,.024,M.green,px+s*(pw/2-.075),.58,.028,g,{rad:.009});box(pw-.15,.022,.024,M.green,px,.58+s*.36,.028,g,{rad:.009})}
   box(pw-.26,.6,.026,M.green,px,.58,.022,g,{rad:.012})}}
 for(let i=0;i<5;i++){const z=.75+i*1.45,b=box(W,.2,.19,M.dark,0,H-.1,z,scene,{rad:.018,seg:3});}
 for(const x of[-1.55,1.55])box(.15,.13,D,M.dark,x,H-.06,CZ,scene,{rad:.015});

 /* fireplace: plain brick with an old oak beam for a mantel */
 const G={};
 {const g=group(-.15,0,0);const bw=1.95,bd=.42,ow=.86,oh=.76;
  const bk=(w,h,d,x,y,z)=>{const q=new THREE.BoxGeometry(w,h,d),p=q.attributes.position,n=q.attributes.normal,u=q.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,(Math.abs(n.getX(i))>.5?p.getZ(i)+z:p.getX(i)+x)*1.1,(Math.abs(n.getY(i))>.5?p.getZ(i):p.getY(i)+y)*1.1);const m=add(q,M.brick,x,y,z,g);return m};
  bk((bw-ow)/2,1.32,bd,-(bw+ow)/4,.66,bd/2);bk((bw-ow)/2,1.32,bd,(bw+ow)/4,.66,bd/2);bk(ow,1.32-oh,bd,0,oh+(1.32-oh)/2,bd/2);
  const up=add(uvBox(new THREE.BoxGeometry(bw,H-1.32,bd-.05),.45),M.wall,0,1.32+(H-1.32)/2,(bd-.05)/2,g);
  // firebox
  const fb=(w,h,x,y,z,ry,rx=0)=>{const q=new THREE.PlaneGeometry(w,h),u=q.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*w,u.getY(i)*h);add(q,M.brick,x,y,z,g,{r:[rx,ry,0],cast:false})};
  fb(ow,oh,0,oh/2,.05,0);fb(bd,oh,-ow/2+.001,oh/2,.2,PI/2);fb(bd,oh,ow/2-.001,oh/2,.2,-PI/2);fb(ow,bd,0,oh-.001,.2,0,PI/2);
  for(let i=0;i<11;i++){const a=(i-5)*.045;box(.074,.2,.03,M.brick,(i-5)*.082,oh+.1-Math.abs(i-5)*.004,bd+.004,g,{rad:.006,r:[0,0,-a],k:3})}
  box(2.08,.15,.3,M.oak,0,1.31,bd+.03,g,{rad:.022,seg:4});for(const s of[-1,1])box(.13,.18,.2,M.oak,s*.86,1.15,bd+.05,g,{rad:.02,seg:3});
  box(1.9,.05,.62,M.slate,0,.02,bd+.3,g,{rad:.012});
  // fender
  tube([[-.9,.16,bd+.06],[-.9,.16,bd+.5],[-.86,.16,bd+.56],[.86,.16,bd+.56],[.9,.16,bd+.5],[.9,.16,bd+.06]],.013,M.brass,g,{n:90});for(const[x,z]of[[-.89,.53],[-.45,.56],[0,.56],[.45,.56],[.89,.53]]){cyl(.009,.012,.13,M.brass,x,.1,bd+z,g);sph(.02,M.brass,x,.18,bd+z,g)}
  // grate, logs, embers
  const F=group(0,0,.23,0,g);for(let i=0;i<7;i++)cyl(.008,.008,.32,M.iron,-.27+i*.09,.13,0,F,{r:[PI/2,0,0]});for(const s of[-1,1]){cyl(.012,.012,.34,M.iron,s*.31,.14,.13,F);sph(.024,M.brass,s*.31,.32,.13,F)}
  const bark=S({...T.stone(0x3a2416),normalScale:nrm(1.6)}),em=glow(0xff4a10,5);
  [[.055,.6,0,.19,.04,.05,0],[.05,.52,-.05,.2,-.09,-.12,.05],[.045,.5,.05,.28,-.02,.3,.18],[.04,.42,.02,.29,.03,-.4,-.2]].forEach(([r,l,x,y,z,a,b])=>{const q=group(x,y,z,a,F);q.rotation.z=b;cyl(r,r*1.1,l,bark,0,0,0,q,{r:[0,0,PI/2],seg:14});for(const s of[-1,1])add(new THREE.CircleGeometry(r*.95,16),S({color:0x7a5230,roughness:.9,emissive:0xff3a08,emissiveIntensity:.5}),s*l/2*1.002,0,0,q,{r:[0,s*PI/2,0]})});
  for(let i=0;i<46;i++)sph(rr(.012,.03),i%3?em:bark,rr(-.27,.27),rr(.13,.17),rr(-.11,.13),F,{seg:7,cast:false});
  const flame=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{t:{value:3.1},s:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform float t,s;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p*=2.03;a*=.5;}return r;}
   void main(){vec2 p=vec2((u.x-.5)*2.,u.y);float w=f(vec2(p.x*2.2+s*9.,p.y*2.4-t*1.7+s*5.));p.x+=(w-.5)*.9*p.y;float tongues=f(vec2(p.x*3.6+s*17.,p.y*1.1-t*1.2));float body=1.-abs(p.x)*1.05;float e=body*1.15-p.y*(1.25-.9*tongues)-.12+(tongues-.5)*.75;e=smoothstep(0.,.55,e)*smoothstep(0.,.07,u.y)*smoothstep(1.,.8,u.y);vec3 c=mix(vec3(1.6,.22,.02),vec3(3.6,1.35,.22),smoothstep(.15,.7,e));c=mix(c,vec3(5.5,3.4,1.2),smoothstep(.7,1.,e)*(1.-u.y));gl_FragColor=vec4(c*e*1.35,1.);}`});
  for(const[z,s,w,h]of[[-.05,0,.66,.56],[.03,1,.56,.46],[.09,2,.44,.32]]){const m=flame.clone();m.uniforms.s.value=s;(G.flames||(G.flames=[])).push(m);add(new THREE.PlaneGeometry(w,h),m,s===1?-.05:.03*s,.15+h/2,z,F,{cast:false,recv:false})}
  lamps.push({p:V(-.15,.42,.42),t:V(-.15,.55,3),a:1.42,I:10,c:0xff9048,j:.13,n:5,flux:.8},{p:V(-.15,.3,.3),t:V(-.15,.5,0),a:1.3,I:3,c:0xff6a20,j:.08,n:2,flux:0});
  // on the mantel: candlesticks, clock, ship, books
  const MY=1.386,mz=bd+.05;const candle=(x,h)=>{lathe([[0,0],[.045,0],[.047,.01],[.02,.025],[.012,.05],[.02,.07],[.011,.09],[.011,h-.05],[.022,h-.035],[.026,h],[0,h]],M.brass,x,MY,mz,g);const wh=.12;cyl(.0115,.0115,wh,M.wax,x,MY+h+wh/2,mz,g);const fl=sph(.009,glow(0xffb050,16),x,MY+h+wh+.022,mz,g,{cast:false});fl.scale.y=2.3;lamps.push({p:V(x-.15,MY+h+wh+.03,mz+.02),t:V(x-.15,1.5,3),a:1.5,I:.75,c:0xffa24d,j:.012,n:1,flux:.6})};
  candle(-.86,.17);candle(-.75,.11);
  {const c=group(.55,MY,mz,0,g);box(.26,.03,.12,M.mahog,0,.015,0,c);const s=new THREE.Shape();s.moveTo(-.1,0);s.lineTo(-.1,.12);s.absarc(0,.12,.1,PI,0,true);s.lineTo(.1,0);add(uvBox(new THREE.ExtrudeGeometry(s,{depth:.08,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,curveSegments:30}).translate(0,0,-.04)),M.mahog,0,.03,0,c);
   const face=T.canvasTex(256,256,q=>{q.fillStyle='#f2e6c8';q.fillRect(0,0,256,256);q.translate(128,128);q.strokeStyle=q.fillStyle='#1b120a';for(let i=0;i<12;i++){q.save();q.rotate(i*PI/6);q.fillRect(-4,-112,8,26);q.restore()}q.lineWidth=9;q.beginPath();q.moveTo(0,0);q.lineTo(-52,-32);q.stroke();q.lineWidth=6;q.beginPath();q.moveTo(0,0);q.lineTo(62,-62);q.stroke()});
   add(new THREE.CircleGeometry(.072,40),S({map:face,roughness:.3}),0,.155,.0475,c);add(new THREE.TorusGeometry(.075,.007,12,48),M.brass,0,.155,.048,c)}
 }
 /* pictures over the mantel */
 const frame=async(src,cx,cy,h,z,aspectCrop)=>{const t=await photo(src),a=t.image.width/t.image.height,w=h*a,g=group(cx,cy,z);const prof=[[0,0],[.012,.0],[.03,.012],[.034,.03],[.05,.036],[.062,.05],[.07,.05],[.07,0]];
  for(const[l,x,y,r]of[[w,0,h/2,0],[w,0,-h/2,PI],[h,w/2,0,-PI/2],[h,-w/2,0,PI/2]]){const s=new THREE.Shape();prof.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));const q=new THREE.ExtrudeGeometry(s,{depth:l,bevelEnabled:false});const pp=q.attributes.position;for(let i=0;i<pp.count;i++){const o=pp.getX(i),u=pp.getY(i),d=pp.getZ(i);const e=d<l/2?-o:o;pp.setXYZ(i,d-l/2+e,o,u)}q.computeVertexNormals();const m=add(q,M.gilt,x,y,0,g);m.material=M.giltD||(M.giltD=Object.assign(M.gilt.clone(),{side:THREE.DoubleSide}));m.rotation.z=r}
  add(new THREE.PlaneGeometry(w,h),S({map:t,roughness:.55,envMapIntensity:.4}),0,0,.012,g);box(w,h,.01,M.black,0,0,.003,g);return{g,w,h}};
 const wallz=.385;
 const p1=await frame('/images/spencer-accordion.webp',-.5,2.02,.86,wallz);const p2=await frame('/images/spencer-dog.webp',.4,1.98,.5,wallz);
 {const g=group(-.05,2.6,wallz);cyl(.016,.016,.95,M.brass,0,0,.17,g,{r:[0,0,PI/2]});for(const s of[-.3,.3])tube([[s,-.02,0],[s,.05,.08],[s,.02,.17]],.006,M.brass,g,{n:16});cyl(.008,.008,.88,glow(0xffe6c4,4),0,-.014,.172,g,{r:[0,0,PI/2],cast:false});
  lamps.push({p:V(-.05,2.56,.6),t:V(-.05,1.75,.36),a:.95,I:2.4,c:0xffdcb4,j:.25,n:2,flux:.5,jx:1})}

 /* board game shelf, left of the fire */
 {const w=2.3,h=2.5,d=.4,g=group(-2.72,0,.05);G.shelf=g;const base=.78;
  box(w,.1,d+.04,M.dark,0,.05,d/2,g);box(w,base-.1,d,M.mahog,0,.1+(base-.1)/2,d/2,g);box(w+.06,.045,d+.06,M.mahog,0,base+.02,d/2+.01,g,{rad:.014,seg:3});
  for(let i=0;i<4;i++){const x=-w/2+w/4*(i+.5),dw=w/4-.03;box(dw,base-.2,.024,M.mahog,x,.1+(base-.1)/2,d+.01,g,{rad:.006});for(const s of[-1,1]){box(.05,base-.2,.014,M.mahog,x+s*(dw/2-.025),.1+(base-.1)/2,d+.026,g,{rad:.005});box(dw,.05,.014,M.mahog,x,.1+(base-.1)/2+s*((base-.2)/2-.025),d+.026,g,{rad:.005})}box(dw-.18,base-.4,.02,M.mahog,x,.1+(base-.1)/2,d+.024,g,{rad:.009});
   const kx=x+(i%2?-1:1)*(dw/2-.03);sph(.014,M.brass,kx,.5,d+.055,g);cyl(.006,.008,.03,M.brass,kx,.5,d+.04,g,{r:[PI/2,0,0]})}
  box(w,h-base,.02,M.green,0,base+(h-base)/2,.01,g);
  for(const x of[-w/2+.02,w/2-.02]){box(.04,h-base,d-.04,M.mahog,x,base+(h-base)/2,(d-.04)/2,g);box(.075,h-base,.03,M.mahog,x-Math.sign(x)*.012,base+(h-base)/2,d-.03,g,{rad:.008})}
  const ys=[base+.045,base+.6,base+1.14];for(const y of ys.slice(1)){box(w-.06,.032,d-.05,M.mahog,0,y-.016,(d-.05)/2,g,{rad:.008});box(w-.1,.04,.012,M.mahog,0,y-.02,d-.045,g);}
  box(w+.02,.1,d,M.mahog,0,h-.03,d/2,g);box(w+.08,.035,d+.05,M.mahog,0,h+.035,d/2+.01,g,{rad:.01});
  // warm strip under each shelf
  for(const y of[ys[1]-.04,ys[2]-.04,h-.09]){box(w-.14,.01,.012,glow(0xffe0b4,1.6),0,y,d-.07,g,{cast:false});for(const x of[-.7,0,.7])lamps.push({p:V(-2.72+x,y-.012,.05+d-.055),t:V(-2.72+x,y-.5,.05+d-.2),a:1.25,I:.62,c:0xffc27a,j:.3,jx:1,n:1,flux:.35})}
  // boxes. cover art drawn from the games' own screenshots
  await document.fonts.load('60px Goudy');await document.fonts.load('60px AlegB');
  const pics={};for(const k of['bokuto','kugishi','katanapult'])pics[k]=await img('/images/'+k+'.webp');
  const cover=(q,s,p,{bg,ink,title,sub,crop=[0,0,1,1],style})=>{q.fillStyle=bg;q.fillRect(0,0,s,s);const im=pics[p];
   const put=(x,y,w,h)=>{let[a,b,c,d]=crop;let sx=a*im.width,sy=b*im.height,sw=c*im.width,sh=d*im.height;const r=w/h;if(sw/sh>r){const n=sh*r;sx+=(sw-n)/2;sw=n}else{const n=sw/r;sy+=(sh-n)/2;sh=n}q.drawImage(im,sx,sy,sw,sh,x,y,w,h)};
   const fit=(t,y,max,sz,f='Goudy')=>{do{q.font=`${sz}px ${f}`;sz-=2}while(q.measureText(t).width>max);q.textAlign='center';q.fillText(t,s/2,y);return sz};
   if(style==='full'){put(0,0,s,s);const gr=q.createLinearGradient(0,s*.55,0,s);gr.addColorStop(0,bg+'00');gr.addColorStop(.55,bg+'f2');gr.addColorStop(1,bg);q.fillStyle=gr;q.fillRect(0,s*.5,s,s*.5);q.fillStyle=ink;fit(title,s*.86,s*.86,s*.2);q.font=`${s*.052}px AlegB`;q.fillText(sub,s/2,s*.94)}
   else if(style==='foot'){put(0,0,s,s*.7);q.fillStyle=ink;q.fillRect(0,s*.7,s,s*.012);fit(title,s*.86,s*.88,s*.2);q.font=`${s*.052}px AlegB`;q.fillText(sub,s/2,s*.94)}
   else if(style==='band'){put(0,s*.27,s,s*.73);q.fillStyle=bg;q.fillRect(0,0,s,s*.3);q.fillStyle=ink;q.fillRect(0,s*.3,s,s*.012);fit(title,s*.19,s*.88,s*.17);q.font=`${s*.05}px AlegB`;q.fillText(sub,s/2,s*.265)}
   else{put(s*.09,s*.09,s*.82,s*.6);q.strokeStyle=ink;q.lineWidth=s*.008;q.strokeRect(s*.045,s*.045,s*.91,s*.91);q.strokeRect(s*.09,s*.09,s*.82,s*.6);q.fillStyle=ink;fit(title,s*.83,s*.8,s*.13);q.font=`${s*.048}px AlegB`;q.fillText(sub,s/2,s*.905)}};
  const spine=(q,w,h,o)=>{q.fillStyle=o.bg;q.fillRect(0,0,w,h);q.fillStyle=o.ink;let z=h*.62;do{q.font=`${z}px Goudy`;z-=2}while(q.measureText(o.title).width>w*.8);q.textAlign='center';q.textBaseline='middle';q.fillText(o.title,w/2,h/2)};
  const game=(o,sz,x,y,z,ry,tilt=-.1,th=.07)=>{const c=T.canvasTex(1024,1024,q=>cover(q,1024,o.p,o)),sp=T.canvasTex(1024,256,q=>spine(q,1024,256,o));const mm=t=>S({map:t,roughness:.38,envMapIntensity:.7}),pl=S({color:new THREE.Color(o.bg),roughness:.45});
   const p=group(x,y,z,ry,g),b=group(0,0,0,0,p);b.rotation.x=tilt;const body=add(new RoundedBoxGeometry(sz,sz,th,3,.005),pl,0,sz/2,-th/2,b);add(new THREE.PlaneGeometry(sz*.985,sz*.985),mm(c),0,sz/2,.0006,b,{cast:false});const e=add(new THREE.PlaneGeometry(sz*.97,th*.9),mm(sp),0,sz+.0006,-th/2,b,{r:[-PI/2,0,0],cast:false});for(const s of[-1,1]){const q=add(new THREE.PlaneGeometry(sz*.97,th*.9),mm(sp),s*(sz/2+.0006),sz/2,-th/2,b,{cast:false});q.rotation.set(0,s*PI/2,0);q.rotateZ(PI/2)}
   box(sz+.004,sz+.004,.0025,S({color:0x120a06,roughness:.8}),0,sz/2,-th*.55,b,{rad:.001});return p};
  const flat=(o,w,hh,dd,x,y,z,ry=0,par=g)=>{const p=group(x,y,z,ry,par);add(new RoundedBoxGeometry(w,hh,dd,3,.005),S({color:new THREE.Color(o.bg),roughness:.5}),0,hh/2,0,p);if(o.title){const t=T.canvasTex(1024,Math.round(1024*hh/w),(q,a,b)=>spine(q,a,b,o));add(new THREE.PlaneGeometry(w*.985,hh*.9),S({map:t,roughness:.4}),0,hh/2,dd/2+.0006,p,{cast:false})}else{for(const s of[.32,-.32])box(w*.985,.004,.001,M.gilt,0,hh/2+s*hh,dd/2+.0006,p,{rad:.0004,cast:false})}box(w+.003,.0025,dd+.003,S({color:0x140b07}),0,hh*.42,0,p,{rad:.001});return p};
  const A={bok:{p:'bokuto',bg:'#a8221a',ink:'#fff0d0',title:'BOKUTO',sub:'JAPAN, 1987',style:'full',crop:[.575,0,.425,1]},
   kug:{p:'kugishi',bg:'#5c0f14',ink:'#ffd98a',title:'KUGISHI',sub:'YAKUZA TYCOON',style:'full',crop:[.17,0,.66,1]},
   kat:{p:'katanapult',bg:'#124a8c',ink:'#ffe7a6',title:'KATANAPULT',sub:'BRING YOUR OWN TRAPS',style:'foot',crop:[.42,.22,.5,.78]},
   lem:{p:'lemonade',bg:'#f3c62d',ink:'#3a2408',title:'Lemonade',sub:'A STAND TO CALL YOUR OWN',style:'band',crop:[.05,.2,.8,.75]},
   high:{p:'highland',bg:'#1f4a5e',ink:'#f1e7c6',title:'Highland Coin Hunt',sub:'CLIMB. GRAB. REROLL.',style:'frame',crop:[0,.1,.75,.9]},
   crown:{p:'crown',bg:'#20140c',ink:'#e8b64a',title:'Crown & Dragon',sub:'A GAME OF CHANCE',style:'band',crop:[.1,.28,.78,.72]},
   cozy:{p:'cozy',bg:'#efe3c3',ink:'#2f4a2a',title:'Cozy Idle Village',sub:'WELCOME TO OAKRIDGE HOLLOW',style:'frame'},
   star:{p:'star',bg:'#0a1030',ink:'#7fe0ff',title:'Starsector',sub:'FRONTIER',style:'stars'},
   sub:{p:'sub',bg:'#0b2a3a',ink:'#d7ecd9',title:'Submarine',sub:'NORTH ATLANTIC',style:'full',crop:[0,.05,.7,.95]}};
  const [a,b,c]=ys,zf=.27;const C=bg=>({bg});
  for(const[o,x,I]of[[A.bok,-.53,1.1],[A.kug,0,1.8],[A.kat,.53,.7]]){game(o,.475,x,b,zf+.03,0,-.09,.085);lamps.push({p:V(-2.72+x,2.02,.62),t:V(-2.72+x,1.55,.3),a:.62,I,c:0xffead0,j:.03,n:2,flux:.3})}
  const st=(x,y,L)=>{let q=y;for(const[o,w,hh,r]of L){flat(o,w,hh,.28,x,q,.19,r||0);q+=hh+.001}return q};
  const spn=(x,y,L)=>{let q=x;for(const[bg,w,hh]of L){const p=group(q+w/2,y,.2,0,g);add(new RoundedBoxGeometry(w*.96,hh,.27,3,.005),S({color:new THREE.Color(bg),roughness:.65}),0,hh/2,0,p);for(const s of[.12,.84])box(w*.9,.006,.001,M.cream,0,hh*s,.1356,p,{rad:.0004,cast:false});q+=w}};
  st(-.84,a,[[C('#5b6f63'),.4,.075,.02],[C('#8a4a36'),.36,.06,-.05],[C('#c9b48a'),.38,.07,.03],[C('#3d5266'),.3,.045,-.02]]);
  st(.8,a,[[C('#7d6a4c'),.4,.08],[C('#40584a'),.38,.07,.06],[C('#8f3f33'),.33,.05,-.04]]);
  spn(-.5,a,[['#8a4a36',.06,.32],['#d0c19c',.07,.34],['#3f5a4c',.05,.3],['#4a5d78',.065,.33],['#a8803f',.05,.29]]);
  spn(-1.08,c,[['#7c3b30',.05,.3],['#3f5a4c',.065,.33],['#b88f45',.045,.29],['#44566e',.06,.31],['#8a6a4a',.05,.27]]);st(-.3,c,[[C('#44566e'),.36,.07,.02],[C('#c9b48a'),.35,.065,-.05],[C('#8a4a36'),.3,.05,.04]]);
  // a trailing plant and a biscuit tin
  {const p=group(.9,c,.2,0,g);lathe([[0,0],[.06,0],[.075,.1],[.082,.105],[.082,.12],[.07,.12],[.065,.1],[0,.1]],S({color:0xa8674a,roughness:.85}),0,0,0,p);const lf=S({color:0x4f7a44,roughness:.55,side:THREE.DoubleSide}),lg=new THREE.SphereGeometry(.022,10,6);lg.scale(1,.18,.7);for(let k=0;k<9;k++){const a0=k/9*2*PI,pts=[];for(let i=0;i<=8;i++){const t=i/8,rad=.03+t*.13,front=Math.sin(a0)>.1;pts.push([Math.cos(a0)*rad*1.5,.12+Math.sin(t*2.6)*.07-(front?t*t*.3:t*t*.03),Math.max(-.12,Math.sin(a0)*rad+(front?t*.07:0))])}tube(pts,.0025,lf,p,{n:20,rs:5});for(let i=1;i<=8;i++)for(const s of[-1,1])add(lg,lf,pts[i][0]+s*.014,pts[i][1]+rr(-.006,.006),pts[i][2]+rr(-.01,.01),p,{r:[rr(-.6,.6),rr(0,6),s*.5]})}}
  cyl(.075,.075,.12,S({color:0x3a5f78,roughness:.35,metalness:.3}),.2,c+.06,.2,g);cyl(.078,.078,.025,S({color:0xd8c79c,roughness:.35,metalness:.3}),.2,c+.13,.2,g);
  // chess pieces on the middle shelf ends
  const pc=(k,m,x,y,z)=>{const prof=[[0,0],[.017,0],[.018,.006],[.013,.012],[.009,.022],[.0075,.045],[.012,.05],[.008,.054]];const top={p:[[.012,.062],[.011,.07],[0,.076]],k:[[.012,.075],[.014,.085],[.007,.092],[.006,.1],[0,.104]],b:[[.011,.066],[.01,.078],[.003,.09],[0,.094]]}[k];lathe([...prof,...top],m,x,y,z,g,{seg:20})};
  for(const s of[-1,1]){box(.24,.018,.24,s<0?M.honey:M.dark,s*.95,b+.009,.2,g);}
  ['k','b','p','p'].forEach((k,i)=>{pc(k,M.honey,-1.02+i*.045,b+.018,.24+(i%2)*.05);pc(k,M.black,-1.01+i*.045,b+.018,.13+(i%2)*.04)});
  lathe([[0,0],[.045,0],[.047,.01],[.042,.05],[.05,.12],[.046,.12],[.038,.05],[0,.02]],M.oxblood,.92,b+.018,.2,g);[[.99,.27,.4],[.86,.28,.9]].forEach(([x,z,r])=>die(.022,x,b+.029,z,r,g));
  function dieMat(){return dieMat.m||(dieMat.m=S({map:T.canvasTex(128,128,q=>{q.fillStyle='#f4ead2';q.fillRect(0,0,128,128);q.fillStyle='#2a1208';for(const[x,y]of[[34,34],[94,94],[64,64],[94,34],[34,94]]){q.beginPath();q.arc(x,y,12,0,7);q.fill()}}),roughness:.25}))}
  function die(s,x,y,z,r,par){const m=add(new RoundedBoxGeometry(s,s,s,4,s*.18),dieMat(),x,y,z,par,{r:[0,r,0]});return m}G.die=die;
 }

 /* the stage, right of the fire */
 {const g=group(2.55,0,0);const sw=3.0,sd=1.35,sh=.24;box(sw,sh,sd,M.dark,.1,sh/2,sd/2,g,{rad:.01});box(sw+.03,.03,sd+.04,M.oak,.1,sh+.005,sd/2,g,{rad:.01});cyl(.012,.012,sw,M.brass,.1,sh-.03,sd+.012,g,{r:[0,0,PI/2]});
  for(let i=0;i<6;i++)box(.42,.13,.015,M.dark,-1.13+i*.49,.11,sd+.004,g,{rad:.006});
  const cur=(w,h,fold,amp,open)=>{const q=new THREE.PlaneGeometry(w,h,160,60),p=q.attributes.position,u=q.attributes.uv;for(let i=0;i<p.count;i++){const X=p.getX(i),t=(p.getY(i)+h/2)/h;const pinch=open?1-.42*Math.exp(-Math.pow((t-.42)/.2,2)):1;const ph=X*fold+Math.sin(X*3.1)*.8;const z=Math.sin(ph)*amp*(1-.35*t)+Math.sin(ph*2.3+1)*amp*.22+(open?.03*Math.sin(t*9+X*4):0);p.setX(i,open?(X*pinch+open*(1-pinch)*w*.5):X);p.setZ(i,z);u.setXY(i,u.getX(i)*w*1.6,u.getY(i)*h)}q.computeVertexNormals();return q};
  add(cur(3.2,2.55,34,.045,0),M.velvet,.1,sh+1.29,.16,g);
  cyl(.016,.016,3.3,M.iron,.1,sh+2.56,.2,g,{r:[0,0,PI/2]});
  // old amp and an empty stool
  box(.5,.42,.26,S({...T.weave(0x3a3024,0x6d5a40,{kind:'tweed',n:50})}),1.05,sh+.23,.5,g,{rad:.02});box(.42,.3,.01,S({...T.weave(0x9a855c,0xc9b48a,{kind:'tweed',n:70})}),1.05,sh+.2,.635,g);for(let i=0;i<5;i++)cyl(.012,.012,.02,M.cream,.9+i*.075,sh+.4,.635,g,{r:[PI/2,0,0]});
  // microphone
  {const m=group(-.98,sh+.02,1.02,-.5,g);lathe([[0,0],[.13,0],[.132,.012],[.05,.03],[.016,.05],[0,.05]],M.iron,0,0,0,m);cyl(.008,.008,1.32,M.chrome,0,.7,0,m);const q=group(0,1.41,.02,0,m);q.rotation.x=-.25;const b=add(new THREE.CapsuleGeometry(.034,.05,10,28),M.chrome,0,0,0,q);b.scale.z=.8;for(let i=-3;i<=3;i++)box(.074,.004,.06,M.black,0,i*.013,.002,q,{rad:.002});for(let i=-2;i<=2;i++)box(.005,.11,.004,M.chrome,i*.012,0,.03,q,{rad:.001})}
  // music stand
  {const m=group(.42,sh+.02,.8,-.5,g);cyl(.007,.007,.95,M.brass,0,.48,0,m);for(let i=0;i<3;i++){const a=i*2.09+.4;tube([[0,.14,0],[Math.cos(a)*.17,.0,Math.sin(a)*.17]],.006,M.brass,m,{n:4})}const q=group(0,1.0,.02,0,m);q.rotation.x=-.35;box(.42,.28,.006,M.dark,0,.08,0,q);box(.42,.012,.04,M.dark,0,-.06,.02,q);
   const sheet=T.canvasTex(512,680,c=>{c.fillStyle='#efe4c6';c.fillRect(0,0,512,680);c.strokeStyle='#4a3a28';c.fillStyle='#241a10';for(let r=0;r<7;r++){for(let k=0;k<5;k++){c.lineWidth=1.4;c.beginPath();c.moveTo(36,90+r*82+k*9);c.lineTo(476,90+r*82+k*9);c.stroke()}for(let k=0;k<12;k++){const x=66+k*34,y=90+r*82+rr(0,40);c.beginPath();c.ellipse(x,y,6.5,4.8,-.4,0,7);c.fill();c.lineWidth=2;c.beginPath();c.moveTo(x+6,y);c.lineTo(x+6,y-30);c.stroke()}}});for(const s of[-1,1])add(new THREE.PlaneGeometry(.18,.24),S({map:sheet,roughness:.8,side:THREE.DoubleSide}),s*.093,.075,.007,q,{r:[0,-s*.04,0]})}
  // string of bulbs
  {const pts=[];for(let i=0;i<=30;i++){const t=i/30;pts.push([-1.42+t*3.0,sh+2.22-Math.abs(Math.sin(t*PI*3))*.13,.86])}tube(pts,.004,M.black,g,{n:90,rs:5});for(let i=0;i<13;i++){const p=pts[Math.round(1+i*28/12)];cyl(.01,.01,.028,M.brass,p[0],p[1]-.016,p[2],g,{seg:10,cast:false});const b=sph(.02,glow(0xffb25a,6.5),p[0],p[1]-.05,p[2],g,{cast:false});b.scale.y=1.25}}
  lamps.push({p:V(1.9,2.6,2.3),t:V(2.15,1.1,.85),a:.36,I:22,c:0xfff0dc,j:.24,n:18,flux:.8},{p:V(1.9,2.28,.95),t:V(1.9,.6,.8),a:1.35,I:1.7,c:0xffdcb0,j:.5,jx:1,n:2,flux:.6},{p:V(3.2,2.28,.95),t:V(3.2,.6,.8),a:1.35,I:1.7,c:0xffdcb0,j:.5,jx:1,n:2,flux:.6});
 }
 /* the bar, down the right-hand side: scenery only */
 {const g=group(0,0,0);const bx=2.72,bz0=1.72,bl=5.6,bh=1.06;box(.5,bh-.06,bl,M.mahog,bx+.27,(bh-.06)/2,bz0+bl/2,g);
  const topS=box(.74,.055,bl+.1,M.mahog,bx+.24,bh,bz0+bl/2-.02,g,{rad:.022,seg:5});box(.6,.035,bl+.02,M.mahog,bx+.25,bh-.045,bz0+bl/2,g,{rad:.012});
  for(let i=0;i<8;i++){const z=bz0+.36+i*.68;box(.02,.62,.52,M.mahog,bx+.012,.55,z,g,{rad:.008});box(.03,.48,.38,M.mahog,bx+.008,.55,z,g,{rad:.013});cyl(.035,.035,.8,M.mahog,bx,.55,z-.34,g);box(.07,.08,.09,M.mahog,bx,.96,z-.34,g);box(.07,.14,.09,M.mahog,bx,.08,z-.34,g)}
  box(.44,.62,.02,M.mahog,bx+.28,.55,bz0-.008,g,{rad:.008});box(.3,.48,.03,M.mahog,bx+.28,.55,bz0-.012,g,{rad:.013});
  cyl(.022,.022,bl,M.brass,bx-.16,.2,bz0+bl/2,g,{r:[PI/2,0,0]});sph(.034,M.brass,bx-.16,.2,bz0,g);for(let i=0;i<4;i++)tube([[bx-.16,.2,bz0+.2+i*1.3],[bx-.06,.2,bz0+.2+i*1.3],[bx,.2,bz0+.2+i*1.3]],.011,M.brass,g,{n:6});
  // tap tower
  {const t=group(bx+.3,bh+.028,bz0+1.5,0,g);lathe([[0,0],[.06,0],[.062,.012],[.04,.03],[.032,.06],[.032,.3],[.045,.32],[0,.33]],M.brass,0,0,0,t);const br=cyl(.034,.034,.5,M.brass,0,.35,0,t,{r:[PI/2,0,0]});for(const s of[-1,1])sph(.04,M.brass,0,.35,s*.25,t);for(let i=0;i<3;i++){const z=-.16+i*.16;tube([[-.02,.35,z],[-.09,.35,z],[-.105,.33,z],[-.105,.27,z]],.011,M.brass,t,{n:16});lathe([[0,0],[.009,0],[.012,.03],[.02,.1],[.022,.15],[.014,.17],[0,.175]],[M.black,M.oxblood,M.cream][i],-.05,.38,z,t,{seg:20})}}
  const pint=(x,y,z,par,full=.92)=>{const p=group(x,y,z,0,par);const h=.155,r0=.029,r1=.043;lathe([[0,0],[r0,0],[r0+.001,.005],[r1,h],[r1-.002,h],[r0-.002,.007],[0,.007]],M.glass,0,0,0,p,{cast:false});const y1=.007+(h-.02)*full,rt=t=>r0-.0025+(r1-r0)*t/h;lathe([[0,.008],[rt(.008),.008],[rt(y1-.022),y1-.022],[0,y1-.022]],M.stout,0,0,0,p);lathe([[rt(y1-.022),y1-.022],[rt(y1),y1-.002],[rt(y1)-.006,y1+.004],[0,y1+.005]],M.foam,0,0,0,p);return p};G.pint=pint;
  const tumb=(x,y,z,par)=>lathe([[0,0],[.03,0],[.034,.004],[.037,.09],[.035,.09],[.032,.012],[0,.012]],M.glass,x,y,z,par,{cast:false,seg:24});
  for(let i=0;i<5;i++)for(let j=0;j<2;j++)tumb(bx+.33+j*.085,bh+.028,bz0+.22+i*.085,g);
  {const tw=T.canvasTex(256,512,c=>{c.fillStyle='#efe3c6';c.fillRect(0,0,256,512);c.fillStyle='#1c4a32';c.fillRect(0,30,256,26);c.fillRect(0,456,256,26);c.fillRect(0,66,256,8);c.fillRect(0,438,256,8)});box(.2,.008,.42,S({map:tw,roughness:.95}),bx+.05,bh+.031,bz0+1.5,g,{rad:.003})}
  {const gx=bx+.3,gy=2.12,gl=3.2,cz=bz0+.12+gl/2;box(.34,.05,gl,M.mahog,gx,gy,cz,g,{rad:.01});for(const z of[bz0+.2,bz0+1.75,bz0+3.2]){box(.06,gy-bh,.06,M.mahog,gx+.1,bh+(gy-bh)/2,z,g,{rad:.012});tube([[gx+.1,gy-.3,z],[gx+.02,gy-.1,z],[gx-.12,gy-.03,z]],.01,M.brass,g,{n:12})}
   box(.03,.24,gl,M.green,gx-.17,gy+.13,cz,g,{rad:.008});box(.4,.03,gl+.06,M.mahog,gx,gy+.265,cz,g,{rad:.008});box(.34,.24,.03,M.green,gx,gy+.13,bz0+.12,g,{rad:.008});for(const y of[gy+.03,gy+.235])box(.036,.012,gl,M.brass,gx-.172,y,cz,g,{rad:.003});
   const nm=T.canvasTex(2048,200,c=>{c.fillStyle='#e3c37c';c.font='150px Goudy';c.textAlign='center';c.textBaseline='middle';c.letterSpacing='14px';c.fillText('The Squeezebox',1024,104)});add(new THREE.PlaneGeometry(2,.195),new THREE.MeshStandardMaterial({map:nm,transparent:true,roughness:.4,metalness:.3}),gx-.1865,gy+.13,bz0+1.15,g,{r:[0,-PI/2,0],cast:false});
   for(let i=0;i<13;i++)for(const dx of[-.08,.05]){const z=bz0+.32+i*.105;lathe([[0,0],[.032,0],[.033,.003],[.005,.008],[.004,.075],[.02,.095],[.036,.13],[.034,.165],[.032,.165],[.034,.13],[.018,.098],[0,.09]],M.glass,gx+dx,gy-.035,z,g,{r:[PI,0,0],cast:false,seg:20})}
   for(let i=0;i<9;i++){const k=R()*3|0;}}
  // stools
  for(const[z,r]of[[2.5,.2],[3.55,1]]){const s=group(2.17,0,z,r,g);lathe([[0,.02],[.17,.02],[.185,.03],[.187,.055],[.17,.08],[.1,.092],[0,.095]],M.oxblood,0,.72,0,s);add(new THREE.TorusGeometry(.183,.009,10,48),M.brass,0,.75,0,s,{r:[PI/2,0,0]});cyl(.17,.16,.03,M.mahog,0,.735,0,s);for(let i=0;i<4;i++){const a=i*PI/2+.4,q=group(0,0,0,-a,s);const L=lathe([[0,0],[.013,0],[.016,.1],[.012,.2],[.021,.23],[.012,.26],[.017,.42],[.022,.56],[.013,.6],[.019,.72],[0,.72]],M.mahog,.19,0,0,q,{seg:18});L.rotation.z=.1}add(new THREE.TorusGeometry(.17,.01,10,40),M.brass,0,.25,0,s,{r:[PI/2,0,0]})}
  // back bar: mirror, shelves, bottles
  const bb=group(x1-.02,0,1.4,-PI/2,g);/* local x runs +z */
  const bz=0;box(3.6,.95,.34,M.mahog,1.9,.475,.17,bb);box(3.7,.05,.4,M.mahog,1.9,.97,.19,bb,{rad:.012});box(3.5,1.55,.02,S({color:0x9a8d78,metalness:1,roughness:.09}),1.9,1.8,.02,bb);for(const x of[.08,1.3,2.5,3.72])box(.09,1.62,.2,M.mahog,x,1.8,.1,bb,{rad:.01});box(3.8,.12,.26,M.mahog,1.9,2.62,.13,bb,{rad:.02});mould(CORN,3.9,M.mahog,bb,1.9,2.66,.2);
  const cols=[0x2d5a2a,0x6b3208,0x9c5a12,0xd8d0b8,0x1f3d24,0xb27416,0x501008];const bm=cols.map(c=>S({color:c,roughness:.06,transparent:true,opacity:.9,emissive:c,emissiveIntensity:.09}));const lab=[0xefe3c6,0x1c3a28,0x7a1518,0xd9a441].map(c=>S({color:c,roughness:.7}));
  const shapes=[[[0,0],[.036,0],[.038,.008],[.038,.17],[.03,.2],[.014,.225],[.013,.285],[.016,.287],[.016,.3],[0,.3]],[[0,0],[.042,0],[.044,.008],[.044,.14],[.036,.165],[.015,.18],[.014,.24],[.017,.242],[.017,.255],[0,.255]],[[0,0],[.032,0],[.034,.008],[.035,.2],[.026,.24],[.012,.27],[.012,.32],[.015,.322],[.015,.335],[0,.335]]];
  for(const y of[1.0,1.42,1.82]){if(y>1.1){box(3.5,.025,.17,M.mahog,1.9,y-.013,.11,bb,{rad:.006});box(3.5,.008,.008,glow(0xffdcae,1.4),1.9,y-.032,.18,bb,{cast:false})}for(let x=.18;x<3.62;x+=rr(.088,.105)){if(Math.abs(x-1.3)<.07||Math.abs(x-2.5)<.07)continue;const k=R()*3|0,b=lathe(shapes[k],bm[R()*7|0],x,y,.11+rr(-.01,.015),bb,{seg:20});cyl(k===1?.0446:k?.0356:.0386,k===1?.0446:k?.0356:.0386,.075,lab[R()*4|0],x,y+.085,b.position.z,bb,{seg:20,cast:false})}}
  lamps.push({p:V(3.75,2.5,2.9),t:V(4.1,1.4,2.9),a:1.1,I:4.2,c:0xffe0bb,j:.6,jz:1,n:3,flux:.7});
  // opal globes over the bar
  for(const z of[2.35,3.9]){const L=group(3.35,0,z);cyl(.007,.007,.5,M.brass,0,H-.25,0,L,{cast:false});lathe([[0,.06],[.05,.05],[.055,.02],[.045,0],[0,0]],M.brass,0,H-.56,0,L,{cast:false});sph(.115,glow(0xffdcae,2.1),0,H-.66,0,L,{cast:false,seg:32});lamps.push({p:V(3.35,H-.68,z),t:V(3.35,0,z),a:1.45,I:5.6,c:0xffe0bb,j:.09,n:3,flux:.9})}
 }

 /* window, left wall: a wet blue evening outside */
 {const g=group(x0+.01,0,1.75,PI/2);const w=1.15,h=1.5,y=1.85;const ot=T.canvasTex(512,680,c=>{const gr=c.createLinearGradient(0,0,0,680);gr.addColorStop(0,'#0d1c3a');gr.addColorStop(.6,'#274a72');gr.addColorStop(1,'#1a2c46');c.fillStyle=gr;c.fillRect(0,0,512,680);for(let i=0;i<26;i++){const x=rr(0,512),yy=rr(330,640),r=rr(12,38),q=c.createRadialGradient(x,yy,0,x,yy,r);q.addColorStop(0,['#ffc46acc','#ff8a4acc','#ffe2b0bb','#7fb4ffaa'][i%4]);q.addColorStop(.8,['#ffc46a55','#ff8a4a55','#ffe2b055','#7fb4ff44'][i%4]);q.addColorStop(1,'#0000');c.fillStyle=q;c.fillRect(0,0,512,680)}});
  add(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:ot,color:new THREE.Color(1.5,1.7,2.1)}),0,y,.004,g,{cast:false});for(const s of[-1,1]){box(.08,h+.2,.09,M.mahog,s*(w/2+.03),y,.045,g,{rad:.012});box(w+.2,.08,.09,M.mahog,0,y+s*(h/2+.03),.045,g,{rad:.012})}box(w+.3,.045,.2,M.mahog,0,y-h/2-.08,.1,g,{rad:.014});for(let i=1;i<4;i++)box(.018,h,.02,M.iron,-w/2+i*w/4,y,.018,g,{rad:.004});for(let i=1;i<5;i++)box(w,.018,.02,M.iron,0,y-h/2+i*h/5,.018,g,{rad:.004});
  lamps.push({p:V(x0+.12,1.95,1.75),t:V(-1.2,.2,2.6),a:1.25,I:3.4,c:0x6f9fe0,j:.45,jz:1,n:3,flux:.6});}

 /* a worn hearth rug */
 {const t=T.canvasTex(1024,640,c=>{c.fillStyle='#75655a';c.fillRect(0,0,1024,640);const b=(y,h,col)=>{c.fillStyle=col;c.fillRect(0,y,1024,h)};for(const[y,h,col]of[[40,30,'#3f5449'],[84,10,'#c4b28c'],[108,44,'#7d3f35'],[166,10,'#c4b28c'],[464,10,'#c4b28c'],[488,44,'#7d3f35'],[546,10,'#c4b28c'],[570,30,'#3f5449']])b(y,h,col);for(let i=0;i<60000;i++){c.fillStyle=R()<.5?'rgba(20,12,8,.12)':'rgba(240,225,200,.10)';c.fillRect(R()*1024,R()*640,3,2)}});const wv=T.weave(0xffffff,0xffffff,{kind:'tweed',n:60});add(new THREE.PlaneGeometry(1.9,1.15),S({map:t,normalMap:wv.normalMap,roughness:.97,envMapIntensity:.3}),-.15,.013,1.75,scene,{r:[-PI/2,0,.05],cast:false});}
 const pint=G.pint;
 // the dog, asleep by the fire: a lean red hound mix lying with chin on paws. x runs nose-ward, z toward the room.
 {const g=group(-.13,.018,1.72,-.42),{cone,ell}=sdf,K=(k,...p)=>(p.forEach(q=>{q.k=k}),p);
  const turn=(y,z=0,x=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));
  const body=[ell(V(.1,.158,-.01),.2,.142,.122),...K(.07,ell(V(-.13,.142,-.01),.18,.108,.105),ell(V(-.3,.135,-.005),.125,.118,.115),cone(V(.18,.19,0),V(.33,.185,.02),.098,.07)),
   ...K(.035,ell(V(.415,.152,.03),.072,.062,.063)),...K(.03,cone(V(.45,.13,.034),V(.53,.107,.041),.046,.034),ell(V(.44,.115,.032),.055,.034,.045)),...K(.012,ell(V(.545,.12,.042),.018,.014,.021)),
   // near haunch, shank folded back under it, long hind foot
   ...K(.03,ell(V(-.255,.122,.085),.135,.108,.062,turn(0,.25))),...K(.045,cone(V(-.155,.085,.125),V(-.31,.04,.15),.042,.024)),...K(.014,cone(V(-.31,.036,.152),V(-.13,.026,.178),.024,.022)),...K(.016,ell(V(-.095,.027,.183),.042,.026,.03)),
   // forelegs: shoulder to elbow, then flat along the rug
   ...K(.035,cone(V(.2,.15,.075),V(.12,.06,.125),.062,.042)),...K(.016,cone(V(.12,.045,.128),V(.42,.032,.105),.038,.025)),...K(.014,ell(V(.465,.031,.1),.047,.029,.034)),
   ...K(.02,cone(V(.2,.12,-.08),V(.16,.045,-.1),.055,.04),cone(V(.16,.045,-.1),V(.47,.032,-.035),.036,.025)),...K(.014,ell(V(.515,.031,-.028),.045,.029,.033))];
  // toes
  for(const[x,z,a]of[[.497,.098,-.08],[.547,-.024,.15],[-.066,.186,.1]])for(let i=-1.5;i<2;i++){const s=i*.0155;body.push(...K(.005,ell(V(x+Math.sin(a)*s+.004-Math.abs(i)*.005,.023,z+s),.017,.0165,.0088)))}
  // tail, curled round on the rug
  {const t=[[-.4,.1,.0,.026],[-.48,.05,.02,.022],[-.53,.026,.08,.019],[-.52,.022,.16,.016],[-.45,.019,.225,.013],[-.36,.016,.25,.009]];for(let i=0;i<5;i++)body.push(...K(.02,cone(V(...t[i]),V(...t[i+1]),t[i][3],t[i+1][3])))}
  const ears=[1,-1].map(s=>{const q=turn(s*.12,.18,s*-.3),e=ell(V(.392,.145,.03+s*.071),.033,.055,.0095,q);return[e,...K(.014,ell(V(.4,.182,.03+s*.05),.034,.013,.026,turn(0,0,s*.75)))]});
  const tan=new THREE.Color(.33,.125,.038),pale=new THREE.Color(.5,.26,.12),dark=new THREE.Color(.05,.024,.014),c=new THREE.Color();
  const fur=S({...T.pbr(256,256,(u,v)=>{const f=T.fbm(u*18,v*70,18,70,3),k=.86+f*.28;return[k,k,k,f*1.4,.88]}),normalScale:nrm(.35),vertexColors:true});
  const coat=(q,shade)=>{const p=q.attributes.position,n=q.attributes.normal,u=q.attributes.uv,a=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);u.setXY(i,(y-z)*2.4,x*2.4);shade(c.copy(tan),x,y,z,n.getY(i));c.toArray(a,i*3)}q.setAttribute('color',new THREE.BufferAttribute(a,3));return q};
  const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
  const bm=add(coat(mesh(body,{h:.006,mod:(d,x,y,z)=>Math.max(d,-y)}),(c,x,y,z,ny)=>{c.multiplyScalar(1.02-.22*sm(.4,1,ny)*(x<.33?1:0));c.lerp(pale,.5*sm(.07,.015,y)*(x>.42||z>.15&&x>-.14&&x<0?1:.25));if(x>.4&&y>.062)c.lerp(dark,.72*sm(.47,.55,x))}),fur,0,0,0,g);
  for(const e of ears)add(coat(mesh(e,{k:.014,h:.0045}),(c,x,y)=>c.lerp(dark,.3+.35*sm(.17,.1,y))),fur,0,0,0,g);
  // nose, closed eyes and mouth, laid on the surface
  const ink=S({color:0x120c0a,roughness:.45}),wet=S({color:0x14100f,roughness:.22});{const n=sph(.0165,wet,.562,.125,.043,g);n.scale.set(.8,.78,1.12)}
  bm.updateWorldMatrix(true,false);const rc=new THREE.Raycaster(),skin=(x,y,s)=>{const o=bm.localToWorld(V(x,y,.03+s*.3)),d=V(0,0,-s).transformDirection(bm.matrixWorld);rc.set(o,d);const h=rc.intersectObject(bm)[0];return h?bm.worldToLocal(h.point).add(V(0,0,s*.0008)).toArray():null};
  const line=(pts,s,r)=>{const p=pts.map(([x,y])=>skin(x,y,s)).filter(Boolean);if(p.length>2)tube(p,r,ink,g,{n:24,rs:6})};
  for(const s of[1,-1]){line([[.446,.163],[.452,.157],[.46,.1545],[.468,.156],[.474,.16]],s,.0021);line([[.556,.1],[.545,.092],[.525,.09],[.5,.093],[.48,.1]],s,.0014)}
  // collar and tag
  {const a=V(.302,.182,.017),d=V(1,-.16,.13).normalize();const r=add(new THREE.TorusGeometry(.0775,.008,10,48),S({color:0x24303c,roughness:.7}),...a.toArray(),g);r.quaternion.setFromUnitVectors(V(0,0,1),d);r.scale.set(1,1,1.6);const t=cyl(.014,.014,.003,M.brass,.318,.12,.072,g,{r:[PI/2-.3,0,.2]});t.castShadow=false}}
 function chairAt(x,z,ry){const c=group(x,0,z,ry);box(.42,.035,.4,M.oak,0,.45,0,c,{rad:.016,seg:4});for(const[a,b]of[[-.17,.16],[.17,.16],[-.17,-.16],[.17,-.16]])cyl(.016,.012,.45,M.oak,a*1.06,.225,b*1.06,c,{r:[-b*.3,0,a*.3],seg:14});for(const y of[.16,.24])for(const s of[-1,1])cyl(.008,.008,.34,M.oak,s*.18,y,0,c,{r:[PI/2,0,0],seg:8});for(const s of[-1,1])cyl(.013,.016,.5,M.oak,s*.18,.69,-.205,c,{r:[-.12,0,0],seg:12});box(.42,.09,.022,M.oak,0,.9,-.235,c,{rad:.01,r:[-.12,0,0]});box(.36,.045,.016,M.oak,0,.74,-.212,c,{rad:.007,r:[-.12,0,0]});box(.36,.035,.016,M.oak,0,.6,-.195,c,{rad:.007,r:[-.12,0,0]});return c}
 function table(x,z,r,th=.75){const g=group(x,0,z);const t=cyl(r,r,.032,M.oak,0,th-.016,0,g,{seg:72});{const p=t.geometry.attributes.position,u=t.geometry.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)*1.1,p.getZ(i)*1.1)}add(new THREE.TorusGeometry(r-.001,.0155,12,80),M.oak,0,th-.016,0,g,{r:[PI/2,0,0]});lathe([[0,0],[.05,0],[.04,.04],[.026,.1],[.026,.55],[.05,.62],[.09,.65],[0,.65]],M.iron,0,.07,0,g);for(let i=0;i<4;i++){const a=i*PI/2+.6;tube([[0,.15,0],[Math.cos(a)*.13,.12,Math.sin(a)*.13],[Math.cos(a)*r*.6,.025,Math.sin(a)*r*.6]],.02,M.iron,g,{n:16})}return g}

 /* Carcassonne, mid-game. Tile art is drawn here; every edge meets its neighbour. */
 {const TX=-1.72,TZ=3.0,g=table(TX,TZ,.56),th=.75;
  const tile=(e,o={})=>T.canvasTex(256,256,(c)=>{const s=256;c.fillStyle='#8fae55';c.fillRect(0,0,s,s);for(let i=0;i<160;i++){c.fillStyle=R()<.5?'rgba(60,96,34,.25)':'rgba(208,222,132,.22)';c.beginPath();c.ellipse(R()*s,R()*s,rr(3,14),rr(2,7),R()*3,0,7);c.fill()}
   const rot=(k,f)=>{c.save();c.translate(128,128);c.rotate(k*PI/2);c.translate(-128,-128);f();c.restore()};const cs=[...e].map((x,i)=>x==='C'?i:-1).filter(i=>i>=0),rs=[...e].map((x,i)=>x==='R'?i:-1).filter(i=>i>=0);
   const roof=(n,f)=>{c.save();c.clip();c.fillStyle='#b98a56';c.fillRect(0,0,s,s);for(let i=0;i<n;i++){const x=R()*s,y=R()*s,w=rr(16,26),h=rr(12,18);c.fillStyle=['#b4512f','#9c4128','#c2673c'][i%3];c.fillRect(x,y,w,h);c.fillStyle='rgba(50,18,8,.35)';c.fillRect(x,y+h/2,w,h/2);c.fillStyle='#ecd9ae';c.fillRect(x,y+h,w,4)}c.restore()};
   const wall=()=>{c.lineWidth=15;c.strokeStyle='#6e5236';c.stroke();c.lineWidth=9;c.strokeStyle='#dcc79a';c.stroke()};
   const road=()=>{c.lineCap='butt';c.lineWidth=27;c.strokeStyle='#6d5a3c';c.stroke();c.lineWidth=20;c.strokeStyle='#efe6cd';c.stroke()};
   if(rs.length===2){const[a,b]=rs;if((b-a)===2)rot(a%2?1:0,()=>{c.beginPath();c.moveTo(128,-6);c.bezierCurveTo(112,80,146,170,128,262);road()});else rot(b-a===1?a:3,()=>{c.beginPath();c.arc(256,0,128,PI/2,PI);road()})}else rs.forEach(a=>rot(a,()=>{c.beginPath();c.moveTo(128,-6);c.lineTo(128,120);road()}));
   const cap=k=>rot(k,()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(128,128,256,0);c.closePath();roof(70);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(128,128,256,0);wall()});
   if(o.join&&cs.length===2){const[a,b]=cs;if(b-a===2)rot(a%2?1:0,()=>{const p=()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(74,128,0,256);c.lineTo(256,256);c.quadraticCurveTo(182,128,256,0);c.closePath()};p();roof(110);p();wall()});else rot(b-a===1?a:3,()=>{const p=()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(80,176,256,256)};p();c.lineTo(256,0);c.closePath();roof(120);p();wall()});if(o.pen){c.fillStyle='#2d5f9e';c.strokeStyle='#f3e8cc';c.lineWidth=5;c.beginPath();c.moveTo(176,44);c.lineTo(216,44);c.lineTo(216,76);c.quadraticCurveTo(214,96,196,102);c.quadraticCurveTo(178,96,176,76);c.closePath();c.fill();c.stroke()}}else cs.forEach(cap);
   if(o.monk){c.fillStyle='rgba(40,60,20,.35)';c.beginPath();c.ellipse(134,156,62,30,0,0,7);c.fill();c.fillStyle='#ead8ae';c.fillRect(84,104,92,52);c.fillStyle='#a94a2c';c.beginPath();c.moveTo(76,106);c.lineTo(98,74);c.lineTo(164,74);c.lineTo(184,106);c.fill();c.fillStyle='#ead8ae';c.fillRect(114,62,30,60);c.fillStyle='#8a3a22';c.beginPath();c.moveTo(108,64);c.lineTo(129,26);c.lineTo(150,64);c.fill();c.fillStyle='#4a3018';c.fillRect(122,132,16,24);for(let i=0;i<6;i++){c.fillStyle='#4d7a35';c.beginPath();c.arc(56+i*30,184+(i%2)*8,12,0,7);c.fill()}}
   c.strokeStyle='rgba(50,34,14,.5)';c.lineWidth=5;c.strokeRect(1,1,254,254)});
  const ts=.085,B=group(-.02,th,-.0,.12,g),side=S({color:0xd9c69c,roughness:.8});
  for(const[x,y,e,o]of[[0,0,'CRFR'],[0,-1,'FCCF',{join:1,pen:1}],[1,-1,'FFFC'],[1,0,'FRFR'],[2,0,'FFRR'],[2,1,'RFRF'],[-1,0,'FRRF'],[-1,1,'RFFF',{monk:1}],[0,1,'FCFF'],[1,1,'FFCC',{join:1}],[1,2,'CFFF'],[-1,-1,'CFFF'],[-1,-2,'FFCF'],[-2,0,'FFFF',{monk:1}],[2,-1,'CCFF',{join:1}],[2,2,'RFFR'],[-2,-1,'RFFF']]){const p=group(x*ts,0,y*ts,rr(-.025,.025),B);box(ts-.0015,.0024,ts-.0015,side,0,.0013,0,p,{rad:.0008});add(new THREE.PlaneGeometry(ts-.002,ts-.002),S({map:tile(e,o),roughness:.5}),0,.0027,0,p,{r:[-PI/2,0,0],cast:false})}
  const mee=new THREE.Shape();[[-.011,0],[-.004,0],[0,.006],[.004,0],[.011,0],[.0075,.011],[.013,.015],[.012,.019],[.005,.0195]].forEach((p,i)=>i?mee.lineTo(...p):mee.moveTo(...p));mee.absarc(0,.0235,.0056,-.7,PI+.7,false);mee.lineTo(-.012,.019);mee.lineTo(-.013,.015);mee.lineTo(-.0075,.011);const mg=new THREE.ExtrudeGeometry(mee,{depth:.009,bevelEnabled:true,bevelSize:.0012,bevelThickness:.0012,bevelSegments:2});mg.scale(1.6,1.6,1.6);const red=S({color:0xa83a2c,roughness:.45}),blu=S({color:0x35618f,roughness:.45});
  const mp=(x,y,m,r,lie)=>add(mg,m,x*ts,lie?.014:.003,y*ts,B,{r:[lie?-PI/2:0,r,0]});mp(.15,-1.1,red,.3);mp(1.2,-.05,blu,-.3);mp(-.95,1.05,red,.1);mp(-2.05,.1,blu,.5);mp(1.1,1.05,blu,-.2);mp(2.3,-1.25,red,.7);mp(.1,.35,red,.4,1);mp(-1.4,-.15,blu,.4);
  for(const[x,z,m,n]of[[-.3,.33,red,3],[.24,-.36,blu,3]])for(let i=0;i<n;i++)add(mg,m,x+i*.034,i===1?.014+th:th,z+(i%2)*.024,g,{r:[i===1?-PI/2:0,i*.8,0]});
  // face-down stacks and the next tile
  const back=T.canvasTex(128,128,c=>{c.fillStyle='#4d3a26';c.fillRect(0,0,128,128);c.strokeStyle='#c2a468';c.lineWidth=5;c.strokeRect(10,10,108,108);c.lineWidth=3;c.beginPath();c.arc(64,64,30,0,7);c.moveTo(64,34);c.lineTo(64,94);c.moveTo(34,64);c.lineTo(94,64);c.stroke()});const bm=S({map:back,roughness:.5});for(const[x,z,n]of[[.0,-.36,7],[.1,-.35,5],[-.1,-.35,9]]){for(let i=0;i<n;i++)box(ts-.002,.0023,ts-.002,side,x+rr(-.001,.001),th+.0013+i*.0025,z+rr(-.001,.001),g,{rad:.0007,r:[0,rr(-.04,.04),0]});add(new THREE.PlaneGeometry(ts-.003,ts-.003),bm,x,th+n*.0025+.0004,z,g,{r:[-PI/2,0,0],cast:false})}
  pint(-.4,th,-.12,g,.9);pint(.37,th,.16,g,.55);
  chairAt(TX-.8,TZ+.06,PI/2+.3);chairAt(TX+.84,TZ-.04,-PI/2+.22);
 }
 /* audience: a pair at a table facing the stage, one leaning by the hearth */
 {const g=table(1.02,2.42,.36);pint(-.1,.75,.05,g,.8);pint(.14,.75,-.12,g,.93);{const c=lathe([[0,0],[.03,0],[.034,.004],[.036,.07],[.033,.07],[.03,.008],[0,.008]],S({color:0xe9c9a0,roughness:.05,transparent:true,opacity:.35,depthWrite:false}),.02,.75,.17,g,{cast:false});cyl(.012,.012,.03,M.wax,.02,.77,.17,g);const f=sph(.005,glow(0xffc070,10),.02,.8,.17,g,{cast:false});f.scale.y=2}
  const f=(x,z)=>Math.atan2(2.05-x,.75-z);chairAt(.62,3.0,f(.62,3.0)+.12);chairAt(1.52,2.95,f(1.52,2.95)-.3);
 }
 /* bar regulars and the barman */
 {
  pint(2.62,1.09,2.2,scene,.6);
 }

 /* the accordion at rest on its stool, white hat on the amp */
 {const ST=group(2.08,.265,.9,-.42);const s=group(.07,0,0,.3,ST),h=.66;lathe([[0,h-.04],[.2,h-.04],[.212,h-.03],[.215,h-.012],[.205,h],[0,h]],M.oak,0,0,0,s,{seg:64});for(let i=0;i<4;i++){const a=i*PI/2+PI/4;const q=group(0,0,0,-a,s);const l=cyl(.017,.014,h-.03,M.oak,.165,(h-.03)/2,0,q,{seg:16});l.rotation.z=.12}for(const[y,r]of[[.17,.172],[.27,.16]])for(let i=0;i<4;i++){const a=i*PI/2+PI/4,b=a+PI/2;tube([[Math.cos(a)*r,y,Math.sin(a)*r],[(Math.cos(a)+Math.cos(b))*r/2,y,(Math.sin(a)+Math.sin(b))*r/2],[Math.cos(b)*r,y,Math.sin(b)*r]],.009,M.oak,s,{n:8})}
  accordion(ST,h+.212,.0,true);
  const hm=S({...T.weave(0xeeeae0,0xffffff,{kind:'tweed',n:80}),normalScale:nrm(.25),side:THREE.DoubleSide});const H=group(3.56,.695,.5,.5);H.rotation.z=.03;const c=lathe([[0,.052],[.05,.05],[.078,.04],[.086,.024],[.087,0],[.09,-.004],[.0935,0],[.102,.05],[.1035,.056],[.1005,.056],[.092,.012]],hm,0,0,0,H,{seg:64});c.scale.z=1.12;for(const y of[.014,.028,.042])add(new THREE.TorusGeometry(.0945+y*.165,.0005,4,72),S({color:0xc9c4b6}),0,y,0,H,{r:[PI/2,0,0]}).scale.y=1.12}
 function accordion(par,y,z,shut){const g=new THREE.Group();g.position.set(-.1,y,z);g.rotation.set(-.06,0,.0);par.add(g);const H=.42,D=.17,sh=new THREE.MeshStandardMaterial({color:0x101012,roughness:.12,envMapIntensity:1.3}),pearl=S({color:0xf2ead8,roughness:.22}),red=S({color:0x6e1a1c,roughness:.55});
  box(.125,H,D,sh,.0,0,0,g,{rad:.02,seg:6});
  // keys on a stepped board to the player's right
  box(.085,.47,.05,sh,-.1,0,.035,g,{rad:.012,seg:4});for(let i=0;i<24;i++){box(.074,.0182,.012,pearl,-.108,-.222+i*.0193,.067,g,{rad:.0025});if(![2,6,9,13,16,20,23].includes(i))box(.043,.0095,.014,M.black,-.088,-.2125+i*.0193,.075,g,{rad:.0025})}
  // twin chrome grilles and a register row
  for(const s of[-1,1]){const p=new THREE.Shape();p.moveTo(-.036,s*.02);p.lineTo(.018,s*.034);p.lineTo(.038,s*.17);p.quadraticCurveTo(.036,s*.19,.016,s*.19);p.lineTo(-.026,s*.17);p.closePath();add(new THREE.ExtrudeGeometry(p,{depth:.004,bevelEnabled:true,bevelSize:.002,bevelThickness:.002}),M.chrome,0,0,D/2,g);for(let i=0;i<9;i++)for(let j=0;j<4;j++){const yy=.045+i*.0155,x0=-.028+(yy-.02)*.06,x1=.02+(yy-.034)*.13;box((x1-x0)/4-.003,.011,.002,M.black,x0+(x1-x0)*(j+.5)/4,s*yy,D/2+.0065,g,{rad:.0015})}}sph(.011,M.brass,-.005,0,D/2+.002,g).scale.z=.4;for(let i=0;i<9;i++)box(.009,.017,.007,pearl,-.054,-.1+i*.025,D/2+.002,g,{rad:.002});
  // bellows, fanned open, with the black diamond
  let x=.07,yy=0,a=0;const n=20;for(let i=0;i<n;i++){a=shut?0:i/n*.3;const st=shut?.0088:.0155;x+=Math.cos(a)*st;yy+=Math.sin(a)*st*.35;const f=group(x,yy,0,0,g);f.rotation.z=a;box(.0075,H-.02,D-.014,red,-.004,0,0,f,{rad:.002});box(.006,H-.006,D+.004,M.black,.003,0,0,f,{rad:.0025});const k=1-Math.abs(i-(n-1)/2)/((n-1)/2),hf=k*.155,L=(H/2-.012-hf);for(const s of[-1,1])box(.0066,L,.003,M.cream,.003,s*(hf+L/2),D/2+.0025,f,{rad:.0012});for(const s of[-1,1])for(const q of[-1,1])box(.0085,.016,.016,M.chrome,.003,s*(H/2-.009),q*(D/2-.004),f,{rad:.002})}
  a=shut?0:.3;x+=Math.cos(a)*.052;yy+=shut?0:.008;const b=group(x,yy,0,0,g);b.rotation.z=a;box(.085,H+.01,D,sh,0,0,0,b,{rad:.022,seg:6});box(.003,H-.06,D-.05,pearl,.043,0,0,b);for(let r=0;r<18;r++)for(let c=0;c<5;c++)cyl(.0036,.0036,.007,M.black,.047,-.16+r*.0175+c*.004,-.045+c*.017,b,{r:[0,0,PI/2],seg:10});tube([[.045,.18,.02],[.075,.09,.03],[.08,0,.03],[.075,-.09,.03],[.045,-.18,.02]],.008,M.hide,b,{n:30});
  if(shut){for(const s of[-1,1])tube([[s*.035,H/2-.015,-D/2+.01],[s*.04+.01,H/2+.05,-D/2-.01],[s*.045+.03,H/2+.035,-D/2-.05],[s*.05+.04,.05,-D/2-.075],[s*.05+.03,-.12,-D/2-.05],[s*.045,-H/2+.05,-D/2]],.011,M.hide,g,{n:40})}else for(const s of[-1,1])tube([[s*.05-.01+.0,H/2-.02,-D/2+.01],[s*.09+.1,H/2+.09,-.12],[s*.115+.1,.33,-.2]],.011,M.hide,g,{n:24});}

 // tasselled pendants over the table and rug
 for(const[x,z,y]of[[-1.75,3.05,1.98]]){cyl(.004,.004,H-y-.12,M.black,x,(H+y+.12)/2,z,scene,{seg:6,cast:false});lathe([[.03,.15],[.045,.14],[.06,.11],[.13,.05],[.2,.0],[.205,-.006],[.196,-.002],[.12,.045],[.05,.1],[.03,.14]],S({color:0x0f3a28,roughness:.18,side:THREE.DoubleSide}),x,y,z,scene,{seg:56});lathe([[.193,-.004],[.12,.04],[.05,.095]],glow(0xffd59a,1.1),x,y-.003,z,scene,{cast:false});add(new THREE.TorusGeometry(.203,.006,8,60),M.brass,x,y-.004,z,scene,{r:[PI/2,0,0]});lathe([[0,.2],[.03,.19],[.034,.15],[0,.15]],M.brass,x,y,z,scene);sph(.036,glow(0xffd08a,9),x,y+.035,z,scene,{cast:false});
  lamps.push({p:V(x,y+.02,z),t:V(x,0,z),a:1.2,I:9,c:0xffe2bf,j:.05,n:5,flux:.8})}
 for(const x of[-1.6,1.6])lamps.push({p:V(x,2.85,5.6),t:V(x*.6,1,1.2),a:1.3,I:9,c:0xffe8cc,j:.5,n:3,flux:.9});
 G.M=M;return{scene,lamps,G}}
