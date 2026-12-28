{
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
// lat, lon only used to spot which mountain a recording or position belongs to
const MTNS=[['deer-valley','Deer Valley','Utah',40.612,-111.482],['alta','Alta','Utah',40.581,-111.629],['snowbird','Snowbird','Utah',40.569,-111.65],['snowmass','Snowmass','Colorado',39.186,-106.95],['copper','Copper Mountain','Colorado',39.485,-106.16],['steamboat','Steamboat','Colorado',40.455,-106.77],['jackson-hole','Jackson Hole','Wyoming',43.59,-110.85],['big-sky','Big Sky','Montana',45.284,-111.41],['crystal','Crystal Mountain','Washington',46.93,-121.49],['killington','Killington and Pico','Vermont',43.62,-72.8],['tremblant','Tremblant','Quebec',46.21,-74.58]];
const LV=['','Green','Blue','Double blue','Black','Double black'],COL=['#1a8f45','#1a8f45','#1668d6','#1668d6','#14181d','#14181d'];
const S={id:'deer-valley',from:null,to:null,max:2,mode:'fast',over:{},guide:-1};   // over: {mountain:{name:true|false}} closures the person changed
let M,R,route,steps=[],track=null,picking=null,gps=null,loadNo=0;
const store={get(){try{return JSON.parse(localStorage.getItem('slope-guide')||'null')}catch{return null}},set(v){try{localStorage.setItem('slope-guide',JSON.stringify(v))}catch{}}};
const save=()=>store.set(S);
const ft=m=>Math.round(Math.abs(m)*3.281/10)*10,dist=m=>{const f=m*3.281;return f<1000?Math.round(f/50)*50+' ft':(f/5280).toFixed(1)+' mi'},mins=s=>s<60?'under 1 min':'about '+Math.round(s/60)+' min';
// trail signs, drawn like the ones on the hill
const sign=(k,d)=>{const w=(b)=>`<svg class="sg" viewBox="0 0 30 30" aria-hidden="true">${b}</svg>`;
  if(k=='lift')return w('<rect x="1" y="1" width="28" height="28" rx="6" fill="#c62f1f"/><path d="M6 8l18-3M15 6.5V13M9 13h12v6H9zM9 19v4h12" fill="none" stroke="#fff" stroke-width="2.2"/>');
  if(k=='place')return w('<rect x="1" y="1" width="28" height="28" rx="6" fill="#12413c"/><path d="M6 15l9-8 9 8M9 14v9h12v-9" fill="none" stroke="#fff" stroke-width="2.4"/>');
  if(k=='link'||!d)return w('<circle cx="6" cy="15" r="2.5" fill="currentColor"/><circle cx="15" cy="15" r="2.5" fill="currentColor"/><circle cx="24" cy="15" r="2.5" fill="currentColor"/>');
  if(d==1)return w('<circle cx="15" cy="15" r="12" fill="var(--g)"/>');if(d==2)return w('<rect x="4" y="4" width="22" height="22" fill="var(--b)"/>');
  if(d==3)return w('<path d="M2 9h12v12H2zM16 9h12v12H16z" fill="var(--b)"/>');if(d==4)return w('<path d="M15 2l10 13-10 13L5 15z" fill="var(--k)"/>');
  return w('<path d="M8 5l7 10-7 10-7-10zM22 5l7 10-7 10-7-10z" fill="var(--k)"/>')};

/* ---------- map ---------- */
const mapEl=$('map'),gl=$('gl'),lab=$('lab'),cx=lab.getContext('2d');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,VE=1.2;
let ren,scene,cam,ctl,world,dirty=1,fly=null,mats=[],terr;
const H=(x,y)=>{const g=M.grid,u=Math.max(0,Math.min(g.w-1.001,(x-g.x0)/g.cell)),v=Math.max(0,Math.min(g.h-1.001,(y-g.y0)/g.cell)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*g.w+i,z=g.z;return(z[k]*(1-a)+z[k+1]*a)*(1-b)+(z[k+g.w]*(1-a)+z[k+g.w+1]*a)*b};
const V=(x,y,up=0)=>new THREE.Vector3(x-M.cx,(H(x,y)-M.grid.z0)*VE+up,-(y-M.cy));
function boot3d(){
  ren=new THREE.WebGLRenderer({canvas:gl,antialias:true,alpha:true});ren.setPixelRatio(Math.min(devicePixelRatio||1,2));
  scene=new THREE.Scene;cam=new THREE.PerspectiveCamera(42,1,30,60000);
  ctl=new THREE.MapControls(cam,gl);ctl.enableDamping=false;ctl.maxPolarAngle=1.42;ctl.minDistance=350;ctl.maxDistance=22000;ctl.screenSpacePanning=false;
  ctl.addEventListener('change',()=>{dirty=1});ctl.addEventListener('start',()=>{fly=null});
  const ro=new ResizeObserver(()=>{const w=mapEl.clientWidth,h=mapEl.clientHeight;if(!w||!h)return;ren.setSize(w,h,false);const d=Math.min(devicePixelRatio||1,2);lab.width=w*d;lab.height=h*d;cam.aspect=w/h;lens();dirty=1});ro.observe(mapEl);
  let dn=null;gl.addEventListener('pointerdown',e=>{dn=dn?{x:1e6}:{x:e.clientX,y:e.clientY,t:Date.now()}});gl.addEventListener('pointercancel',()=>{dn=null});
  gl.addEventListener('pointerup',e=>{const d=dn;dn=null;if(d&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<9&&Date.now()-d.t<600)tap(e)});
  const loop=()=>{requestAnimationFrame(loop);
    if(fly){const t=Math.min(1,(performance.now()-fly.t0)/fly.ms),k=t<.5?2*t*t:1-2*(1-t)**2;cam.position.lerpVectors(fly.p0,fly.p1,k);ctl.target.lerpVectors(fly.q0,fly.q1,k);if(t>=1)fly=null;ctl.update();dirty=1}
    if(dirty&&M){dirty=0;const w=Math.max(5,Math.min(60,cam.position.distanceTo(ctl.target)*.0032*Math.min(1,460/mapEl.clientHeight)));for(const m of mats)m.uniforms.w.value=w*m.k;ren.render(scene,cam);labels()}};loop();
}
const wide=matchMedia('(min-width:820px)');let cover=0,lid=0; // pixels hidden by the panel below and the bar above
function lens(){const w=mapEl.clientWidth,h=mapEl.clientHeight;if(!cam||!w||!h)return;cam.setViewOffset(w,h,wide.matches?0:32,(cover-lid)/2,w,h);dirty=1}
// flat ribbons that hug the snow and keep a readable width at any zoom
function ribbon(lines,k,o={}){
  const P=[],F=[],C=[],T=[],I=[];let n=0;
  for(const{pts,col}of lines){const c=new THREE.Color(col);let L=0;
    for(let i=0;i<pts.length;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],p=pts[i];let dx=b.x-a.x,dz=b.z-a.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;if(i)L+=p.distanceTo(pts[i-1]);
      for(const s of[-1,1]){P.push(p.x,p.y,p.z);F.push(-dz*s,dx*s);C.push(c.r,c.g,c.b);T.push(L)}
      if(i){I.push(n-2,n-1,n,n-1,n+1,n)}n+=2}}
  const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('off',new THREE.Float32BufferAttribute(F,2));g.setAttribute('col',new THREE.Float32BufferAttribute(C,3));g.setAttribute('len',new THREE.Float32BufferAttribute(T,1));g.setIndex(I);
  const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthTest:!o.over,depthWrite:false,uniforms:{w:{value:10},a:{value:o.a||1},dash:{value:o.dash||0},pull:{value:o.pull||.975}},
    vertexShader:'attribute vec2 off;attribute vec3 col;attribute float len;uniform float w,pull;varying vec3 c;varying float l;void main(){c=col;l=len;vec4 p=modelViewMatrix*vec4(position+vec3(off.x,0.,off.y)*w,1.);p.xyz*=pull;gl_Position=projectionMatrix*p;}',
    fragmentShader:'uniform float a,dash,w;varying vec3 c;varying float l;void main(){if(dash>0.&&fract(l/(w*7.))>.5)discard;gl_FragColor=vec4(c,a);}'});
  m.k=k;mats.push(m);const q=new THREE.Mesh(g,m);q.renderOrder=o.z||1;q.frustumCulled=false;return q}
const drape=(ns,up=4)=>{const o=[];for(let i=0;i<ns.length;i++){const a=M.nodes[ns[i]];if(i){const p=M.nodes[ns[i-1]],k=Math.ceil(Math.hypot(a[0]-p[0],a[1]-p[1])/25);for(let j=1;j<k;j++)o.push(V(p[0]+(a[0]-p[0])*j/k,p[1]+(a[1]-p[1])*j/k,up))}o.push(V(a[0],a[1],up))}return o};
let runMesh=[],routeMesh=[],trackMesh=null;
const drop=a=>{for(const m of a){world.remove(m);m.geometry.dispose();mats.splice(mats.indexOf(m.material),1);m.material.dispose()}a.length=0};
function buildWorld(tex){
  if(world)scene.remove(world);mats=[];runMesh=[];routeMesh=[];trackMesh=null;world=new THREE.Group;scene.add(world);
  const g=M.grid,geo=new THREE.BufferGeometry,n=g.w*g.h,P=new Float32Array(n*3),U=new Float32Array(n*2),I=new Uint32Array((g.w-1)*(g.h-1)*6);
  for(let j=0,k=0;j<g.h;j++)for(let i=0;i<g.w;i++,k++){P[k*3]=g.x0+i*g.cell-M.cx;P[k*3+1]=(g.z[k]-g.z0)*VE;P[k*3+2]=-(g.y0+j*g.cell-M.cy);U[k*2]=i/(g.w-1);U[k*2+1]=j/(g.h-1)}
  for(let j=0,q=0;j<g.h-1;j++)for(let i=0;i<g.w-1;i++){const a=j*g.w+i;I[q++]=a;I[q++]=a+1;I[q++]=a+g.w;I[q++]=a+1;I[q++]=a+g.w+1;I[q++]=a+g.w}
  geo.setAttribute('position',new THREE.BufferAttribute(P,3));geo.setAttribute('uv',new THREE.BufferAttribute(U,2));geo.setIndex(new THREE.BufferAttribute(I,1));
  tex.anisotropy=ren.capabilities.getMaxAnisotropy();terr=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex}));world.add(terr);
  // cut sides, so it reads as a model of the mountain
  const E=[];for(let i=0;i<g.w;i++)E.push(i);for(let j=1;j<g.h;j++)E.push(j*g.w+g.w-1);for(let i=g.w-2;i>=0;i--)E.push((g.h-1)*g.w+i);for(let j=g.h-2;j>=0;j--)E.push(j*g.w);
  const SP=[],SI=[];E.forEach((k,i)=>{SP.push(P[k*3],P[k*3+1],P[k*3+2],P[k*3],-160,P[k*3+2]);if(i){const a=i*2;SI.push(a-2,a-1,a,a-1,a+1,a)}});
  const sg=new THREE.BufferGeometry;sg.setAttribute('position',new THREE.Float32BufferAttribute(SP,3));sg.setIndex(SI);world.add(new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:0x5d7f93,side:THREE.DoubleSide})));
  drawRuns();
}
function drawRuns(){
  drop(runMesh);const open=[],shut=[],lo=[],lc=[];
  M.runs.forEach((r,i)=>{(opt.runClosed(i)?shut:open).push({pts:M.rp[i]||(M.rp[i]=drape(r.p)),col:opt.runClosed(i)?'#7f8f99':COL[r.d]})});
  M.lifts.forEach((l,i)=>{const p=M.lp[i]||(M.lp[i]=liftPts(l));(opt.liftClosed(i)?lc:lo).push({pts:p,col:opt.liftClosed(i)?'#8b8f93':'#c62f1f'})});
  for(const[a,k,o]of[[shut,.55,{dash:1,a:.9,z:1}],[open,.8,{z:2}],[lc,.6,{dash:1,z:3,pull:.965}],[lo,.75,{z:4,pull:.965}]])if(a.length){const m=ribbon(a,k,o);runMesh.push(m);world.add(m)}
  dirty=1}
const liftPts=l=>{const[a,b]=l.p.map(i=>M.nodes[i]),o=[];for(let i=0;i<=30;i++){const t=i/30;o.push(V(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,14))}return o};
function drawRoute(){
  drop(routeMesh);if(route&&route.path.length){
    const seg=(ss,col)=>ss.map(s=>({pts:s.k=='lift'?liftPts({p:[s.nodes.at(-2),s.nodes.at(-1)]}):drape(s.nodes,6),col}));
    const cur=S.guide>=0?[steps[S.guide]]:steps,rest=S.guide>=0?steps.filter((_,i)=>i!=S.guide):[];
    const add=(a,k,o)=>{if(a.length){const m=ribbon(a,k,o);routeMesh.push(m);world.add(m)}};
    add(seg(steps,'#ff2f7f'),1.5,{over:1,a:.28,z:5});
    add(seg(rest,'#ffffff'),2.1,{z:6,pull:.95});add(seg(rest,'#ff8ab5'),1.3,{z:7,pull:.945});
    add(seg(cur,'#ffffff'),2.9,{z:8,pull:.935});add(seg(cur,'#e0115f'),1.9,{z:9,pull:.93})}
  dirty=1}
function drawTrack(){if(trackMesh){drop([trackMesh]);trackMesh=null}
  if(track&&track.id==S.id){trackMesh=ribbon([{pts:track.xy.map(p=>V(p[0],p[1],9)),col:'#f08a00'}],.7,{z:5,pull:.955});world.add(trackMesh)}dirty=1}
const flyTo=(q,p)=>{if(calm){cam.position.copy(p);ctl.target.copy(q);ctl.update();dirty=1;return}fly={p0:cam.position.clone(),q0:ctl.target.clone(),p1:p,q1:q,t0:performance.now(),ms:900}};
function frame(ns,pad=1.25){
  const b=new THREE.Box3;ns.forEach(i=>b.expandByPoint(V(M.nodes[i][0],M.nodes[i][1])));const c=b.getCenter(new THREE.Vector3),s=b.getSize(new THREE.Vector3),flat=$('tilt').textContent=='3D';
  // look uphill, so the mountain stands in front of you
  const lo=ns.reduce((a,i)=>M.nodes[i][2]<M.nodes[a][2]?i:a,ns[0]),hi=ns.reduce((a,i)=>M.nodes[i][2]>M.nodes[a][2]?i:a,ns[0]);let dx=M.nodes[lo][0]-M.nodes[hi][0],dy=M.nodes[lo][1]-M.nodes[hi][1];const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
  const hh=mapEl.clientHeight,sh=Math.max(.25,(hh-cover-lid)/hh),f=Math.tan(cam.fov*Math.PI/360)*sh,R0=Math.max(Math.hypot(s.x,s.z)/2/Math.min(1,cam.aspect/sh*(wide.matches?1.05:.86)),s.y*.9,160),D=Math.max(600,R0/f*pad*.82);
  const e=flat?1.5:.72,dir=flat?new THREE.Vector3(0,Math.sin(e),Math.cos(e)):new THREE.Vector3(dx*Math.cos(e),Math.sin(e),-dy*Math.cos(e));
  flyTo(c,c.clone().add(dir.multiplyScalar(D)))}
const whole=()=>frame(M.lifts.flatMap(l=>l.p),1);

/* labels: drawn flat over the 3D, most useful first, never on top of each other */
function seen(p){const c=cam.position;for(let i=1;i<26;i++){const t=i/27,x=p.x+(c.x-p.x)*t,y=p.y+25+(c.y-p.y-25)*t,z=p.z+(c.z-p.z)*t,wx=x+M.cx,wy=-z+M.cy,g=M.grid;if(wx<g.x0||wy<g.y0||wx>g.x0+g.w*g.cell||wy>g.y0+g.h*g.cell)break;if((H(wx,wy)-g.z0)*VE>y+12)return false}return true}
function labels(){
  const d=lab.width/mapEl.clientWidth,W=lab.width/d,h=lab.height/d;cx.setTransform(d,0,0,d,0,0);cx.clearRect(0,0,W,h);
  const far=cam.position.distanceTo(ctl.target),box=[],put=(p,txt,st,force)=>{
    const v=p.clone().project(cam);if(v.z>1)return;const x=(v.x+1)/2*W,y=(1-v.y)/2*h;if(x<-20||x>W+20||y<-20||y>h+20)return;
    cx.font=`${st.b||600} ${st.s||13}px Overpass,sans-serif`;const w=cx.measureText(txt).width+(st.bg?12:4),hh=(st.s||13)+(st.bg?8:4),r=[x-w/2,y-hh-(st.up||4),w,hh];
    if(!force){if(r[0]<2||r[0]+w>W-2||r[1]<lid)return;for(const q of box)if(r[0]<q[0]+q[2]+4&&q[0]<r[0]+w+4&&r[1]<q[1]+q[3]+2&&q[1]<r[1]+hh+2)return;if(!seen(p))return}
    box.push(r);if(st.bg){cx.fillStyle=st.bg;cx.beginPath();if(cx.roundRect)cx.roundRect(...r,5);else cx.rect(...r);cx.fill();if(st.bd){cx.strokeStyle=st.bd;cx.lineWidth=1.5;cx.stroke()}}
    cx.textAlign='center';cx.textBaseline='middle';if(!st.bg){cx.lineWidth=3.5;cx.lineJoin='round';cx.strokeStyle='#ffffffee';cx.strokeText(txt,x,r[1]+hh/2+1)}cx.fillStyle=st.c;cx.fillText(txt,x,r[1]+hh/2+1)};
  const at=(i,u)=>V(M.nodes[i][0],M.nodes[i][1],u);
  const pin=(xy,col,t)=>{const p=V(xy[0],xy[1],6),v=p.clone().project(cam);if(v.z>1)return;const x=(v.x+1)/2*W,y=(1-v.y)/2*h;cx.fillStyle=col;cx.strokeStyle='#fff';cx.lineWidth=3;cx.beginPath();cx.arc(x,y,9,0,7);cx.fill();cx.stroke();if(t)put(p,t,{bg:col,c:'#fff',s:14,b:800,up:14},1)};
  faces=[];const face=(xy,col,t,f)=>{const p=V(xy[0],xy[1],6),v=p.clone().project(cam);if(v.z>1)return;const x=(v.x+1)/2*W,y=(1-v.y)/2*h;cx.fillStyle=col;cx.strokeStyle='#fff';cx.lineWidth=3;cx.beginPath();cx.arc(x,y,16,0,7);cx.fill();cx.stroke();cx.fillStyle='#fff';cx.font='800 16px Overpass,sans-serif';cx.textAlign='center';cx.textBaseline='middle';cx.fillText([...f.n][0]||'?',x,y+1);faces.push([x,y,f]);put(p,t,{bg:col,c:'#fff',s:15,b:800,up:22},1)};
  if(S.to&&!S.to.fam)pin(xyOf(S.to,1),'#12413c',S.to.n);for(const f of fam.members.values()){const a=fam.age(f),q=famXY(f);if(q&&a<7200)face(q,a>180?'#5b666b':famCol(f),a>180?`${f.n}, ${ago(a)}`:f.n,f)}if(S.from)pin(xyOf(S.from),'#1668d6',gps&&gps.on?'You':'Start');
  if(picking)pin(picking.xy,'#c67600','');
  if(steps.length)steps.forEach((s,i)=>{const m=s.k=='lift'?liftPts({p:[s.nodes.at(-2),s.nodes.at(-1)]})[15]:at(s.nodes[s.nodes.length>>1],8);put(m,s.name||'Cut across',{bg:'#e0115f',c:'#fff',s:S.guide==i?16:13,b:800})});
  M.lifts.forEach((l,i)=>{if(far<9000||/gondola/.test(l.t))put(liftPts(l)[15],l.n.replace(/ Express$/,''),{bg:'#fff',bd:opt.liftClosed(i)?'#9a9fa3':'#c62f1f',c:opt.liftClosed(i)?'#6b7175':'#a3200f',s:13})});
  if(far<7000)M.places.forEach(p=>put(V(p.x,p.y,8),p.n,{bg:'#12413c',c:'#fff',s:13}));
  if(far<3800)for(const[n,ix]of R.names){let b=ix[0];for(const i of ix)if(M.runs[i].p.length>M.runs[b].p.length)b=i;const r=M.runs[b];put(at(r.p[r.p.length>>1],5),n,{c:opt.runClosed(b)?'#66737c':['','#0f6e33','#0d4fa8','#0d4fa8','#14181d','#14181d'][r.d],s:13})}
}
let faces=[];
function tap(e){
  if(!M)return;const r=gl.getBoundingClientRect(),hit=faces.find(q=>Math.hypot(q[0]-e.clientX+r.left,q[1]-e.clientY+r.top)<30);if(hit&&$('hint').hidden){popFam(hit[2]);return}const rc=new THREE.Raycaster;rc.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);
  const t=rc.intersectObject(terr)[0];if(!t){closePop();return}showPop(t.point.x+M.cx,-t.point.z+M.cy)}
const closePop=()=>{picking=null;$('pop').hidden=true;$('hint').hidden=true;dirty=1};
function describe(x,y){let b=null,bd=1e9;M.runs.forEach((r,i)=>r.p.forEach(n=>{const d=Math.hypot(M.nodes[n][0]-x,M.nodes[n][1]-y);if(r.n&&d<bd){bd=d;b=r}}));let l=null,ld=1e9,w='';M.lifts.forEach(f=>f.p.forEach((n,e)=>{const d=Math.hypot(M.nodes[n][0]-x,M.nodes[n][1]-y);if(d<ld){ld=d;l=f;w=e?'Top':'Bottom'}}));
  if(l&&ld<60)return{n:`${w} of ${l.n}`,k:'lift',d:0,m:ld};return{n:bd<40?b.n:'Near '+b.n,k:'run',d:b.d,m:bd}}
function showPop(x,y){
  const q=describe(x,y);picking={xy:[x,y]};$('hint').hidden=true;const el=$('pop');el.hidden=false;
  el.innerHTML=`<b>${esc(q.n)}</b><span>${q.d?LV[q.d]+' trail, ':''}${(ft(H(x,y))).toLocaleString()} ft up${q.m>400?', off the marked trails':''}</span><div><button class="pri" id="ph">I'm here</button><button class="sec" id="pg">Go here</button><button class="sec" id="px" aria-label="Close">Close</button></div>`;
  const spot={k:'xy',n:q.n,xy:[Math.round(x),Math.round(y)]};
  $('ph').onclick=()=>{closePop();stopGps();setFrom(spot)};$('pg').onclick=()=>{closePop();S.to=spot;S.guide=-1;plan(1)};$('px').onclick=closePop;dirty=1}

function popFam(f){const el=$('pop');el.hidden=false;el.innerHTML=`<b>${esc(f.n)}</b><span>${esc(famWhere(f))}, ${ago(fam.age(f))}</span><div><button class="pri" id="pg">Go to ${esc(f.n)}</button><button class="sec" id="px">Close</button></div>`;$('pg').onclick=()=>{closePop();goTo(f)};$('px').onclick=closePop}

/* ---------- places, trails and lifts as start or finish ---------- */
const opt={get max(){return S.max},get mode(){return S.mode},
  runClosed:i=>{const r=M.runs[i],v=S.over[S.id]||{};if(v['p:'+i]!==undefined)return v['p:'+i];const o=(S.over[S.id]||{})['r:'+r.n];return r.n&&o!==undefined?o:!!r.c},
  liftClosed:i=>{const l=M.lifts[i],o=(S.over[S.id]||{})['l:'+l.n];return o!==undefined?o:!!l.c}};
const place=n=>M.places.find(p=>p.n==n);
function valid(p){return p&&(p.k=='xy'||p.k=='place'&&place(p.v)||p.k=='lift'&&M.lifts.some(l=>l.n==p.v)||p.k=='run'&&R.names.has(p.v))}
function nodesOf(p,end){
  if(p.k=='xy'&&p.lift){const l=M.lifts.find(l=>l.n==p.lift);if(l)return[end?l.p[1]:[l.p[1],0]]}
  if(p.k=='xy'){const z=H(...p.xy);if(end){const s=[];M.nodes.forEach((n,i)=>s.push([Math.hypot(n[0]-p.xy[0],n[1]-p.xy[1]),i]));s.sort((a,b)=>a[0]-b[0]);return s.filter((q,i)=>i<1||i<8&&q[0]<Math.max(45,s[0][0]+15)).map(q=>q[1])}return[...R.near(...p.xy,z).map]}
  if(p.k=='place')return place(p.v).p.map(i=>end?i:[i,3]);
  if(p.k=='lift'){const l=M.lifts.find(l=>l.n==p.v),i=l.p[p.part=='top'?1:0];return[end?i:[i,0]]}
  return R.trailNodes(p.v,p.part||'top').map(i=>end?i:[i,0])}
function xyOf(p,end){if(p.k=='xy')return p.xy;if(p.k=='place'){const q=place(p.v);return[q.x,q.y]}const n=nodesOf(p,1);return M.nodes[n[0]]}
const shutDest=p=>p.k=='lift'?opt.liftClosed(M.lifts.findIndex(l=>l.n==p.v))&&p.part!='top':p.k=='run'?R.names.get(p.v).every(opt.runClosed):false;

/* ---------- plan ---------- */
function setFrom(p){S.from=p;const g=S.guide>=0;S.guide=-1;plan(1);resume(g)}
// carry on guiding after a new plan, unless the only way is through something closed: then show the plan and its warning
function resume(g){if(g&&steps.length&&!route.blocked)guide(0)}
function plan(move){
  route=null;steps=[];
  if(S.from&&S.to){route=R.route(new Map(nodesOf(S.from)),new Set(nodesOf(S.to,1)),opt);if(route)steps=R.steps(route.path)}
  if(S.guide>=steps.length)S.guide=-1;
  $('from').lastElementChild.textContent=S.from?S.from.n:'Where are you?';$('to').lastElementChild.textContent=S.to?S.to.n:'Where to?';
  $('from').classList.toggle('none',!S.from);$('to').classList.toggle('none',!S.to);
  for(const[id,v]of[['lvl',S.max],['mode',S.mode]])[...$(id).children].forEach((b,i)=>{const on=b.dataset.v==v;b.setAttribute('aria-pressed',on);if(on)$(id).style.setProperty('--i',i)});
  chips();
  drawResult();drawRoute();save();
  if(move){if(steps.length)frame(steps.flatMap(s=>s.nodes));else if(S.from||S.to){dirty=1}}
}
// shortcuts under the trip: your level, your people, then the usual places
const ic=d=>`<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const IC={food:'M7 3v18M4 3v6a3 3 0 0 0 6 0V3M17 21v-8M17 13c-3 0-3-10 0-10z',home:'M3 12l9-8 9 8M6 10v10h12V10',tap:'M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',people:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.500a4 4 0 0 1 0 7M18 15.500c2.500.8 4 2.700 4 5.500',chart:'M3 20l5-9 4 5 4-9 5 13',rope:'M4 4v17M20 4v17M4 8c5 6 11 6 16 0M4 13c5 6 11 6 16 0',loud:'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19.500 6a9 9 0 0 1 0 12',hush:'M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5',sun:'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.500 1.500M18.500 18.500L20 20M20 4l-1.500 1.500M5.500 18.500L4 20'};
let optsOpen=null; // null: show the choices until there is a route, then tuck them away
function chips(){if(!M)return;const F=famRows(),el=$('chips'),x=el.scrollLeft,o=optsOpen==null?!S.picked&&!(S.from&&S.to):optsOpen;$('opts').hidden=!o;
  el.innerHTML=`<button class="chip" id="pref" aria-expanded="${o}">${sign('run',S.max)}${['','Green only','Up to blue','','Up to black','Anything'][S.max]}${S.mode=='easy'?', gentle':''}</button>`+F.map(r=>`<button class="chip" data-f="${esc(r.f.id)}">${famDot(r.f)}${esc(r.n)}</button>`).join('')+`<button class="chip" data-q="lunch">${ic(IC.food)}Lodges</button><button class="chip" data-q="base">${ic(IC.home)}Base areas</button><button class="chip" id="onmap">${ic(IC.tap)}Pick on map</button>`;
  el.scrollLeft=x;$('pref').onclick=()=>{optsOpen=!o;chips()};$('onmap').onclick=()=>{snap('peek');say('Tap where you want to go',30000)};
  el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{const f=fam.members.get(b.dataset.f);if(f)goTo(f)});el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>pick('to',b.dataset.q))}
// the climb and drop of the whole trip, coloured like the trail signs
function profile(){let x=0;const P=[];let lo=1e9,hi=-1e9;for(const s of steps){const k=s.k=='lift'?.35:1,p=[];s.nodes.forEach((n,i)=>{const a=M.nodes[n];if(i){const b=M.nodes[s.nodes[i-1]];x+=Math.hypot(a[0]-b[0],a[1]-b[1])*k}p.push([x,a[2]]);lo=Math.min(lo,a[2]);hi=Math.max(hi,a[2])});P.push([s,p])}
  const X=v=>(v/(x||1)*400).toFixed(1),Y=v=>(56-(v-lo)/Math.max(60,hi-lo)*50).toFixed(1);
  return`<svg id="prof" viewBox="0 0 400 62" preserveAspectRatio="none" aria-hidden="true">${P.map(([s,p])=>{const c=s.k=='lift'?'var(--lift)':['var(--soft)','var(--g)','var(--b)','var(--b)','var(--k)','var(--k)'][s.d],l=p.map(q=>X(q[0])+' '+Y(q[1])).join('L');return`<path d="M${X(p[0][0])} 62L${l}L${X(p.at(-1)[0])} 62z" fill="${c}" opacity=".2"/><path d="M${l}" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`}).join('')}</svg>`}
let shown=0;
function count(n){const el=$('mins'),a=shown;shown=n;if(calm||!a||a==n)return;const t0=performance.now(),go=()=>{if($('mins')!=el)return;const t=Math.min(1,(performance.now()-t0)/450),k=1-(1-t)**3;el.textContent=Math.round(a+(n-a)*k);if(t<1)requestAnimationFrame(go)};go()}
const act=(s,i)=>s.k=='lift'?`Ride ${s.name}`:s.k=='link'?'Cut across':i&&steps[i-1].k=='lift'?`Ski ${s.name}`:!i||s.dir=='straight'?(i?`Continue onto ${s.name}`:`Ski ${s.name}`):{'keep left':'Keep left onto','keep right':'Keep right onto',left:'Turn left onto',right:'Turn right onto','hard left':'Sharp left onto','hard right':'Sharp right onto'}[s.dir]+' '+s.name;
const off=(s,i)=>i&&steps[i-1].k=='lift'&&s.k!='lift'?({straight:'Go straight off the lift',left:'Left off the lift',right:'Right off the lift','keep left':'Bear left off the lift','keep right':'Bear right off the lift','hard left':'Double back left off the lift','hard right':'Double back right off the lift'}[s.dir]):'';
const meta=(s,i)=>s.k=='lift'?`${ft(s.dz).toLocaleString()} ft ${s.dz<0?'down':'up'}, ${mins(s.t)}`:[off(s,i),`${dist(s.l)}, head${i?'ing':''} ${s.way}`].filter(Boolean).join('. ')+(s.dz<-15?`, ${ft(s.dz).toLocaleString()} ft down`:'')+(s.h&&s.dz>5?`, ${ft(s.dz).toLocaleString()} ft up on foot`:'')+(s.u?'. Not listed in the resort report, so check it is open':'');
const LVN={1:'green',2:'blue',3:'double blue',4:'black',5:'double black'};
function warn(hard){
  let note='';if(shutDest(S.to))note=`${S.to.n} is marked closed. `;
  if(route.blocked)note+=`There is no open way there right now. This route needs ${route.blocked.join(', ')}, marked closed.`;
  else if(route.need)note+=`You can't get there on ${S.max==1?'green trails only':LVN[S.max]+' trails or easier'}. This route includes ${LVN[hard]}.`;
  return note}
// how far to believe the closures behind this route
const fromToday=()=>!!M.status&&new Date(M.status).toDateString()==new Date().toDateString();
const trust=()=>[famNote(),oldClosures()].filter(Boolean).join(' ');
const oldClosures=()=>!M.status&&M.note?M.note:!M.status?`No closures are loaded for ${M.name} and its routes have not been checked. Look at the trail map and signs before you follow this.`:fromToday()?'':`Closures are from ${new Date(M.status).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})}, not today. Check signs and the resort report first.`;
function drawResult(){
  const el=$('res');screen();$('hello').hidden=!!(S.from||S.to)||!canGps();
  if(!S.from||!S.to){el.innerHTML='';return}
  if(!route){el.innerHTML=`<p class="note">No mapped way from ${esc(S.from.n)} to ${esc(S.to.n)}. It may be hike-to terrain, or a link is missing from the map. Try a lift near it.</p>`;return}
  if(!steps.length){el.innerHTML='<p class="note">You are already there.</p>';return}
  const T=steps.reduce((a,s)=>a+s.t,0),D=steps.reduce((a,s)=>a+(s.k=='lift'?0:s.l),0),nl=steps.filter(s=>s.k=='lift').length,hard=Math.max(0,...steps.map(s=>s.d));
  const note=warn(hard),old=trust();
  el.innerHTML=(note?`<p class="note">${esc(note)}</p>`:'')+`<div id="sum"><div><strong>${T<60?'Under 1 min':`<span id="mins" style="all:unset">${Math.round(T/60)}</span> min`}</strong><span>${nl} lift${nl==1?'':'s'}, ${dist(D)} of skiing${hard?', hardest is '+LVN[hard]:''}</span></div></div>${route.blocked?'':'<button class="pri big1" id="go">Guide me</button>'}${old?`<p class="note">${esc(old)}</p>`:''}${profile()}<ol>`+
    steps.map((s,i)=>`<li><button class="st" data-i="${i}">${sign(s.k,s.d)}<span><b>${esc(act(s,i))}</b><small>${esc(meta(s,i))}</small></span></button></li>`).join('')+'</ol>';
  if($('mins'))count(Math.round(T/60));if($('go'))$('go').onclick=()=>guide(0);el.querySelectorAll('.st').forEach(b=>b.onclick=()=>{if(sheet=='full')snap('half');frame(steps[b.dataset.i].nodes,1.5)})}
// which of the two screens is up: planning or guiding
function screen(){const g=S.guide>=0;$('plan').hidden=g;$('guide').hidden=!g;$('turn').hidden=!g;document.body.classList.toggle('guiding',g);if(g!=screen.was){screen.was=g;snap('half')}else fit()}
function guide(i){
  const moved=S.guide!=i;S.guide=i;save();awake();const el=$('guide');if(i<0){hush();voice.key='';screen();drawRoute();if(steps.length)frame(steps.flatMap(s=>s.nodes));return}
  const s=steps[i],n=steps[i+1],w=[warn(Math.max(0,...steps.map(s=>s.d))),famNote()].filter(Boolean).join(' '),old=oldClosures();
  $('turn').innerHTML=`<div class="in1">${sign(s.k,s.d)}<div><h2>${esc(act(s,i))}</h2><p>${esc((!i&&S.from.lift?`Stay on ${S.from.lift} to the top. `:'')+meta(s,i))}</p></div>${canSpeak?`<button id="vo" aria-pressed="${!S.mute}" aria-label="Spoken directions">${ic(S.mute?IC.hush:IC.loud)}</button>`:''}</div>`+(w?`<p class="note">${esc(w)}</p>`:'');
  el.innerHTML=`<div id="bar" role="img" aria-label="Step ${i+1} of ${steps.length}">${steps.map((s,k)=>`<i class="${k<i?'was':k==i?'on':''}" style="flex:${Math.max(20,s.t)}"></i>`).join('')}</div>
  <div class="nx">${n?sign(n.k,n.d)+`<span>Then ${esc(act(n,i+1).replace(/^./,c=>c.toLowerCase()))}</span>`:sign('place')+`<span>Then you are at ${esc(S.to.n)}</span>`}</div>
  <div class="row"><button class="sec" id="gb">${i?'Back':'End'}</button><button class="pri big1" id="gn">${n?'Next step':'Finish'}</button></div>
  <div class="row"><button class="sec" id="gl2">I'm lost</button>${s.k=='link'?'':'<button class="sec" id="gc">It\'s closed</button>'}<button class="sec" id="ge">All steps</button></div>${old?`<p class="foot">${esc(old)}</p>`:''}`;
  screen();drawRoute();frame(s.nodes,1.45);$('scr').scrollTop=0;if(moved&&navigator.vibrate)navigator.vibrate(60);if($('vo'))$('vo').onclick=()=>{S.mute=!S.mute;save();if(S.mute)hush();guide(S.guide);if(!S.mute)speakStep(i,1)};speakStep(i);
  $('gb').onclick=()=>guide(i-1);$('gn').onclick=()=>{guide(n?i+1:-1);if(!n)speak(`You are at ${S.to.n}.`)};$('gl2').onclick=()=>pick('from');$('ge').onclick=()=>guide(-1);
  if($('gc'))$('gc').onclick=()=>{const v=S.over[S.id]=S.over[S.id]||{};if(s.k=='lift')v['l:'+s.name]=true;else for(const i of s.runs||[])if(M.runs[i].n==s.name)v['p:'+i]=true;drawRuns();
    const a=M.nodes[s.nodes[0]];S.from={k:'xy',n:describe(a[0],a[1]).n,xy:[a[0],a[1]]};S.guide=-1;plan(1);resume(1)}}

/* ---------- directions out loud ---------- */
// Phones only let a page speak after a tap on it, and iPhones fail silently otherwise. So watch whether a sentence
// really starts, and if it does not, ask for a tap and say it then.
const canSpeak='speechSynthesis'in self,voice={key:'',near:'',wait:'',u:null,fails:0};
function hush(){voice.wait='';clearTimeout(voice.t);if(canSpeak)speechSynthesis.cancel()}
function speak(t){
  if(!canSpeak||S.mute||!t)return;hush();const u=voice.u=new SpeechSynthesisUtterance(voice.said=Voice.tidy(t));u.lang='en-US'; // held in voice.u: Safari drops sentences nobody holds
  const done=()=>{if(voice.u==u){voice.fails=0;clearTimeout(voice.t);voice.wait=''}};u.onstart=done;
  const stuck=()=>{if(voice.u!=u||S.mute)return;if(++voice.fails>2){if(voice.fails==3)say('This browser is not speaking. Follow the steps on screen.',8000);return}voice.wait=t;say('Tap anywhere to hear directions',30000)};
  u.onerror=e=>{if(e.error=='not-allowed')stuck()};voice.t=setTimeout(stuck,2500);speechSynthesis.speak(u)}
document.addEventListener('click',()=>{if(voice.wait){const t=voice.wait;$('hint').hidden=true;if(gps)gps.hold=0;speak(t)}},true);
const loud=(s,i)=>s.k=='lift'?`ride ${Voice.lift(s.name)}`:act(s,i).replace(/^./,c=>c.toLowerCase());
const cap=t=>t.replace(/^./,c=>c.toUpperCase());
const turn=(s,i)=>{const o=off(s,i);return o?`${o}, then ${loud(s,i)}`:cap(loud(s,i))};
// the step you are on. force: say it even if it is the one said last
function speakStep(i,force){
  const s=steps[i],n=steps[i+1],key=s.k+s.name;if(!force&&key==voice.key)return;const first=!voice.key;voice.key=key;voice.near='';
  let t=voice.pre||'';voice.pre='';
  if(first){const T=steps.reduce((a,s)=>a+s.t,0);t+=`Going to ${S.to.n}, ${mins(T)}. ${warn(Math.max(0,...steps.map(s=>s.d)))} ${famNote()} ${!oldClosures()?'':M.status?'Closures may be out of date, so check the signs.':"Today's closures are not loaded here, so check the signs."} `}
  t+=!i&&S.from.lift?`Stay on ${Voice.lift(S.from.lift)} to the top. Then ${loud(s,i)}.`:turn(s,i)+(s.k=='lift'?'.':`, for ${dist(s.l)}.`);
  if(s.u)t+=' It is not in the resort report, so check it is open.';
  if(s.k!='lift'&&s.l<260){voice.near=key;t+=n?` Then ${cap(turn(n,i+1)).replace(/^./,c=>c.toLowerCase())}.`:` Then you are at ${S.to.n}.`}
  speak(t)}
// a heads-up before the next turn, once per step
function headsUp(xy){
  const i=S.guide,s=steps[i],n=steps[i+1];if(!s||!n||voice.near==s.k+s.name)return;const e=M.nodes[s.nodes.at(-1)],d=Math.hypot(e[0]-xy[0],e[1]-xy[1]);
  if(d>(s.k=='lift'?140:130)||s.k=='lift'&&!ride)return;voice.near=s.k+s.name;
  speak(s.k=='lift'?`Almost at the top. ${turn(n,i+1)}.`:`In about ${Math.max(100,Math.round(d*3.281/100)*100)} ft, ${turn(n,i+1).replace(/^./,c=>c.toLowerCase())}.`)}

/* ---------- "take me to ...", from a Siri Shortcut link ending in #to=place ---------- */
let wish=null; // {text, go: the place to guide to as soon as there is a position}
function wished(){const m=location.hash.match(/^#to=(.*)$/);if(!m)return false;let t=m[1];try{t=decodeURIComponent(t.replace(/\+/g,' '))}catch{}
  history.replaceState(null,'',location.pathname+location.search);t=t.trim().slice(0,120);if(!t)return false;ask(t);return true}
const spot=a=>a.k=='fam'?famSpot(a.f):a.k=='place'?{k:'place',v:a.n,n:a.n}:{k:a.k,v:a.n,n:(a.part?cap(a.part)+' of ':'')+a.n,...(a.part?{part:a.part}:{})};
function ask(text){
  if(S.guide>=0)guide(-1);const all=[...famRows(),...catalog()],r=Voice.match(text,all),kind=a=>a.k=='fam'?'Family, '+a.sub:a.sub+(a.part?', '+a.part:'');wish={text};
  dialog('Directions');const top=r.sure?r.list[0]:null,rest=r.sure?r.list.slice(1):r.list,row=a=>`<button class="it" data-i="${r.list.indexOf(a)}">${a.k=='fam'?famDot(a.f):sign(a.k,a.d)}<span>${esc((a.part?cap(a.part)+' of ':'')+a.n)}</span><small>${esc(kind(a))}</small></button>`;
  $('db').innerHTML='<div class="ask">'+(top?`<p class="foot">You asked for “${esc(text)}”</p><b class="to">${esc((top.part?cap(top.part)+' of ':'')+top.n)}</b><small>${esc(kind(top))} at ${esc(M.name)}</small><button class="pri big1 wide" id="ago">Start</button>`+(rest.length?'<h3>Or did you mean</h3>':''):`<p class="note">${rest.length?`Which one did you mean by “${esc(text)}”?`:`Nothing at ${esc(M.name)} sounds like “${esc(text)}”.`}</p>`)+rest.map(row).join('')+'<button class="sec wide" id="aother">Search for it</button>'+(top||!canGps()?'':'<button class="sec wide" id="awhere">I am on another mountain</button>')+'</div>';
  if($('ago'))$('ago').onclick=()=>set(top);if($('awhere'))$('awhere').onclick=()=>{wish.keep=1;$('dlg').close();speak('Finding you.');startGps()};
  $('aother').onclick=()=>{wish=null;pick('to')};$('db').querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>set(r.list[b.dataset.i]));return r}
function set(a){const t=spot(a);if(!t)return;$('dlg').close();wish={...wish,go:1};voice.key='';S.to=t;S.from=null;S.guide=-1;plan(1);
  if(canGps()){speak(`Finding you, then directions to ${t.n}.`);startGps()}else{wish=null;speak('Location is off. Choose where you are.');pick('from')}}
// a position has come in for a spoken request: start guiding, unless the person should look first
function grant(){if(!wish||!wish.go)return;wish=null;
  if(!route)return speak(`I can't find a way to ${S.to.n} from here. Look at the map.`);
  if(!steps.length)return speak(`You are already at ${S.to.n}.`);
  if(route.blocked)return speak(warn(0)+' Look at the map before you go.');
  if(route.need)return speak(warn(Math.max(0,...steps.map(s=>s.d)))+' Tap Guide me if that is all right.');
  guide(0)}

/* ---------- keep the screen on while guiding ---------- */
let lock=null;
async function awake(){const want=S.guide>=0&&document.visibilityState=='visible';
  if(!want){const l=lock;lock=null;if(l)l.release().catch(()=>{});return}
  if(lock||!navigator.wakeLock)return;lock={release:async()=>{}};
  try{const l=await navigator.wakeLock.request('screen');if(S.guide<0){lock=null;l.release();return}lock=l;l.addEventListener('release',()=>{if(lock==l)lock=null})}catch{lock=null}} // refused in low power mode
document.addEventListener('visibilitychange',()=>{awake();if(document.visibilityState=='visible')fam.wake()});

/* ---------- search ---------- */
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function near1(a,b){if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!=b[j-1]));p=c}return p[b.length]}
function score(q,n){if(!q)return 1;const N=norm(n);if(N==q)return 100;if(N.startsWith(q))return 80;let s=0;const W=N.split(' ');for(const t of q.split(' ')){let b=0;for(const w of W){if(w==t)b=Math.max(b,12);else if(w.startsWith(t))b=Math.max(b,10);else if(t.length>3&&near1(t,w)<=(t.length>6?2:1))b=Math.max(b,6)}if(!b)return 0;s+=b}return s/q.split(' ').length*4-W.length*.5}
const clean=q=>norm(q).replace(/^(please )?(how do i |i want to |i need to |can i )?(get |go |ski |head |take me |bring me |navigate )?(back )?(to |down to |up to )?(the )?/,'')||norm(q);
function catalog(){return[...M.places.map(p=>({k:'place',n:p.n,sub:'Place'})),...M.lifts.filter(l=>!/^(Unnamed|Surface) lift$/.test(l.n)).map(l=>({k:'lift',n:l.n,sub:opt.liftClosed(M.lifts.indexOf(l))?'Lift, closed':'Lift'})),...[...R.names].map(([n,ix])=>{const d=Math.max(...ix.map(i=>M.runs[i].d));return{k:'run',n,d,sub:LV[d]+(ix.every(opt.runClosed)?', closed':'')}}).sort((a,b)=>a.n.localeCompare(b.n))]}
function coords(t){
  const nums=[...t.matchAll(/([NSEW])?\s*(-?\d+(?:\.\d+)?)\s*[°º]?\s*(?:(\d+(?:\.\d+)?)\s*['′’])?\s*(?:(\d+(?:\.\d+)?)\s*(?:["″”]|''))?\s*([NSEW])?/gi)].filter(m=>m[2]);
  const pre=t.toUpperCase().match(/[NSEW]/g)||[];if(/^\s*[NSEW]/i.test(t))nums.forEach(m=>m[1]='');
  if(nums.length<2||!/\d{2}.*\d/.test(t))return null;const v=nums.slice(0,2).map(m=>{const x=Math.abs(+m[2])+(+m[3]||0)/60+(+m[4]||0)/3600,h=(/^\s*[NSEW]/i.test(t)?m[1]||pre.shift():m[5]||'').toUpperCase();return(m[2][0]=='-'||h=='S'||h=='W')?-x:x});
  let[a,o]=v;if(a<0&&o>0)[a,o]=[o,a];if(!(a>20&&a<75&&Math.abs(o)>50&&Math.abs(o)<170))return null;return[a,-Math.abs(o)]}
function toXY(lat,lon){const[zn,E0,N0]=M.utm,a=6378137,f=1/298.257223563,e2=f*(2-f),k=.9996,r=Math.PI/180,p=lat*r,l=(lon-(zn*6-183))*r,n=a/Math.sqrt(1-e2*Math.sin(p)**2),T=Math.tan(p)**2,ep=e2/(1-e2),C=ep*Math.cos(p)**2,A=l*Math.cos(p);
  const m=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-(35*e2**3/3072)*Math.sin(6*p));
  return[k*n*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120)+5e5-E0,k*(m+n*Math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720))-N0]}
const inside=([x,y])=>{const g=M.grid;return x>g.x0&&y>g.y0&&x<g.x0+g.w*g.cell&&y<g.y0+g.h*g.cell};
let onQ=null;
function dialog(t,ph){$('dt').textContent=t;$('q').hidden=!ph;$('q').value='';if(ph)$('q').placeholder=ph;$('db').scrollTop=0;onQ=null;if(!$('dlg').open)$('dlg').showModal();if(ph)$('q').focus()}
$('dx').onclick=()=>$('dlg').close();$('dlg').addEventListener('close',()=>{if(wish&&!wish.go&&$('dt').textContent=='Directions')setTimeout(()=>{if(!$('dlg').open&&wish&&!wish.go&&!wish.keep){wish=null;if(!gps)pickUp()}})});$('q').oninput=()=>onQ&&onQ();$('q').onkeydown=e=>{if(e.key=='Enter'){const b=$('db').querySelector('.it');if(b&&$('q').value){e.preventDefault();b.click()}}};
$('dlg').addEventListener('click',e=>{if(e.target==$('dlg'))$('dlg').close()});
function pick(w,q0=''){
  dialog(w=='from'?'Where are you?':'Where do you want to go?',w=='from'?'Nearest trail sign or lift':'Lodge, lift or trail');const all=[...(w=='to'?famRows():[]),...catalog()];let open=null;
  const done=p=>{$('dlg').close();if(w=='from'){stopGps();setFrom(p)}else{S.to=p;S.guide=-1;plan(1)}};
  onQ=()=>{
    const raw=$('q').value,ll=coords(raw),el=$('db');let q=clean(raw),L=all;
    if(ll){const xy=toXY(...ll),ok=inside(xy);el.innerHTML=ok?`<button class="it">${sign('place')}<span>Use this position<br><small>${esc(describe(...xy).n)}</small></span></button>`:`<p class="note">That position is not on ${esc(M.name)}.</p>`;if(ok)el.firstChild.onclick=()=>done({k:'xy',n:describe(...xy).n,xy});return}
    if(/^(lunch|food|eat|bathroom|restroom|lodge|restaurant)s?$/.test(q))L=all.filter(a=>a.k=='place'&&!/summit|station/i.test(a.n));
    else if(/^(base|bottom|home|village|car|parking)$/.test(q))L=all.filter(a=>a.k=='place'&&/base|village|center/i.test(a.n));
    else if(q)L=all.map(a=>[score(q,a.n)+(a.k=='fam'?5:a.k=='place'?3:a.k=='lift'?2:0),a]).filter(a=>a[0]>4).sort((a,b)=>b[0]-a[0]).slice(0,40).map(a=>a[1]);
    const row=(a,i)=>`<button class="it" data-i="${all.indexOf(a)}">${a.k=='fam'?famDot(a.f):sign(a.k,a.d)}<span>${esc(a.n)}</span><small>${esc(a.sub)}</small></button>`+(open==a?`<div class="pt">${(a.k=='lift'?[['bottom','At the bottom'],['top','At the top']]:[['top','Top'],['mid','Middle'],['bottom','Bottom']]).map(([v,t])=>`<button class="${v=='top'&&a.k=='run'||v=='bottom'&&a.k=='lift'?'pri':'sec'}" data-p="${v}">${t}</button>`).join('')}</div>`:'');
    let h='';if(!q){h+=`<button class="it" id="bm">${sign('link')}<span>Tap it on the map</span></button>`;if(w=='from'&&canGps())h+=`<button class="it" id="bg">${sign('link')}<span>Follow my GPS</span></button>`;
      if(w=='from')h+=`<p class="foot">Know your coordinates? Paste them above. The iPhone Compass app shows them at the bottom of its screen.</p>`}
    if(q&&!L.length)h+=`<p class="note">Nothing here called “${esc(raw)}”. Check the spelling, or tap it on the map.</p>`;
    if(q)h+=L.map(row).join('');else for(const[k,t]of[['fam','Family'],['place','Places'],['lift','Lifts'],['run','Trails']]){const g=L.filter(a=>a.k==k);if(g.length)h+=`<h3>${t}</h3>`+g.map(row).join('')}
    el.innerHTML=h;
    if($('bm'))$('bm').onclick=()=>{$('dlg').close();snap('peek');say(w=='from'?'Tap where you are':'Tap where you want to go',30000)};
    if($('bg'))$('bg').onclick=()=>{$('dlg').close();startGps()};
    el.querySelectorAll('.it[data-i]').forEach(b=>b.onclick=()=>{const a=all[b.dataset.i];if(a.k=='fam'){const t=famSpot(a.f);if(t)done(t);return}if(a.k=='place')return done({k:'place',v:a.n,n:a.n});if(w=='to')return done({k:a.k,v:a.n,n:a.n});open=open==a?null:a;const y=el.scrollTop;onQ();el.scrollTop=y});
    el.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const p=b.dataset.p;done({k:open.k,v:open.n,part:p,n:(p=='mid'?'Middle':p=='top'?'Top':'Bottom')+' of '+open.n})})};
  if(q0)$('q').value=q0;onQ();if(q0)$('q').blur()}

/* ---------- live GPS, only where the browser hands a position to this page ---------- */
let gpsNo=false;const canGps=()=>!gpsNo&&'geolocation'in navigator&&self===top;
// metres from a point to a step, measured to the line between its nodes: a lift is one line half a mile long
function offBy(s,[x,y]){let b=1e9;for(let i=0;i<s.nodes.length;i++){const p=M.nodes[s.nodes[i]],q=M.nodes[s.nodes[Math.max(0,i-1)]],dx=p[0]-q[0],dy=p[1]-q[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-q[0])*dx+(y-q[1])*dy)/l)):0;b=Math.min(b,Math.hypot(q[0]+dx*t-x,q[1]+dy*t-y))}return b}
// One position watch serves both "follow me" (gps) and family sharing.
let watch=null,trail=[],ride=null;
function stopGps(){gps=null;sync()}
function sync(){$('me').setAttribute('aria-pressed',!!gps);const want=gps||fam.sharing;if(want&&watch==null&&canGps())watch=navigator.geolocation.watchPosition(onFix,onLost,{enableHighAccuracy:true,maximumAge:3000,timeout:20000});else if(!want&&watch!=null){navigator.geolocation.clearWatch(watch);watch=null}}
const say=(t,hold=0)=>{$('hint').textContent=t;$('hint').hidden=false;if(gps)gps.hold=Date.now()+hold};
// quiet: started by the page, not by a tap, so say nothing when there is nothing useful to say
function startGps(quiet){gps={last:0,quiet,hold:0,tried:gps&&gps.tried||{}};S.gps=true;save();if(!quiet)say('Finding you');
  if(watch!=null){navigator.geolocation.clearWatch(watch);watch=null}sync()} // a new watch reports straight away, even standing still
function onLost(e){ // a lost fix is normal in trees and on lifts, so keep watching; only a refusal ends it
  if(e.code==1){gpsNo=true;const q=!gps||gps.quiet;S.gps=false;stopGps();save();if(!q||fam.sharing){say('Location is turned off for this page. Tap where you are, or search a trail sign.');if(wish)speak('Location is turned off for this page. Tap where you are.');wish=null}}else if(gps&&!gps.quiet){say('GPS signal lost. Still looking.');if(S.guide>=0&&!gps.gone)speak('GPS signal lost. Still looking.');gps.gone=1}}
function onFix(p){
  const{latitude:la,longitude:lo,accuracy:ac}=p.coords,at=Date.now();if(!M)return;
  const xy=toXY(la,lo),inn=inside(xy);
  if(ac<=60){trail=trail.filter(t=>at-t.at<90000);trail.push({xy,at});ride=inn?riding(xy,at):null}
  const old=trail.find(t=>at-t.at<60000),mv=!!old&&Math.hypot(xy[0]-old.xy[0],xy[1]-old.xy[1])>40;
  if(ac<=200)fam.update({la:+la.toFixed(5),lo:+lo.toFixed(5),ac:Math.round(ac),at,ride:ride?ride.n:'',mv,to:S.to&&S.to.fam||''});
  if(!gps)return;
  if(ac>60){if(!gps.quiet||gps.on)say(`GPS is rough here, within ${ft(ac)} ft. Waiting for better, or tap where you are.`);return}
  if(!inn)return elsewhere(la,lo);
  gps.on=true;gps.gone=0;if(Date.now()>gps.hold)$('hint').hidden=true;follow(xy)}
// on another mountain than the one showing: open that one
async function elsewhere(la,lo){
  const m=MTNS.map(m=>[Math.hypot((m[3]-la)*111,(m[4]-lo)*111*Math.cos(la/57.3)),m]).sort((a,b)=>a[0]-b[0])[0];gps.on=false;
  if(m[0]<10&&m[1][0]!=S.id&&!gps.tried[m[1][0]]){const tried={...gps.tried,[m[1][0]]:1},q=gps.quiet;const w=wish;await load(m[1][0]);if(S.id==m[1][0]){gps={tried};startGps(q);if(w){const r=ask(w.text);if(r.sure)set(r.list[0]);else speak('Which one did you mean?')}}return}
  if(!gps.quiet&&!gps.told){gps.told=1;say(`You are not on ${M.name} right now.`,6000);if(wish){wish=null;speak(`You are not on ${M.name} right now, so I can't guide you from here.`)}}}
// Riding a lift: close to its line and moving steadily up it. Nobody skis uphill, so a run under the chairs does not count.
function riding(xy,at){
  const on=(l,[x,y])=>{const[a,b]=l.p.map(i=>M.nodes[i]),dx=b[0]-a[0],dy=b[1]-a[1],ln=Math.hypot(dx,dy)||1;return{u:((x-a[0])*dx+(y-a[1])*dy)/ln,o:Math.abs((x-a[0])*dy-(y-a[1])*dx)/ln,ln}};
  const last=trail.length>1?trail.at(-2).xy:null;
  if(ride&&last){const n=on(ride,xy),b=on(ride,last);if(n.o<35&&n.u>b.u-15&&n.u<n.ln-40)return ride}
  let best=null,bo=30;for(const l of M.lifts){const n=on(l,xy);if(n.o>=bo||n.u<40||n.u>n.ln-40)continue;
    const b=trail.find(t=>at-t.at>=8000&&at-t.at<45000&&(q=>q.o<30&&q.u>-20&&n.u-q.u>20&&(n.u-q.u)/((at-t.at)/1000)<9)(on(l,t.xy)));if(b){best=l;bo=n.o}}
  return best}
function follow(xy){
    S.from=ride?{k:'xy',n:'On '+ride.n,xy,lift:ride.n}:{k:'xy',n:describe(...xy).n,xy};
    const to=S.to&&S.to.fam&&fam.members.get(S.to.fam);
    if(S.guide>=0&&to&&!to.ride&&fam.age(to)<180){const q=famXY(to);if(q&&Math.hypot(q[0]-xy[0],q[1]-xy[1])<60){guide(-1);say(`${to.n} is right here, within about 200 ft.`,20000);speak(`${to.n} is right here, within about 200 ft.`);return}}
    // on the route: move to the step underfoot. Off it for real: plan again from here.
    // Look at this step and the next two first, so a later trail passing close by does not skip ahead.
    const g0=Math.max(0,S.guide);let b=1e9,k=g0;const scan=(a,z)=>{for(let i=a;i<z&&i<steps.length;i++){const d=offBy(steps[i],xy);if(d<b-15){b=d;k=i}}};scan(g0,g0+3);if(b>90)scan(g0+3,1e9);
    if(ride&&steps.length){const i=steps.findIndex((s,i)=>i>=g0&&s.k=='lift'&&s.name==ride.n);if(i>=0){k=i;b=0}else if(g0==0&&nodesOf(S.from)[0][0]==steps[0].nodes[0]){k=0;b=0}else b=1e9}
    if(S.guide>=0&&S.guide==steps.length-1&&steps.length&&!ride){const e=M.nodes[steps[S.guide].nodes.at(-1)];if(Math.hypot(e[0]-xy[0],e[1]-xy[1])<35){const n=S.to.n;guide(-1);const t=to?`This is where ${n} was ${ago(fam.age(to))}.`:`You are at ${n}.`;say(t,20000);speak(t);return}}
    gps.off=b>90?(gps.off||0)+1:0; // one stray fix is not a wrong turn
    const fresh=!gps.last&&S.guide<0;
    if(fresh||!steps.length&&S.guide<0||gps.off>1&&Date.now()-gps.last>8000){gps.last=Date.now();const g=S.guide>=0;S.guide=-1;plan(fresh);if(g){if(route&&route.blocked)speak(`Stop here. ${warn(0)} Look at the map.`);else if(!route)speak('I have lost the way. Stop and look at the map.');else if(steps.length&&steps[0].k+steps[0].name!=voice.key)voice.pre='New route. '}resume(g);if(fresh)grant()}else if(S.guide>=0&&k!=S.guide&&b<60)guide(k);else{$('from').lastElementChild.textContent=S.from.n;dirty=1}
    if(S.guide>=0)headsUp(xy)}
// pick the skier up when the page opens, if they have let it before
async function pickUp(){if(!canGps())return;let ok=S.gps;try{ok=(await navigator.permissions.query({name:'geolocation'})).state=='granted'||ok}catch{}if(ok&&!gps)startGps(true)}

/* ---------- family: see each other, and get directions to each other ---------- */
const FAM_COL=['#7a2fb5','#b34700','#00738a','#a3195b','#3f6212','#3b4cca'],DBURL=document.querySelector('meta[name=family-db]').content;
let chased=0;
const ago=a=>a<90?'just now':a<5400?Math.round(a/60)+' min ago':Math.round(a/3600)+' h ago';
const famCol=f=>FAM_COL[parseInt(f.id.slice(0,4),16)%FAM_COL.length]||FAM_COL[0],famDot=f=>`<span class="dot" style="background:${famCol(f)}" aria-hidden="true">${esc([...f.n][0]||'?')}</span>`;
function famXY(f){if(!M||f.la==null)return null;const q=toXY(f.la,f.lo);return inside(q)?q:null}
function famSpot(f){const xy=famXY(f);if(!xy)return null;const l=f.ride&&M.lifts.some(l=>l.n==f.ride)?f.ride:'';return{k:'xy',n:f.n,xy,fam:f.id,...(l?{lift:l}:{})}}
function famWhere(f){const q=famXY(f);if(!q)return`Not on ${M.name}`;return f.ride?'Riding '+f.ride:describe(...q).n}
const famRows=()=>[...fam.members.values()].filter(f=>famXY(f)).map(f=>({k:'fam',n:f.n,f,sub:ago(fam.age(f))}));
function famNote(){if(!S.to||!S.to.fam)return'';const f=fam.members.get(S.to.fam),n=S.to.n;if(!f)return!fam.live?`Waiting for ${n}'s latest location. This goes to the last place they were seen.`:`${n} has stopped sharing. This goes to the last place they were seen.`;const a=fam.age(f);
  if(a>180)return`${n}'s location is from ${ago(a)}. Call before you go.`;if(f.ride)return`${n} is riding ${f.ride}. This goes to the top of it.`;return f.mv?`${n} is moving. Directions change as they go, so agree on a place to meet.`:''}
// they moved: point the route at where they are now
function chase(){
  if(!M||!S.to||!S.to.fam)return;const f=fam.members.get(S.to.fam),t=f&&famSpot(f);if(!t)return;
  const far=Math.hypot(t.xy[0]-S.to.xy[0],t.xy[1]-S.to.xy[1]);if(far<60&&t.lift==S.to.lift||Date.now()-chased<15000)return;
  const g=S.guide>=0;if(g&&!(gps&&gps.on))return; // stepping by hand: do not throw away their place in the list
  chased=Date.now();S.to=t;S.guide=-1;plan(0);resume(g)}
const fam=new Family(DBURL,{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)},()=>{dirty=1;famBtn();sync();if(M&&S.guide<0)chips();chase();if($('dlg').open&&wish&&!wish.go&&$('dt').textContent=='Directions'&&!$('ago')&&famRows().length!=wish.fam){const n=famRows().length;ask(wish.text);wish.fam=n}if($('dlg').open&&$('dt').textContent=='Family'&&(fam.joined?!$('fn'):fam.ended&&!$('fn')))family()});
function goTo(f){const t=famSpot(f);if(!t)return;S.to=t;S.guide=-1;chased=Date.now();snap('half');plan(1);if(!gps)startGps()}
function famBtn(){const L=[...fam.members.values()].slice(0,3);$('famb').setAttribute('aria-label','Family');$('famb').innerHTML=L.length?L.map(famDot).join(''):ic(IC.people)+'Family'}
const invite=()=>`${location.origin}${location.pathname}#family=${fam.s.code}`;
// "Fri, Dec 25 to Wed, Dec 30"
const dayName=n=>new Date(Family.iso(n)+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}),span=d=>d.a==d.b?dayName(d.a):`${dayName(d.a)} to ${dayName(d.b)}`;
function newFamily(msg,name){
  dialog('New group');const t=Family.today(),lo=Family.iso(t),hi=n=>Family.iso(n+Family.MAX-1);
  $('db').innerHTML=(msg?`<p class="note">${esc(msg)}</p>`:'')+(fam.joined?'<p class="note">Starting a new group leaves the one you are in. Send everyone the new invite.</p>':'')+`<p>Pick the days you are skiing together. Sharing starts on the first day and ends by itself after the last.</p>
    <label>Your name<input class="in" id="fn" maxlength="20" autocomplete="given-name" value="${esc(name||fam.s&&fam.s.name||'')}"></label><label>First day<input class="in" type="date" id="fa" min="${lo}" value="${lo}"></label><label>Last day<input class="in" type="date" id="fb" min="${lo}" max="${hi(t)}" value="${Family.iso(t+5)}"></label>
    <button class="pri wide" id="fnew">Create group</button><button class="sec wide" id="fback">Back</button><p class="foot">Up to ${Family.MAX} days. The dates are part of the code, so to change them you make a new group.</p>`;
  const A=$('fa'),B=$('fb');A.onchange=()=>{const a=Family.day(A.value);if(!isFinite(a))return;const len=Family.day(B.value)-Family.day(B.min);B.min=A.value;B.max=hi(a);if(!(Family.day(B.value)>=a&&Family.day(B.value)<a+Family.MAX))B.value=Family.iso(a+(len>=0&&len<Family.MAX?len:5))};
  $('fback').onclick=()=>family();
  $('fnew').onclick=async()=>{const n=$('fn').value.trim(),a=Family.day(A.value),b=Family.day(B.value),no=!n?'Type your name first, so they know who you are.':!isFinite(a)||!isFinite(b)?'Pick a first and a last day.':a<t?'The first day has already passed.':b<a?'The last day is before the first day.':'';
    if(no){newFamily(no,n);if(isFinite(a))$('fa').value=Family.iso(a);if(isFinite(b))$('fb').value=Family.iso(b);return}
    try{await fam.join(Family.newCode(a,b),n);if(fam.sharing){gpsNo=false;startGps()}family()}catch(x){newFamily(x.message,n)}}}
function family(msg,code=''){
  const y=$('dlg').open&&$('dt').textContent=='Family'?$('db').scrollTop:0;if(!$('dlg').open||$('dt').textContent!='Family')dialog('Family');const el=$('db'),note=msg?`<p class="note">${esc(msg)}</p>`:'';
  if(!fam.joined||code){
    const nm=fam.s?fam.s.name:'',d=code&&Family.dates(code),end=!code&&fam.ended;
    el.innerHTML=note+`${end?`<p class="note">Your group for ${span(end)} has ended. Nobody can see you through it any more.</p>`:''}<p>See each other on the map and get directions to each other. Only people with your family's code can see where you are.</p>${d?`<p><b>${span(d)}.</b> Sharing starts and ends by itself.</p>`:''}${code&&fam.joined?'<p class="note">You are already in a family group. Joining this one leaves it.</p>':''}
      <label>Your name<input class="in" id="fn" maxlength="20" autocomplete="given-name" value="${esc(nm)}"></label><label>${code?'Family code':'Family code, if someone sent you one'}<input class="in" id="fc" autocomplete="off" autocapitalize="characters" value="${esc(code)}"></label>
      <button class="pri wide" id="fj">Join and share my location</button>${code?'':'<button class="sec wide" id="fs">Start a new family group</button>'}
      <p class="foot">Your location is sent only while this page is open with the screen on. You can stop at any time.</p>`;
    const go=async c=>{const n=$('fn').value.trim();if(!n){family('Type your name first, so they know who you are.',code);return}try{await fam.join(c,n);if(fam.sharing){gpsNo=false;startGps()}family()}catch(x){const v=$('fc').value;family(x.message,code);$('fn').value=n;$('fc').value=v}};
    $('fj').onclick=()=>go($('fc').value);if($('fs'))$('fs').onclick=()=>newFamily('',$('fn').value.trim());return}
  const D=Family.dates(fam.s.code),soon=fam.phase=='before';
  const L=[...fam.members.values()].sort((a,b)=>a.n.localeCompare(b.n)),me=S.from&&gps&&gps.on?xyOf(S.from):null;
  el.innerHTML=note+(D?`<p><b>${span(D)}</b><br>${soon?`Sharing starts by itself on ${dayName(D.a)}. Until then nobody sees where you are. Open the app that day so it can start.`:`Sharing ends by itself after ${dayName(D.b)}.`}</p>`:'')+(soon||fam.live?'':'<p class="note">No connection. These are the last places seen.</p>')+(fam.sharing&&fam.failed?'<p class="note">Your location is not getting through right now.</p>':fam.sharing&&!canGps()?'<p class="note">Location is turned off for this page, so your family cannot see you.</p>':'')+
    (L.length?L.map(f=>{const q=famXY(f);return`<div class="mem">${famDot(f)}<div><b>${esc(f.n)}</b><small>${esc([famWhere(f),me&&q?dist(Math.hypot(q[0]-me[0],q[1]-me[1]))+' away':'',ago(fam.age(f)),f.to==fam.s.me?'on the way to you':''].filter(Boolean).join(', '))}</small></div>${q?`<button class="pri" data-f="${esc(f.id)}">Go</button>`:'<span></span>'}</div>`}).join(''):soon?'':'<p>Nobody else yet. Send the invite to your family.</p>')+
    `<h3>Invite</h3><div class="code"${D?' style="font-size:min(20px,5.1vw)"':''}>${esc(fam.s.code)}</div><button class="pri wide" id="fi">Send invite</button>
    <p class="foot">Send it only to family: anyone with this code can see you all. If you use the Home Screen icon on an iPhone, open the app from the icon and type the code there.</p>
    <h3>You are ${esc(fam.s.name)}</h3>${soon?'':`<button class="sec wide" id="fh">${fam.sharing?'Stop sharing my location':'Share my location again'}</button>`}<button class="sec wide" id="fg">${D?'Change the dates':'Start a group with an end date'}</button><button class="sec wide" id="fl">Leave this group</button>
    <p class="foot">Your location is sent only while this page is open with the screen on. With the phone locked, they see your last place and how old it is.</p>`;
  el.scrollTop=y;
  el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{const f=fam.members.get(b.dataset.f),t=f&&famSpot(f);if(!t)return;$('dlg').close();goTo(f)});
  $('fi').onclick=async()=>{const text=`Join our family on the ski map${D?', '+span(D):''}. Code: ${fam.s.code}`;try{if(navigator.share)await navigator.share({title:'Slope guide',text,url:invite()});else{await navigator.clipboard.writeText(text+' '+invite());$('fi').textContent='Copied'}}catch(x){if(x.name!='AbortError')$('fi').textContent='Copy the code above'}};
  $('fg').onclick=()=>newFamily();
  if($('fh'))$('fh').onclick=async()=>{const on=!fam.sharing;const p=fam.share(on);sync();const ok=await p;family(!on&&ok===false?'Sharing has stopped, but there is no signal to remove your last place. It fades from the map after 2 hours.':'')};
  $('fl').onclick=async()=>{const ok=await fam.leave();sync();family(ok?'You left the group.':'You left, but there was no signal to remove your last place. It fades from the map after 2 hours.')}}
// an invite link, whether it opened the page or was tapped while the page was open
function invited(){if(!/family=/.test(location.hash))return;const c=Family.clean(location.hash);history.replaceState(null,'',location.pathname+location.search);
  if(c&&Family.when(c)=='over')family('That group has ended. Ask for a new invite.');else if(!c)family('That invite link is not complete. Ask for it again, or type the code.');else if(!(fam.joined&&fam.s.code==c))family('',c)}
function startFamily(){
  if(!DBURL)return;famBtn();$('famb').hidden=false;$('famb').onclick=()=>M&&family();
  if(fam.s){fam.open();sync()}invited();addEventListener('hashchange',invited);
  setInterval(()=>{if(fam.members.size){dirty=1;if($('dlg').open&&$('dt').textContent=='Family'&&fam.joined&&!$('fj'))family()}},20000)}

/* ---------- closures ---------- */
function closures(){
  dialog("What's closed",'Search lifts and trails');const all=catalog().filter(a=>a.k!='place');
  onQ=()=>{const q=clean($('q').value),L=q?all.filter(a=>score(q,a.n)>4):all;$('db').innerHTML=`<p class="foot">Tap to switch open or closed. Routes change right away.${M.status?'':' No status report is loaded for '+esc(M.name)+(M.note?', so only its longer closures are marked.':', so everything starts as open.')}</p>`+(Object.keys(S.over[S.id]||{}).length?'<button class="sec" id="rs">Undo my changes</button>':'')+
    L.map(a=>{const c=a.k=='lift'?opt.liftClosed(M.lifts.findIndex(l=>l.n==a.n)):R.names.get(a.n).every(opt.runClosed);return`<button class="it" data-n="${esc((a.k=='lift'?'l:':'r:')+a.n)}" aria-pressed="${c}">${sign(a.k,a.d)}<span>${esc(a.n)}</span><small>${c?'Closed':'Open'}</small></button>`}).join('');
    const redo=()=>{const y=$('db').scrollTop;onQ();$('db').scrollTop=y;drawRuns();plan()};
    if($('rs'))$('rs').onclick=()=>{delete S.over[S.id];redo()};
    $('db').querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{const v=S.over[S.id]=S.over[S.id]||{};v[b.dataset.n]=b.getAttribute('aria-pressed')!='true';for(const k in v)if(k[0]=='p'&&M.runs[k.slice(2)].n==b.dataset.n.slice(2))delete v[k];redo()})};
  onQ();$('q').blur()}

/* ---------- a day recorded in Slopes or any app that saves GPX ---------- */
function readGpx(txt){
  const x=new DOMParser().parseFromString(txt,'text/xml'),P=[...x.getElementsByTagNameNS('*','trkpt')].map(p=>({lat:+p.getAttribute('lat'),lon:+p.getAttribute('lon'),z:+(p.getElementsByTagNameNS('*','ele')[0]||{}).textContent,t:Date.parse((p.getElementsByTagNameNS('*','time')[0]||{}).textContent)})).filter(p=>isFinite(p.lat)&&isFinite(p.lon));
  if(P.length<10)throw Error('No track in that file. In Slopes, choose Export As, then GPX.');
  const c=P[P.length>>1],m=MTNS.map(m=>[Math.hypot((m[3]-c.lat)*111,(m[4]-c.lon)*111*Math.cos(c.lat/57.3)),m]).sort((a,b)=>a[0]-b[0])[0];if(m[0]>12)throw Error('That day was not at one of the mountains here.');return{P,id:m[1][0]}}
function analyse(P){
  const Q=P.map(p=>{const[x,y]=toXY(p.lat,p.lon);return{x,y,z:isFinite(p.z)?p.z:H(x,y),t:p.t}}).filter(p=>inside([p.x,p.y]));if(Q.length<10)throw Error('That track is off this map.');
  // vertical, ignoring wobbles under 8 m
  let down=0,ref=Q[0].z,L=0,top=0;for(const p of Q){if(p.z>ref+8||p.z<ref-8){if(p.z<ref)down+=ref-p.z;ref=p.z}}
  // lifts: at a lift's bottom, then at its top, without straying from its line
  const rides=[];let i=0;while(i<Q.length){let hit=null;for(const l of M.lifts){const[a,b]=l.p.map(n=>M.nodes[n]);if(Math.hypot(Q[i].x-a[0],Q[i].y-a[1])>70)continue;const ln=Math.hypot(b[0]-a[0],b[1]-a[1]);let j=i,best=0;for(;j<Q.length;j++){const px=Q[j].x-a[0],py=Q[j].y-a[1],u=(px*(b[0]-a[0])+py*(b[1]-a[1]))/ln,o=Math.abs(px*(b[1]-a[1])-py*(b[0]-a[0]))/ln;if(o>75||u<best-120)break;best=Math.max(best,u);if(u>ln-45){if(!hit||ln>hit.ln)hit={l,j,i,ln};break}}}
    if(hit){rides.push(hit);i=hit.j+1}else i++}
  const onLift=new Uint8Array(Q.length);rides.forEach(r=>onLift.fill(1,r.i,r.j+1));
  for(let k=1;k<Q.length;k++)if(!onLift[k])L+=Math.hypot(Q[k].x-Q[k-1].x,Q[k].y-Q[k-1].y);
  // top speed over at least 5 seconds, so one bad fix does not count
  for(let a=0,b=0;b<Q.length;b++){while(a+1<b&&Q[b].t-Q[a+1].t>=5000)a++;const s=(Q[b].t-Q[a].t)/1000;if(s>=5&&s<15&&!onLift[b]&&!onLift[a]){let d=0;for(let k=a+1;k<=b;k++)d+=Math.hypot(Q[k].x-Q[k-1].x,Q[k].y-Q[k-1].y,Q[k].z-Q[k-1].z);if(d/s<38)top=Math.max(top,d/s)}}
  const hits=new Map,cell=new Map;M.runs.forEach((r,ri)=>r.n&&r.p.forEach(n=>{const k=(M.nodes[n][0]/40|0)+','+(M.nodes[n][1]/40|0);if(!cell.has(k))cell.set(k,[]);cell.get(k).push([n,r.n])}));
  let last='';Q.forEach((p,k)=>{if(onLift[k])return;let b=25,nm='';for(let a=-1;a<2;a++)for(let c=-1;c<2;c++)for(const[n,r]of cell.get(((p.x/40|0)+a)+','+((p.y/40|0)+c))||[]){const d=Math.hypot(M.nodes[n][0]-p.x,M.nodes[n][1]-p.y);if(d<b){b=d;nm=r}}if(nm&&k){const q=Q[k-1];hits.set(nm,(hits.get(nm)||0)+Math.hypot(p.x-q.x,p.y-q.y))}});
  return{id:S.id,xy:Q.filter((_,k)=>k%Math.ceil(Q.length/4000)==0).map(p=>[p.x,p.y]),end:[Q.at(-1).x,Q.at(-1).y],down,L,top,rides:rides.map(r=>r.l.n),trails:[...hits].filter(h=>h[1]>150).sort((a,b)=>b[1]-a[1]).map(h=>h[0]),mins:isFinite(Q[0].t)?(Q.at(-1).t-Q[0].t)/6e4:0}}
function day(msg){
  dialog('My ski day');const t=track&&track.id==S.id?track:null;
  $('db').innerHTML=(msg?`<p class="note">${esc(msg)}</p>`:'')+(t?`<div class="num"><div><b>${ft(t.down).toLocaleString()} ft</b><span>vertical skied</span></div><div><b>${dist(t.L)}</b><span>on snow</span></div><div><b>${t.top?Math.round(t.top*2.237)+' mph':'No times'}</b><span>top speed, held 5 seconds</span></div><div><b>${t.rides.length}</b><span>lift rides${t.mins>1?' in '+(t.mins/60).toFixed(1)+' hours':''}</span></div></div>
    <button class="pri" id="te" style="width:100%">Start from where it ends</button><h3>Trails you skied (${t.trails.length})</h3><p style="margin:4px 0">${esc(t.trails.join(', ')||'None matched')}</p><h3>Lifts</h3><p style="margin:4px 0 16px">${esc(t.rides.join(', ')||'None matched')}</p>`:
    `<p>Bring in a day from the Slopes app and see it on the 3D map, with vertical, top speed, and which trails and lifts you hit.</p><p>In Slopes, open the day in your Logbook, tap the three dots, then Export As, then GPX. Save it to Files and choose it here. It stays on this phone.</p>`)+`<label class="file ${t?'sec':'pri'}">Choose a GPX file<input type="file" id="gf" accept=".gpx,application/gpx+xml,text/xml,application/xml,application/octet-stream"></label>`;
  if($('te'))$('te').onclick=()=>{$('dlg').close();setFrom({k:'xy',n:describe(...t.end).n,xy:t.end})};
  $('gf').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const g=readGpx(await f.text());if(g.id!=S.id)await load(g.id);track=analyse(g.P);drawTrack();whole();day()}catch(x){day(x.message)}}}

/* ---------- mountains ---------- */
function mountains(){dialog('Which mountain?','Search mountains');onQ=()=>{const q=norm($('q').value),L=MTNS.filter(m=>score(q,m[1]+' '+m[2])>0);$('db').innerHTML=(L.map(m=>`<button class="it" data-m="${m[0]}"><span>${esc(m[1])}</span><small>${esc(m[2])}</small></button>`).join('')||'<p class="note">Not loaded yet.</p>')+'<p class="foot">Eleven Ikon Pass mountains so far. Deer Valley is checked route by route, and Alta on its main routes. On the others, treat routes as a first draft.</p>';
  $('db').querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{$('dlg').close();load(b.dataset.m)})};onQ();$('q').blur()}
async function load(id,first){
  const no=++loadNo,w=$('wait');w.hidden=false;closePop();stopGps();trail=[];ride=null;
  try{
    const info=MTNS.find(m=>m[0]==id);$('mname').textContent=info[1];
    const res=await fetch(`data/${id}.json`);if(!res.ok)throw 0;let got=0,buf=[];const rd=res.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;buf.push(value);got+=value.length;w.textContent=`Loading ${info[1]}, ${Math.round(got/1024)} KB`}
    const m=JSON.parse(await new Blob(buf).text());w.textContent='Building the 3D mountain';
    const tex=await new Promise((ok,no)=>new THREE.TextureLoader().load(`data/${id}.jpg`,ok,undefined,no));if(no!=loadNo)return;
    const g=m.grid,b=atob(g.b64);g.z=new Float32Array(g.w*g.h);for(let i=0;i<g.z.length;i++)g.z[i]=(b.charCodeAt(i*2)|b.charCodeAt(i*2+1)<<8)/10+g.z0;g.b64=null;
    m.cx=g.x0+g.w*g.cell/2;m.cy=g.y0+g.h*g.cell/2;m.rp=[];m.lp=[];M=m;R=new Router(m);
    if(!first||S.id!=id){S.from=S.to=null;S.guide=-1}S.id=id;
    if(!valid(S.from))S.from=null;if(!valid(S.to))S.to=null;
    const day0=m.status&&new Date(m.status),same=fromToday(),at=day0&&day0.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Denver'}).toLowerCase();
    $('stat').innerHTML=m.status?`${same?'Closures are from today\'s':'<b>Closures are old:</b> from the '+day0.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}${same?'':' '}${same?' '+at:at} <a href="https://report.mtnfeed.com/deervalley.html" target="_blank" rel="noopener">Deer Valley report</a>.${m.note?' '+esc(m.note):''}`:M.note?esc(M.note):'No closures loaded here, so every lift and trail counts as open.';
    buildWorld(tex);w.hidden=true;const gi=S.guide;S.guide=-1;ren.setSize(mapEl.clientWidth,mapEl.clientHeight,false);
    const k=calm;whole();if(fly){cam.position.copy(fly.p1);ctl.target.copy(fly.q1);fly=null;ctl.update()}
    keep(id);plan(1);drawTrack();if(gi>=0&&gi<steps.length&&!route.blocked)guide(gi)
  }catch(e){console.error(e);if(no==loadNo){w.hidden=false;w.innerHTML='The mountain did not load. <button class="pri" id="again">Try again</button>';$('again').onclick=()=>load(id,first)}}}

/* ---------- offline: save the mountain you open, and say so only once it is really there ---------- */
const worker=navigator.serviceWorker?navigator.serviceWorker.register('sw.js'):Promise.reject();worker.catch(()=>{});
async function keep(id){const el=$('offl');el.textContent='Saving for offline use.';
  try{await worker;await navigator.serviceWorker.ready;const c=await caches.open('sg-data');for(const x of['json','jpg']){const u=new URL(`data/${id}.${x}`,location).href;if(!await c.match(u))await c.add(u)}
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});if(S.id==id)el.textContent='Saved for use without signal.'}catch{if(S.id==id)el.textContent='Not saved, so this needs signal.'}}

/* ---------- wiring ---------- */
// the panel: small, middle or tall. Drag the handle, or tap it.
let sheet='half';
const tall=()=>innerHeight-76,mid=()=>Math.min($('inn').offsetHeight+30,Math.round(innerHeight*(S.guide>=0?.6:.54))),low=()=>S.guide>=0?Math.min(mid(),Math.round($('gn').getBoundingClientRect().bottom-$('inn').getBoundingClientRect().top)+44):Math.min(mid(),Math.round($('ft').getBoundingClientRect().bottom-$('inn').getBoundingClientRect().top)+46);
function fit(){const h=wide.matches?0:sheet=='full'?tall():sheet=='peek'?low():mid(),head=wide.matches?64:S.guide>=0?$('turn').offsetTop+$('turn').offsetHeight:$('mtn').getBoundingClientRect().bottom,r=document.documentElement.style;
  r.setProperty('--sheet',h+'px');r.setProperty('--head',head+'px');r.setProperty('--say',(S.guide>=0?$('turn').offsetTop+$('turn').offsetHeight:head)+'px');const c=Math.min(h,innerHeight*.6),l=S.guide>=0&&wide.matches?$('turn').offsetTop+$('turn').offsetHeight:head;if(c!=cover||l!=lid){cover=c;lid=l;lens()}}
function snap(to){sheet=to;fit()}
{let y0=0,h0=0,t0=0,y1=0,on=false;const g=$('grab'),side=$('side');
  g.onpointerdown=e=>{on=true;g.setPointerCapture(e.pointerId);y0=y1=e.clientY;h0=side.offsetHeight;t0=performance.now();side.classList.add('drag')};
  g.onpointermove=e=>{if(!on)return;y1=e.clientY;document.documentElement.style.setProperty('--sheet',Math.max(90,Math.min(tall(),h0+y0-y1))+'px')};
  const end=()=>{if(!on)return;on=false;side.classList.remove('drag');const d=y0-y1,v=d/(performance.now()-t0),O=['peek','half','full'],H=[low(),mid(),tall()];
    if(Math.abs(d)<8)return snap(sheet=='half'?'full':'half'); // a tap
    let k=H.reduce((b,h,i)=>Math.abs(h-h0-d)<Math.abs(H[b]-h0-d)?i:b,0);if(Math.abs(v)>.45){const c=O.indexOf(sheet);k=Math.max(0,Math.min(2,c+Math.sign(v)))}snap(O[k])};
  g.onpointerup=end;g.onpointercancel=end;g.onkeydown=e=>{const k={ArrowUp:1,ArrowDown:-1}[e.key];if(k){e.preventDefault();const O=['peek','half','full'];snap(O[Math.max(0,Math.min(2,O.indexOf(sheet)+k))])}else if(e.key=='Enter'||e.key==' '){e.preventDefault();snap(sheet=='half'?'full':'half')}}}
const io=new ResizeObserver(()=>fit());io.observe($('inn'));io.observe($('turn'));addEventListener('resize',fit);
$('lvl').innerHTML=[[1,'Green'],[2,'Blue'],[4,'Black'],[5,'Any']].map(([v,t])=>`<button data-v="${v}" aria-label="${v==1?'Green only':v==5?'Any trail':'Up to '+t.toLowerCase()}">${sign('run',v)}${t}</button>`).join('');
$('hm').onclick=()=>M&&startGps();
const sunny=()=>document.documentElement.classList.toggle('sun',!!S.sun);
function siri(){dialog('Set up Siri');const link=`${location.origin}${location.pathname}#to=`;
  $('db').innerHTML=`<div class="ask"><p>Say “Hey Siri, slope directions”. Siri asks where to, then opens your route. Tap Start and it talks you there.</p><ol class="how"><li>Open Apple's <b>Shortcuts</b> app and tap <b>+</b>.</li><li>Add <b>Ask for Input</b>. Set the question to “Where to?”</li><li>Add <b>URL Encode</b>. It should encode the answer from step 2.</li><li>Add <b>Open URLs</b>. Paste the link below, then add the encoded text right after it, with no space.</li><li>Name it <b>Slope directions</b>.</li></ol><div class="code" style="font-size:16px;overflow-wrap:anywhere">${esc(link)}</div><button class="pri wide" id="scopy">Copy the link</button>
  <p class="note">Keep the screen on and this page open. It cannot guide you or speak with the phone locked.</p><p class="foot">Once it works, share the shortcut from the Shortcuts app so your family can add it. Siri opens the link in Safari, which keeps its own settings. To ask for a person by name, join your family there too.</p></div>`;
  $('scopy').onclick=async()=>{try{await navigator.clipboard.writeText(link);$('scopy').textContent='Copied'}catch{$('scopy').textContent='Press and hold the link to copy it'}}}
function menu(){dialog('Menu');const row=(id,i,t,s='')=>`<button class="it" id="${id}">${ic(IC[i])}<span>${t}</span><small>${s}</small></button>`;
  $('db').innerHTML=row('m1','chart','My ski day','Stats from Slopes')+row('m2','rope',"What's closed")+row('m3','home','Change mountain',esc(M.name))+(canSpeak?row('m5','loud','Spoken directions',S.mute?'Off':'On'):'')+row('m6','tap','Set up Siri')+row('m4','sun','Bright sun mode',S.sun?'On':'Off')+'<p class="foot">Bright sun mode uses black on white with stronger lines, for when the screen is hard to read.</p>';
  $('m1').onclick=()=>day();$('m2').onclick=closures;$('m3').onclick=mountains;if($('m5'))$('m5').onclick=()=>{S.mute=!S.mute;save();if(S.mute)hush();menu();if(!S.mute)speak('Spoken directions are on.')};$('m6').onclick=siri;$('m4').onclick=()=>{S.sun=!S.sun;save();sunny();menu()}}
$('mtn').onclick=mountains;$('me').onclick=()=>{if(!M)return;if(!canGps()){say('Location is turned off for this page. Allow it in your browser settings, then reload.');return}if(gps&&gps.on){const[x,y]=xyOf(S.from),q=V(x,y);flyTo(q,q.clone().add(cam.position.clone().sub(ctl.target).setLength(1800)))}else startGps()};$('menu').onclick=()=>M&&menu();$('from').onclick=()=>M&&pick('from');$('to').onclick=()=>M&&pick('to');$('cls').onclick=()=>M&&closures();
$('swap').onclick=()=>{[S.from,S.to]=[S.to,S.from];plan(1)};
$('lvl').onclick=e=>{const b=e.target.closest('button');if(b){S.max=+b.dataset.v;S.picked=true;plan(1)}};$('mode').onclick=e=>{const b=e.target.closest('button');if(b){S.mode=b.dataset.v;plan(1)}};
$('all').onclick=()=>M&&whole();$('tilt').onclick=()=>{if(!M)return;const t=$('tilt');t.textContent=t.textContent=='2D'?'3D':'2D';steps.length?frame((S.guide>=0?[steps[S.guide]]:steps).flatMap(s=>s.nodes)):whole()};
const zoom=k=>{const d=cam.position.clone().sub(ctl.target).multiplyScalar(k);if(d.length()>350&&d.length()<22000)flyTo(ctl.target.clone(),ctl.target.clone().add(d))};$('zin').onclick=()=>zoom(.6);$('zout').onclick=()=>zoom(1.6);
const start=()=>{Object.assign(S,store.get()||{});if(!MTNS.some(m=>m[0]==S.id))S.id='deer-valley';sunny();fit();
  if(!self.THREE||!THREE.MapControls){$('wait').textContent='The 3D part did not load. Check your signal and reload.';return}
  try{boot3d()}catch{$('wait').textContent='This browser cannot draw the 3D map.';return}{if(/^#to=/.test(location.hash))S.guide=-1}load(S.id,1).then(()=>{if(M){const w=wished();if(!w)pickUp();startFamily();addEventListener('hashchange',wished)}});if(document.fonts)document.fonts.ready.then(()=>{dirty=1})};
start();
self.__sg={S,fam,voice,ask,go(a,b){S.from={k:'place',v:a,n:a};S.to={k:'place',v:b,n:b};S.guide=-1;plan(1)},snap,get gps(){return gps},get ride(){return ride},get M(){return M},get steps(){return steps},get route(){return route},coords,toXY,analyse,readGpx,describe};
}
