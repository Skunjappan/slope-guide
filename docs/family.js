// Live family locations. No page code here, also loads in Node.
// The family code never leaves the phones: it makes both the room's address and the key. The database only holds scrambled text.
class Family{
  constructor(db,store,change,o={}){this.db=db.replace(/\/$/,'');this.store=store;this.change=change;this.ES=o.EventSource||globalThis.EventSource;this.members=new Map;this.live=false;this.skew=0;this.q=Promise.resolve();this.clock=o.clock||Date.now;this.ended=null;
    let s=null;try{s=JSON.parse(store.getItem('slope-family')||'null')}catch{}this.s=s&&Family.clean(s.code)&&s.me?s:null}
  static ABC='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  static sum(c){let n=7;for(const x of c)n=(n*5+Family.ABC.indexOf(x))%32;return Family.ABC[n]}
  // Days count from Jan 1, 2026, on the calendar where the phone is. A dated code carries its first day (3 letters) and length (1 letter).
  // Room and key come from the whole code, so changing the dates in it leads to a different, empty group.
  static MAX=32;static D0=Date.UTC(2026,0,1)/864e5;
  static today(t=Date.now()){const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5-Family.D0}
  static iso(n){return new Date((n+Family.D0)*864e5).toISOString().slice(0,10)}static day(s){return Date.parse(s+'T00:00:00Z')/864e5-Family.D0}
  static dates(code){const c=String(code).replace(/-/g,'');if(c.length!=20)return null;const i=k=>Family.ABC.indexOf(c[k]),a=i(15)*1024+i(16)*32+i(17);return{a,b:a+i(18)}}
  static when(code,t){const d=Family.dates(code),n=Family.today(t);return!d?'on':n<d.a?'before':n>d.b?'over':'on'}
  static newCode(a,b){let c=[...crypto.getRandomValues(new Uint8Array(15))].map(b=>Family.ABC[b&31]).join('');if(a!=null){if(!(a>=0&&a<32768&&b>=a&&b-a<Family.MAX))throw Error('Pick a last day within '+Family.MAX+' days of the first.');c+=Family.ABC[a>>10]+Family.ABC[a>>5&31]+Family.ABC[a&31]+Family.ABC[b-a]}return Family.show(c+Family.sum(c))}
  static show(c){return c.match(/.{4}/g).join('-')}
  // takes a code or a whole invite link; the last letter catches typing mistakes
  static clean(t){const c=String(t||'').replace(/^.*family=/s,'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');return(c.length==16||c.length==20)&&[...c].every(x=>Family.ABC.includes(x))&&Family.sum(c.slice(0,-1))==c.at(-1)?Family.show(c):null}
  get phase(){return this.s?Family.when(this.s.code,this.now()):''}
  get joined(){return!!this.s&&this.phase!='over'}get sharing(){return!!this.s&&this.s.share&&this.phase=='on'}
  save(){try{this.s?this.store.setItem('slope-family',JSON.stringify(this.s)):this.store.removeItem('slope-family')}catch{}}
  async join(code,name){const c=Family.clean(code);if(!c)throw Error('That code is not right. Check it, or paste the whole invite.');if(Family.when(c,this.now())=='over')throw Error('That group has ended. Ask for a new invite.');
    if(this.s)await this.leave();this.ended=null;
    this.s={code:c,name:String(name).trim().slice(0,20),me:[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join(''),share:true};this.save();await this.open()}
  async keys(){const E=new TextEncoder,raw=await crypto.subtle.importKey('raw',E.encode(this.s.code.replace(/-/g,'')),'HKDF',false,['deriveBits','deriveKey']),p=i=>({name:'HKDF',hash:'SHA-256',salt:E.encode('slope-guide-family'),info:E.encode(i)});
    this.room=[...new Uint8Array(await crypto.subtle.deriveBits(p('room'),raw,128))].map(b=>b.toString(16).padStart(2,'0')).join('');
    this.key=await crypto.subtle.deriveKey(p('key'),raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
  url(id){return`${this.db}/g/${this.room}${id?'/'+id:''}.json`}
  async open(){if(!this.s)return;const s=this.s;await this.keys();if(this.s!=s)return;clearInterval(this.tick);this.was='';this.tick=setInterval(()=>this.step(),5000);this.step()}
  // the calendar decides: nothing is sent or read before the first day, and after the last one this phone clears its place and forgets the code
  step(){const p=this.phase;if(!p)return;if(p=='over')return this.finish();if(p=='on'){if(this.was!='on'){this.was=p;this.listen();this.change()}this.send()}else this.was=p}
  async finish(){const s=this.s;if(!this.ended){this.ended=Family.dates(s.code);if(this.es)this.es.close();this.es=null;clearTimeout(this.again);s.share=false;this.save();this.members.clear();this.live=false;this.change()}
    if(this.closing)return;this.closing=true;const ok=await this.wipe();this.closing=false;if(!ok||this.s!=s)return; // no signal: the next step tries again
    clearInterval(this.tick);this.s=this.key=this.last=null;this.save();this.change()}
  listen(){clearTimeout(this.again);if(this.es)this.es.close();const es=this.es=new this.ES(this.url());
    const got=(e,patch)=>{let d;try{d=JSON.parse(e.data)}catch{return}if(!d)return;this.live=true;this.q=this.q.then(()=>es==this.es&&this.apply(d.path,d.data,patch)).catch(()=>{})};
    es.addEventListener('put',e=>got(e,false));es.addEventListener('patch',e=>got(e,true));
    const down=()=>{this.live=false;this.change();if(es==this.es&&es.readyState==2){clearTimeout(this.again);this.again=setTimeout(()=>es==this.es&&this.s&&this.listen(),10000)}};
    es.addEventListener('cancel',()=>{es.close();down()});es.onerror=down}
  async apply(path,data,patch){const id=path.split('/')[1];
    if(!id){if(!patch)for(const k of[...this.members.keys()])if(!data||!data[k])this.members.delete(k);for(const k in data||{})await this.take(k,data[k])}else if(path=='/'+id)await this.take(id,data);
    this.change()}
  async take(id,v){if(!this.s)return;if(!v){this.members.delete(id);return}
    if(id==this.s.me){if(this.sent&&typeof v.t=='number')this.skew=v.t-this.sent;return}
    if(typeof v.t!='number'||typeof v.c!='string')return;
    if(this.now()-v.t>864e5){fetch(this.url(id),{method:'DELETE'}).catch(()=>{});return} // a day old: clear it away
    try{const b=Uint8Array.from(atob(v.c),c=>c.charCodeAt(0)),d=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:new TextEncoder().encode(id)},this.key,b.slice(12))));
      if(!isFinite(d.la)||!isFinite(d.lo))return;this.members.set(id,{...d,id,n:String(d.n||'Someone').slice(0,20),t:v.t-(+d.ago||0)*1000})}catch{}}
  now(){return this.clock()+this.skew}
  age(f){return Math.max(0,(this.now()-f.t)/1000)}
  // the newest position from the page: {la,lo,ac,at, ...extras}. Sent when it changes enough, else every 45 s to show the phone is still there
  update(p){this.pos=p;this.send()}
  async send(force){const p=this.pos,l=this.last,now=Date.now();if(!this.sharing||!p||!this.key||this.busy)return;
    if(!force&&l){const far=Math.hypot((p.la-l.la)*111e3,(p.lo-l.lo)*111e3*Math.cos(p.la/57.3)),dt=now-this.sent;if(dt<(far>25||p.ride!=l.ride||p.to!=l.to?8000:45000))return}
    this.busy=true;const s=this.s;try{const{at,...x}=p,iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(s.me)},this.key,new TextEncoder().encode(JSON.stringify({...x,n:s.name,ago:Math.round((now-at)/1000)}))));
      const b=new Uint8Array(12+c.length);b.set(iv);b.set(c,12);if(this.s!=s||!s.share)return;this.sent=Date.now();
      const r=await fetch(this.url(s.me),{method:'PUT',body:JSON.stringify({c:btoa(String.fromCharCode(...b)),t:{'.sv':'timestamp'}}),signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw 0;this.last=p;this.failed=false;if(this.s!=s||!s.share)await fetch(this.url(s.me),{method:'DELETE'})}catch{this.failed=true}finally{this.busy=false}}
  async share(on){this.s.share=on;this.save();this.last=null;if(on)await this.send(true);else await this.wipe()}
  async wipe(){try{const r=await fetch(this.url(this.s.me),{method:'DELETE',signal:AbortSignal.timeout(12000)});return r.ok}catch{return false}}
  async leave(){clearInterval(this.tick);clearTimeout(this.again);if(this.es)this.es.close();this.es=null;this.s.share=false;const ok=await this.wipe();this.s=this.key=this.last=null;this.members.clear();this.live=false;this.save();this.change();return ok}
  wake(){if(this.s&&this.key){this.step();if(this.phase=='on'){this.listen();this.send(true)}}}
}
if(typeof module!='undefined')module.exports=Family;
