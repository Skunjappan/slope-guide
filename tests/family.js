// Family sharing against a stand-in for the Firebase database that follows pipeline/family-rules.json.
//   node tests/family.js         checks privacy and syncing
//   node tests/family.js serve   the whole site on http://localhost:8090 with a made-up family skiing Deer Valley
//   REAL=1 node tests/family.js serve   the same site on the real database, with nobody made up
const http=require('http'),fs=require('fs'),path=require('path'),Family=require('../docs/family.js'),D=path.join(__dirname,'../docs');
const rooms={},subs=[],seen=[];let down=false;
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x'),h={'access-control-allow-origin':'*','access-control-allow-methods':'*'};
  if(!u.pathname.startsWith('/db/')){const f=D+(u.pathname=='/'?'/index.html':u.pathname);if(!fs.existsSync(f)||f.includes('..')){r.writeHead(404);return r.end()}let b=fs.readFileSync(f);if(f.endsWith('index.html'))if(!process.env.REAL)b=String(b).replace(/name="family-db" content="[^"]*"/,`name="family-db" content="http://localhost:${srv.address().port}/db"`);
    r.writeHead(200,{'cache-control':'no-cache','content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'}[path.extname(f)]||'text/plain'});return r.end(b)}
  if(q.method=='OPTIONS'){r.writeHead(200,h);return r.end()}
  if(down){return q.destroy()}
  const m=u.pathname.match(/^\/db\/g\/([^/]{32})(?:\/([^/]{16}))?\.json$/),no=()=>{r.writeHead(401,h);r.end('{"error":"Permission denied"}')};if(!m)return no();const[,g,id]=m,R=rooms[g]=rooms[g]||{};
  const tell=()=>subs.filter(s=>s.g==g).forEach(s=>s.r.write(`event: put\ndata: ${JSON.stringify({path:'/'+id,data:R[id]||null})}\n\n`));
  if(q.method=='GET'){if(id)return no();r.writeHead(200,{...h,'content-type':'text/event-stream'});r.write(`event: put\ndata: ${JSON.stringify({path:'/',data:Object.keys(R).length?R:null})}\n\n`);const s={g,r};subs.push(s);q.on('close',()=>subs.splice(subs.indexOf(s),1));return}
  if(!id)return no();if(q.method=='DELETE'){delete R[id];tell();r.writeHead(200,h);return r.end('null')}
  let b='';q.on('data',d=>b+=d).on('end',()=>{const v=JSON.parse(b);seen.push(g+id+b);if(typeof v.c!='string'||v.c.length>=800||v.t['.sv']!='timestamp'||Object.keys(v).length!=2)return no();R[id]={c:v.c,t:Date.now()};tell();r.writeHead(200,h);r.end(b)})});
// just enough of a browser's EventSource
class ES{constructor(u){this.L={};this.readyState=0;const go=()=>{this.q=http.get(u,r=>{this.readyState=1;let b='';r.on('data',d=>{b+=d;let i;while((i=b.indexOf('\n\n'))>=0){const[e,x]=b.slice(0,i).split('\n');b=b.slice(i+2);this.L[e.slice(7)]?.({data:x.slice(6)})}});r.on('close',re)}).on('error',re)};const re=()=>{if(this.readyState==2||this.w)return;this.readyState=0;this.onerror?.();this.w=setTimeout(()=>{this.w=0;go()},300)};go()}
  addEventListener(n,f){this.L[n]=f}close(){this.readyState=2;clearTimeout(this.w);this.q?.destroy()}}
const mem=()=>{const m={};return{getItem:k=>m[k]??null,setItem:(k,v)=>{m[k]=v},removeItem:k=>{delete m[k]}}},W=ms=>new Promise(r=>setTimeout(r,ms)),make=(st=mem())=>{const f=new Family(`http://localhost:${srv.address().port}/db`,st,()=>{},{EventSource:ES});f.st=st;return f};
const at=(la,lo,x={})=>({la,lo,ac:8,at:Date.now(),ride:'',mv:false,to:'',...x});
async function check(){let bad=0;const ok=(t,c)=>{bad+=!c;console.log(c?'ok  ':'FAIL',t)},code=Family.newCode();
  ok('codes survive messy typing',Family.clean(' '+code.toLowerCase().replace(/-/g,' ').replace(/0/g,'o').replace(/1/g,'l'))==code&&Family.clean('https://x.io/a/#family='+code)==code);
  let slip=0;for(let i=0;i<500;i++){const c=Family.newCode().replace(/-/g,''),k=i%15,x=Family.ABC[(Family.ABC.indexOf(c[k])+1+i%31)%32];if(x!=c[k]&&Family.clean(c.slice(0,k)+x+c.slice(k+1)))slip++}ok('one wrong letter is caught ('+slip+' of 500 slip by)',slip==0);
  const a=make(),b=make(),spy=make();await a.join(code,'Asha');await b.join(code,'Ben');await spy.join(Family.newCode(),'Spy');
  a.update(at(40.61234,-111.49876));b.update(at(40.62,-111.5,{ride:'Sterling Express'}));spy.update(at(40.6,-111.4));await W(500);
  const A=[...b.members.values()][0],B=[...a.members.values()][0];ok('they see each other',A?.n=='Asha'&&A.la==40.61234&&B?.n=='Ben'&&B.ride=='Sterling Express');ok('nobody sees themselves twice',a.members.size==1);
  ok('another code sees nobody',spy.members.size==0);const all=seen.join();ok('the database never gets a name, place or code',!/Asha|Ben|40\.6|111\.4|Sterling/.test(all)&&!all.includes(code)&&!all.includes(code.replace(/-/g,'')));
  const g=rooms[a.room];g['ffffffffffffffff']={c:g[a.s.me].c,t:Date.now()};b.listen();await W(300);ok('a copied entry cannot pose as someone else',b.members.size==1);delete g['ffffffffffffffff'];
  const n=seen.length;for(let i=0;i<20;i++)a.update(at(40.61234,-111.49876));await W(200);ok('standing still does not flood',seen.length==n);
  a.update(at(40.7,-111.6,{at:Date.now()-3e5}));a.last=null;a.sent=0;await a.send(true);await W(200);ok('an old fix is shown as old',Math.abs(b.age([...b.members.values()][0])-300)<5);
  down=true;subs.splice(0).forEach(s=>s.r.destroy());a.update(at(40.65,-111.51));await a.send(true);await W(200);ok('no signal: says so, keeps last place',a.failed&&!b.live&&b.members.size==1);
  down=false;await W(900);await a.send(true);await W(300);ok('signal back: catches up',!a.failed&&b.live&&[...b.members.values()][0].la==40.65);
  const a2=make(a.st);a2.s&&await a2.open();await W(300);ok('still in the group after closing the app',a2.members.size==1&&a2.s.n==a.s.n);
  await a.share(false);await W(200);ok('stop sharing removes them',b.members.size==0&&!rooms[a.room][a.s.me]&&a.members.size==1);a.update(at(40.66,-111.5));await W(200);ok('and stays stopped',b.members.size==0);
  const r=a.room,me=b.s.me;await b.leave();ok('leaving removes them and the code',!rooms[r][me]&&!b.st.getItem('slope-family'));
  // groups with dates
  {const n=Family.today(),dc=Family.newCode(n,n+5),D=Family.dates(dc);ok('dates travel inside the code',dc.length==24&&D.a==n&&D.b==n+5&&Family.clean('x#family='+dc)==dc&&Family.dates(code)===null&&Family.day(Family.iso(n))==n);
  let dslip=0;for(let i=0;i<500;i++){const c=Family.newCode(n,n+i%32).replace(/-/g,''),k=i%19,x=Family.ABC[(Family.ABC.indexOf(c[k])+1+i%31)%32];if(x!=c[k]&&Family.clean(c.slice(0,k)+x+c.slice(k+1)))dslip++}ok('one wrong letter in a dated code is caught ('+dslip+')',dslip==0);
  let threw=0;for(const[a,b]of[[n,n-1],[n,n+32]])try{Family.newCode(a,b)}catch{threw++}ok('backwards and overlong dates are refused',threw==2);
  const longer=dc.replace(/-/g,'').slice(0,18)+Family.ABC[20],forged=Family.show(longer+Family.sum(longer)),k1=make(),k2=make();k1.s={code:dc};k2.s={code:forged};await k1.keys();await k2.keys();ok('stretching the dates leads to a different group',Family.clean(forged)&&k1.room!=k2.room);
  let day=n-2;const mid=()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+day-n);return+d},dated=st=>{const f=new Family(`http://localhost:${srv.address().port}/db`,st,()=>{},{EventSource:ES,clock:mid});f.st=st;return f},c1=dated(mem()),c2=dated(mem());
  const before=seen.length;await c1.join(dc,'Cy');await c2.join(dc,'Di');c1.update(at(40.61,-111.5));c2.update(at(40.62,-111.5));await W(300);ok('before the first day: in the group, nothing sent',c1.joined&&c1.phase=='before'&&!c1.sharing&&seen.length==before&&!c1.live);
  day=n;c1.step();c2.step();await W(500);ok('first day: starts by itself',c1.sharing&&c1.members.size==1&&c2.members.size==1);const room=rooms[c1.room];
  day=n+5;c1.step();ok('last day: still on',c1.joined&&c1.sharing);
  day=n+6;down=true;subs.splice(0).forEach(s=>s.r.destroy());c1.step();await W(200);ok('day after, no signal: stopped, keeps trying to clear',!c1.joined&&!c1.sharing&&c1.members.size==0&&!!c1.s&&!!room[c1.s.me]);
  const c1me=c1.s.me,sent=seen.length;down=false;c1.update(at(40.7,-111.5));c1.step();await W(300);ok('signal back: place cleared, code forgotten',!room[c1me]&&!c1.s&&!c1.st.getItem('slope-family')&&seen.length==sent&&c1.ended.b==n+5);
  const late=dated(c2.st),lme=c2.s.me;clearInterval(c2.tick);c2.es.close();await late.open();await W(300);ok('app opened after the trip: clears itself too',!room[lme]&&!late.s&&!!late.ended);
  let msg='';try{await c1.join(dc,'Cy')}catch(x){msg=x.message}ok('an ended code cannot be joined',/ended/.test(msg))}
  console.log(bad?bad+' failed':'family sharing passed');process.exit(bad?1:0)}
async function serve(){const Router=require('../docs/router.js'),m=JSON.parse(fs.readFileSync(D+'/data/deer-valley.json')),r=new Router(m);const inv=([x,y])=>{const[zn,E,N]=m.utm;let la=40.61,lo=-111.48;for(let k=0;k<15;k++){const p=xy(la,lo,zn,E,N);la+=(y-p[1])/111100;lo+=(x-p[0])/84500}return[la,lo]};
  const src=fs.readFileSync(D+'/app.js','utf8').match(/function toXY\([\s\S]*?-N0\]\}/)[0],xy=new Function('la','lo','zn','E','N','const M={utm:[zn,E,N]};'+src+';return toXY(la,lo)');
  const code=process.argv[3]||Family.newCode(),run=n=>m.runs.filter(r=>r.n==n).sort((a,b)=>b.p.length-a.p.length)[0].p,lift=m.lifts.find(l=>l.n=='Sultan Express').p.map(i=>m.nodes[i]);
  const mom=make(),dad=make(),kid=make();await mom.join(code,'Mom');await dad.join(code,'Dad');await kid.join(code,'Maya');const S=run('Success'),L=run('Birdseye');let t=0;
  const step=()=>{const[a,b]=inv(m.nodes[S[S.length>>1]]);mom.update(at(a,b));const u=(t%60)/60,[c,d]=inv([lift[0][0]+(lift[1][0]-lift[0][0])*u,lift[0][1]+(lift[1][1]-lift[0][1])*u]);dad.update(at(c,d,{ride:u>.05&&u<.95?'Sultan Express':'',mv:true}));const[e,f]=inv(m.nodes[L[t*3%L.length]]);if(t<1)kid.update(at(e,f,{at:Date.now()-6e5}));t++};step();setInterval(step,5000);console.log('http://localhost:8090/#family='+code)}
srv.listen(process.argv[2]=='serve'?8090:0,()=>process.argv[2]!='serve'?check():process.env.REAL?console.log('real database'):serve());
