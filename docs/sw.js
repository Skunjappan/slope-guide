// Offline copy. The site's own files are cached as one matching set; VERSION is stamped by `npm run stamp`.
const VERSION='4c56032745',SHELL='sg-shell-'+VERSION,DATA='sg-data';
const FILES=['./','router.js','family.js','voice.js','app.js','manifest.webmanifest','icon.png','vendor/three.min.js','vendor/OrbitControls.js','vendor/overpass-latin-400-normal.woff2','vendor/overpass-latin-600-normal.woff2','vendor/overpass-latin-800-normal.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('sg-shell-')&&k!=SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Mountain files hold closures, so prefer a fresh one, but never make a skier with one bar wait for it.
async function data(req){
  const c=await caches.open(DATA),old=await c.match(req.url);
  if(!old){const r=await fetch(req);if(r.ok)c.put(req.url,r.clone()).catch(()=>{});return r}
  const fresh=fetch(req,{cache:'no-cache'}).then(async r=>{if(!r.ok)throw 0;const b=await r.blob(),n=new Response(b,{headers:r.headers});await c.put(req.url,n.clone()).catch(()=>{});return n});
  fresh.catch(()=>{});
  return Promise.race([fresh.catch(()=>old),new Promise(ok=>setTimeout(()=>ok(old),4000))])}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;
  if(u.pathname.includes('/data/'))return e.respondWith(data(e.request));
  e.respondWith(caches.open(SHELL).then(async c=>await c.match(e.request.mode=='navigate'?'./':e.request,{ignoreSearch:true})||fetch(e.request)))});
