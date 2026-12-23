// Procedural PBR textures: every map tiles, and height drives the normal map.
import * as THREE from 'three';
let seed=7;export const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};export const reseed=s=>{seed=s};
const P=new Float32Array(65536);for(let i=0;i<65536;i++)P[i]=R();
const h=(x,y)=>P[((x*374761+y*668265)^(x*7919))&65535];
const sm=t=>t*t*(3-2*t);
export function vn(x,y,px,py){const X=Math.floor(x),Y=Math.floor(y),a=sm(x-X),b=sm(y-Y),m=(v,p)=>((v%p)+p)%p;const x0=m(X,px),x1=m(X+1,px),y0=m(Y,py),y1=m(Y+1,py);
 return (h(x0,y0)*(1-a)+h(x1,y0)*a)*(1-b)+(h(x0,y1)*(1-a)+h(x1,y1)*a)*b}
export function fbm(x,y,px,py,o=4){let s=0,a=.5,t=0;for(let i=0;i<o;i++){s+=a*vn(x,y,px,py);t+=a;a*=.5;x*=2;y*=2;px*=2;py*=2}return s/t}
const mix=(a,b,t)=>a+(b-a)*t,cl=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const hex=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255];
// fn(u,v)->[r,g,b,height,rough]
export function pbr(w,hh,fn,{normal=1,rx=1,ry=1}={}){
 const mk=()=>{const c=document.createElement('canvas');c.width=w;c.height=hh;return c};
 const C=mk(),N=mk(),Q=mk(),cg=C.getContext('2d'),ng=N.getContext('2d'),qg=Q.getContext('2d'),ci=cg.createImageData(w,hh),ni=ng.createImageData(w,hh),qi=qg.createImageData(w,hh),H=new Float32Array(w*hh);
 for(let y=0,i=0;y<hh;y++)for(let x=0;x<w;x++,i++){const o=fn(x/w,y/hh);H[i]=o[3];const k=i*4;ci.data[k]=o[0]*255;ci.data[k+1]=o[1]*255;ci.data[k+2]=o[2]*255;ci.data[k+3]=255;qi.data[k]=255;qi.data[k+1]=cl(o[4])*255;qi.data[k+2]=0;qi.data[k+3]=255}
 for(let y=0,i=0;y<hh;y++)for(let x=0;x<w;x++,i++){const l=H[y*w+(x+w-1)%w],r=H[y*w+(x+1)%w],u=H[((y+hh-1)%hh)*w+x],d=H[((y+1)%hh)*w+x];let nx=(l-r)*normal,ny=(d-u)*normal,L=1/Math.hypot(nx,ny,1);const k=i*4;ni.data[k]=(nx*L*.5+.5)*255;ni.data[k+1]=(ny*L*.5+.5)*255;ni.data[k+2]=(L*.5+.5)*255;ni.data[k+3]=255}
 cg.putImageData(ci,0,0);ng.putImageData(ni,0,0);qg.putImageData(qi,0,0);
 const t=(c,s)=>{const x=new THREE.CanvasTexture(c);x.wrapS=x.wrapT=THREE.RepeatWrapping;x.anisotropy=8;x.repeat.set(rx,ry);if(s)x.colorSpace=THREE.SRGBColorSpace;return x};
 return {map:t(C,1),normalMap:t(N),roughnessMap:t(Q)}}
// Wood: grain runs along u. a dark, b light.
export function wood(a,b,{size=1024,gloss=.35,seedo=0,contrast=1}={}){a=hex(a);b=hex(b);
 return pbr(size,size,(u,v)=>{const s=seedo*3.7;
  const warp=fbm(u*1+s,v*4,1,4,2)*.8;
  let ring=Math.sin((v*9+warp*5.2)*6.283);ring=.5+.5*ring;ring=Math.pow(ring,1.8);
  const fine=fbm(u*8,v*160,8,160,3),pore=vn(u*24,v*320,24,320);
  const blot=fbm(u*2+s,v*3,2,3,3);
  let t=cl(.2+ring*.24*contrast+(fine-.5)*.9+(blot-.5)*.7+.18);
  const p=pore>.82?.72:1;
  return [mix(a[0],b[0],t)*p,mix(a[1],b[1],t)*p,mix(a[2],b[2],t)*p,(fine*.6+(pore>.82?-.5:0)+ring*.15),gloss+(1-t)*.12+(fine-.5)*.2]},{normal:1.1})}
export function planks(a,b,n=8,size=2048){a=hex(a);b=hex(b);
 const col=[];for(let i=0;i<n;i++){const o=R(),L=[];let x=0;while(x<1){L.push({x,t:R(),s:Math.floor(R()*50)});x+=.34+R()*.3}if(1-L[L.length-1].x<.15)L.pop();col.push({o,L})}
 return pbr(size,size,(u,v)=>{const k=Math.min(n-1,Math.floor(v*n)),fv=v*n-k,c=col[k];let uu=(u+c.o)%1,i=c.L.length-1;while(c.L[i].x>uu)i--;const B=c.L[i],e=(i+1<c.L.length?c.L[i+1].x:1);
  const ev=Math.min(fv,1-fv)/n,eu=Math.min(uu-B.x,e-uu),ed=Math.min(ev,eu);const gap=cl(ed/.0016),bev=cl(ed/.005);
  const warp=fbm(u*4+B.s,v*10+B.s,4096,4096,3);let ring=.5+.5*Math.sin((fv*2.2+warp*6+B.t*9)*6.283);
  const fine=fbm(u*10,v*420,10,420,3),scr=fbm(u*5,v*40,5,40,4),wear=fbm(u*3,v*3,3,3,4);
  let t=cl(.1+B.t*.42+ring*.24+(fine-.5)*.85+(wear-.5)*.5+.1);const g=.25+.75*gap;
  return [mix(a[0],b[0],t)*g,mix(a[1],b[1],t)*g,mix(a[2],b[2],t)*g,bev*2.2+fine*.45+ring*.1+B.t*.3,.42+(1-gap)*.4+(scr-.5)*.4+(wear-.5)*.35]},{normal:1.3})}
export function plaster(c,amp=.1,size=512){c=hex(c);return pbr(size,size,(u,v)=>{const f=fbm(u*5,v*5,5,5,5),g=fbm(u*40,v*40,40,40,3),k=1+(f-.5)*amp*2.4;return[c[0]*k,c[1]*k,c[2]*k*(1-(f-.5)*.1),f*2+g*.8,.88]},{normal:1})}
export function leather(c,size=512){c=hex(c);return pbr(size,size,(u,v)=>{const a=fbm(u*30,v*30,30,30,3),b=fbm(u*60+3,v*60,60,60,2),w=fbm(u*3,v*3,3,3,4);const cr=Math.abs(a-.5)*2,k=.72+w*.5+cr*.12;return[c[0]*k,c[1]*k,c[2]*k,cr*1.6+b*.7,.3+(1-cr)*.12+w*.18]},{normal:1.1})}
export function velvet(c,size=512){c=hex(c);return pbr(size,size,(u,v)=>{const f=fbm(u*90,v*50,90,50,2),w=fbm(u*4,v*3,4,3,4),k=.62+w*.55+f*.22;return[c[0]*k,c[1]*k,c[2]*k,f,.9]},{normal:.8})}
export function stone(c,size=512){c=hex(c);return pbr(size,size,(u,v)=>{const f=fbm(u*6,v*6,6,6,5),g=fbm(u*50,v*50,50,50,2),k=.65+f*.7+(g-.5)*.2;return[c[0]*k,c[1]*k,c[2]*k,f*5+g,.62+g*.3]},{normal:1.2})}
export function brick(size=1024){const c1=hex(0x6d2f1e),c2=hex(0x8f4a2c),m=hex(0x6f665a);const nx=4,ny=12;return pbr(size,size,(u,v)=>{const j=Math.floor(v*ny),off=j%2*.5,x=u*nx+off,i=Math.floor(x)%nx,fx=x-Math.floor(x),fy=v*ny-j;
 const n=fbm(u*24,v*24,24,24,3),e=Math.min(Math.min(fx,1-fx)*2.6,Math.min(fy,1-fy))-.09-(n-.5)*.09,t=cl(e/.05);const q=h(i+3,j+11),g=fbm(u*60,v*60,60,60,3),soot=.55+.45*fbm(u*2,v*2,2,2,3);
 const k=(.62+g*.65)*soot;return[mix(m[0]*.6,mix(c1[0],c2[0],q)*k,t),mix(m[1]*.6,mix(c1[1],c2[1],q)*k,t),mix(m[2]*.6,mix(c1[2],c2[2],q)*k,t),t*4+g*1.6,.85]},{normal:1.2})}
export function canvasTex(w,hh,draw,opt={}){const c=document.createElement('canvas');c.width=w;c.height=hh;draw(c.getContext('2d'),w,hh);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(opt.repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...opt.repeat)}t.userData={c};return t}
// Damask wallpaper from a drawn motif; the motif is slightly raised and shinier.
export function damask(bg,fg){const S=512,c=document.createElement('canvas');c.width=S;c.height=S*1.5;const g=c.getContext('2d'),H=S*1.5;g.fillStyle='#000';g.fillRect(0,0,S,H);
 const leaf=(x,y,a,l,w)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(w,-l*.25,w*.9,-l*.7,0,-l);g.bezierCurveTo(-w*.9,-l*.7,-w,-l*.25,0,0);g.fill();g.restore()};
 const motif=(x,y)=>{g.fillStyle=g.strokeStyle='#fff';leaf(x,y+20,0,150,38);for(const s of[-1,1]){leaf(x,y+30,s*.62,125,26);leaf(x,y+40,s*1.15,105,22);leaf(x,y+52,s*1.75,84,20);leaf(x,y+60,s*2.45,80,18);g.lineWidth=7;g.lineCap='round';g.beginPath();g.moveTo(x,y+150);g.bezierCurveTo(x+s*95,y+130,x+s*130,y+30,x+s*98,y-50);g.bezierCurveTo(x+s*84,y-90,x+s*50,y-84,x+s*56,y-58);g.stroke();g.beginPath();g.arc(x+s*112,y+92,11,0,7);g.arc(x+s*66,y-112,9,0,7);g.fill()}leaf(x,y+70,Math.PI,92,22);g.beginPath();g.arc(x,y-150,12,0,7);g.arc(x,y-178,7,0,7);g.fill();g.fillStyle='#000';leaf(x,y+2,0,104,14);};
 for(const[x,y]of[[S/2,H/4],[0,H*.75],[S,H*.75]])motif(x,y);
 const d=g.getImageData(0,0,S,H).data;bg=hex(bg);fg=hex(fg);return pbr(S,H,(u,v)=>{const m=d[(Math.floor(v*H)*S+Math.floor(u*S))*4]/255,f=fbm(u*4,v*6,4,6,4),t=vn(u*170,v*255,170,255),k=.8+f*.4;return[mix(bg[0],fg[0],m)*k,mix(bg[1],fg[1],m)*k,mix(bg[2],fg[2],m)*k,m*1.4+t*.4,.8-m*.28]},{normal:1})}
export function weave(a,b,{n=64,size=512,kind='tweed'}={}){a=hex(a);b=hex(b);return pbr(size,size,(u,v)=>{const X=u*n,Y=v*n;let t,hh;
 if(kind==='knit'){const cx=Math.abs((X%1)-.5)*2,yy=(Y+cx*.7)%1;hh=Math.sin(yy*PI_)*(.5+.5*Math.sin((X%1)*PI_));t=hh*.8+fbm(u*30,v*30,30,30,2)*.3}
 else if(kind==='denim'){hh=.5+.5*Math.sin((X+Y)*6.283);t=hh*.45+fbm(u*8,v*40,8,40,3)*.6}
 else{hh=.5+.5*Math.sin(X*6.283)*Math.sin(Y*6.283);t=vn(u*n*2,v*n*2,n*2,n*2)*.75+hh*.25}
 const w=fbm(u*4,v*4,4,4,3)*.3+.85;return[mix(a[0],b[0],t)*w,mix(a[1],b[1],t)*w,mix(a[2],b[2],t)*w,hh*1.6,.92]},{normal:.8})}
const PI_=Math.PI;
