// Live GPS check: walks a fake position along the planned route and expects the guide to follow.
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path'),root=process.argv[2];
const srv=http.createServer((q,r)=>{const f=root+(q.url=='/'?'/index.html':q.url);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg'}[path.extname(f)]});fs.createReadStream(f).pipe(r)}).listen(8124);
(async()=>{const b=await p.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
await b.defaultBrowserContext().overridePermissions('http://localhost:8124',['geolocation']);const g=await b.newPage();g.on('pageerror',e=>console.log('ERR',e.message));
if(process.env.LOCAL3){await g.setRequestInterception(true);g.on('request',r=>{const u=r.url();if(/three\.min/.test(u))return r.respond({body:fs.readFileSync('node_modules/three/build/three.min.js'),contentType:'text/javascript'});if(/OrbitControls/.test(u))return r.respond({body:fs.readFileSync('node_modules/three/examples/js/controls/OrbitControls.js'),contentType:'text/javascript'});if(/googleapis/.test(u))return r.abort();r.continue()})}
const W=ms=>new Promise(r=>setTimeout(r,ms));await g.setViewport({width:390,height:760});await g.goto('http://localhost:8124/');await g.waitForFunction(()=>document.getElementById('wait').hidden,{timeout:60000});
const inv=i=>g.evaluate(i=>{const n=__sg.M.nodes[i];let a=40.61,o=-111.48;for(let k=0;k<9;k++){const p=__sg.toXY(a,o);a+=(n[1]-p[1])/111100;o+=(n[0]-p[0])/84500}return{latitude:a,longitude:o,accuracy:5}},i);
await g.evaluate(()=>__sg.go('Silver Lake Lodge','East Village base'));
const plan=await g.evaluate(()=>__sg.steps.map(s=>({n:s.name,ids:[s.nodes[0],s.nodes[s.nodes.length>>1]]})));
await g.setGeolocation(await inv(plan[0].ids[0]));await g.click('#from');await g.click('#bg');await W(800);await g.evaluate(()=>document.getElementById('go').click());let bad=0;
for(const[i,s]of plan.entries()){await g.setGeolocation(await inv(s.ids[1]));await W(600);const now=await g.evaluate(()=>__sg.steps[__sg.S.guide]?.name);const ok=now==s.n;bad+=!ok;console.log(ok?'ok  ':'MISS','at',s.n,'| guide shows',now)}
await W(8500);const stray=await g.evaluate(()=>{const M=__sg.M;return M.runs.find(r=>r.n=='Success').p[20]});await g.setGeolocation(await inv(stray));await W(1500);console.log('strayed to Success | new route:',await g.evaluate(()=>__sg.steps.map(s=>s.name||'cut').join(' > ')));
console.log(bad?bad+' misses':'GPS follow passed');await b.close();srv.close();process.exit(bad?1:0)})();
