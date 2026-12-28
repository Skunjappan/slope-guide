// Route finding on a mountain's network of runs, lifts and short links. No page code here.
class Router{
  constructor(m){
    this.m=m;this.N=m.nodes;this.adj=this.N.map(()=>[]);
    const E=this.E=[],N=this.N,put=e=>{e.i=E.length;E.push(e);this.adj[e.a].push(e)};
    const len=(a,b)=>Math.hypot(N[a][0]-N[b][0],N[a][1]-N[b][1]);
    m.runs.forEach((r,ri)=>{
      let L=0;for(let i=1;i<r.p.length;i++)L+=len(r.p[i-1],r.p[i]);
      const drop=N[r.p[0]][2]-N[r.p.at(-1)][2],flat=!r.n&&L<130&&Math.abs(drop)<6||Math.abs(drop)<Math.min(8,L*.02);
      for(let i=1;i<r.p.length;i++){
        const a=r.p[i-1],b=r.p[i],l=len(a,b);
        put({a,b,k:'run',ri,l,dz:N[b][2]-N[a][2]});
        if(flat||r.h)put({a:b,b:a,k:'run',ri,l,dz:N[a][2]-N[b][2],back:1});
      }});
    m.lifts.forEach((f,li)=>{const[a,b]=f.p;put({a,b,k:'lift',li,l:Math.hypot(len(a,b),N[b][2]-N[a][2]),dz:N[b][2]-N[a][2]})});
    m.links.forEach(([a,b])=>put({a,b,k:'link',l:len(a,b),dz:N[b][2]-N[a][2]}));
    this.names=new Map();
    m.runs.forEach((r,i)=>{if(r.n){if(!this.names.has(r.n))this.names.set(r.n,[]);this.names.get(r.n).push(i)}});
  }
  // seconds of moving time
  secs(e){
    if(e.k=='lift'){const f=this.m.lifts[e.li],v=/gondola|cable|mixed/.test(f.t)?5.2:/express|high speed|bubble|six|8/i.test(f.n)?5:/chair/.test(f.t)?2.4:1.8;return e.l/v}
    const g=-e.dz/Math.max(e.l,1);
    if(e.k=='link')return e.l/(g>.05?3:1.1);
    if(e.back||g<-.01)return e.l/.9;
    return e.l/(g<.03?2.4:g<.07?4:this.m.runs[e.ri].d>3?4.5:6.5);
  }
  closed(e,o){return e.k=='run'?o.runClosed(e.ri):e.k=='lift'?o.liftClosed(e.li):false}
  cost(e,o){
    let c=this.secs(e);
    if(o.soft&&this.closed(e,o.soft))c=c*8+(e.k=='lift'?1500:60);
    if(e.k=='lift')return c+(this.m.lifts[e.li].t=='rope_tow'?30:240);
    if(e.k=='link')return c+4+Math.max(0,e.dz)*8;
    c+=Math.max(0,e.dz)*8;
    const d=this.m.runs[e.ri].d;
    if(o.mode=='easy')c*=[1,1,2.2,3.5,6,10][d];
    if(!this.m.runs[e.ri].n)c+=1;if(this.m.runs[e.ri].u)c*=2.5;
    return c;
  }
  // from: Map(node -> starting cost); to: Set(nodes)
  // searches over edges, not nodes, so that changing trail can cost something: fewer turns is easier to follow
  find(from,to,o){
    const E=this.E,D=new Float64Array(E.length).fill(Infinity),P=new Int32Array(E.length).fill(-1),H=[];
    const push=(d,v)=>{let i=H.length;H.push(0);while(i){const p=i-1>>1;if(H[p][0]<=d)break;H[i]=H[p];i=p}H[i]=[d,v]};
    const pop=()=>{const t=H[0],x=H.pop();if(H.length){let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[c][0]>=x[0])break;H[i]=H[c];i=c}H[i]=x}return t};
    const id=e=>e.k=='run'?this.m.runs[e.ri].n:e.k=='lift'?'lift':'';
    const ok=e=>!(e.k=='run'&&this.m.runs[e.ri].d>o.max)&&!this.closed(e,o);
    let best=null;for(const[v,d]of from)if(to.has(v)&&(!best||d<best.cost))best={path:[],cost:d,start:v,end:v};
    if(best&&best.cost<60)return best;
    for(const[v,d]of from)for(const e of this.adj[v])if(ok(e)){const c=d+this.cost(e,o);if(c<D[e.i]){D[e.i]=c;push(c,e.i)}}
    while(H.length){
      const[d,i]=pop();if(d>D[i])continue;const p=E[i];
      if(to.has(p.b)){const path=[];let x=i;while(x>=0){path.push(E[x]);x=P[x]}path.reverse();return{path,cost:d,start:path[0].a,end:p.b}}
      const pn=id(p);
      for(const e of this.adj[p.b]){
        if(e.b==p.a||!ok(e))continue;
        const n=id(e),c=d+this.cost(e,o)+(n!=pn&&n&&n!='lift'&&pn!='lift'?40:0);
        if(c<D[e.i]){D[e.i]=c;P[e.i]=i;push(c,e.i)}
      }}
    return best;
  }
  // best route, and if there is none, what stands in the way
  route(from,to,o){
    let r=this.find(from,to,o);if(r)return{...r,ok:1};
    for(let max=o.max+1;max<=5;max++){r=this.find(from,to,{...o,max});if(r)return{...r,ok:0,need:max}}
    const no={...o,soft:o,runClosed:()=>false,liftClosed:()=>false};
    for(const max of[o.max,5]){r=this.find(from,to,{...no,max});if(r){
      const c=new Set;for(const e of r.path)if(this.closed(e,o))c.add(e.k=='lift'?this.m.lifts[e.li].n:this.m.runs[e.ri].n||'a connector');
      return{...r,ok:0,blocked:[...c],need:max}}}
    return null;
  }
  // nodes near a point, with the cost of getting onto them
  near(x,y,z,rad=260){
    const out=new Map;let best=null,bd=1e9;
    this.N.forEach((n,i)=>{const d=Math.hypot(n[0]-x,n[1]-y);if(d<bd){bd=d;best=i}
      if(d<rad&&n[2]-z<Math.max(3,d*.03))out.set(i,d*(d<25?.3:2.2))});
    if(!out.size&&best!=null)out.set(best,bd);
    // keep only the closest few so the route starts where the person is
    const s=[...out].sort((a,b)=>a[1]-b[1]).slice(0,40);
    return{map:new Map(s),node:best,dist:bd};
  }
  trailNodes(name,part){
    const s=new Set;for(const i of this.names.get(name)||[])this.m.runs[i].p.forEach(n=>s.add(n));
    const a=[...s].sort((p,q)=>this.N[q][2]-this.N[p][2]);
    if(part=='top')return a.slice(0,Math.max(1,Math.ceil(a.length*.15)));
    if(part=='bottom')return a.slice(-Math.max(1,Math.ceil(a.length*.1)));
    const z=(this.N[a[0]][2]+this.N[a.at(-1)][2])/2;return a.sort((p,q)=>Math.abs(this.N[p][2]-z)-Math.abs(this.N[q][2]-z)).slice(0,2);
  }
  // edges -> spoken steps
  steps(path){
    const N=this.N,S=[];
    for(const e of path){
      const r=e.k=='run'?this.m.runs[e.ri]:null,k=e.k=='lift'?'lift':r&&r.n?'run':'link',id=k=='lift'?'l'+e.li:k=='run'?r.n:'~';
      let s=S.at(-1);
      if(!s||s.id!=id||k=='lift'){s={k,id,name:k=='lift'?this.m.lifts[e.li].n:k=='run'?r.n:'',d:0,l:0,dz:0,t:0,nodes:[e.a]};S.push(s)}
      s.nodes.push(e.b);s.l+=e.l;s.dz+=e.dz;s.t+=this.secs(e);if(r){s.d=Math.max(s.d,r.d);if(r.h)s.h=1;(s.runs=s.runs||new Set).add(e.ri);if(r.u)s.u=1}if(k=='lift')s.lt=this.m.lifts[e.li].t;
    }
    // fold short links and slivers of trails into the step they lead to
    const join=(a,b)=>{if(b.runs)a.runs=new Set([...(a.runs||[]),...b.runs]);a.nodes=a.nodes.concat(b.nodes.slice(1));a.l+=b.l;a.dz+=b.dz;a.t+=b.t};
    let O=[];
    for(let i=0;i<S.length;i++){
      const s=S[i],p=O.at(-1),nx=S[i+1];
      if(s.k!='lift'&&(s.k=='link'?s.l<220:s.l<45)&&(nx||p)){
        if(p&&nx&&nx.id==p.id&&p.k=='run'){join(p,s);join(p,nx);p.d=Math.max(p.d,nx.d,s.k=='run'?s.d:0);i++;continue}
        if(nx&&nx.k=='run'){nx.nodes=s.nodes.concat(nx.nodes.slice(1));nx.l+=s.l;nx.dz+=s.dz;nx.t+=s.t;nx.d=Math.max(nx.d,s.d);continue}
        if(p&&p.k!='lift'){join(p,s);p.d=Math.max(p.d,s.d);continue}
        if(s.l<25&&nx){nx.pre=s.nodes;nx.t+=s.t;continue}
      }
      if(p&&p.id==s.id&&s.k!='lift'){join(p,s);p.d=Math.max(p.d,s.d);continue}
      O.push(s);
    }
    const head=(ns,rev)=>{const L=rev?[...ns].reverse():ns;let l=0,a=N[L[0]],b=a;for(let i=1;i<L.length&&l<70;i++){l+=Math.hypot(N[L[i]][0]-b[0],N[L[i]][1]-b[1]);b=N[L[i]]}
      return rev?Math.atan2(a[0]-b[0],a[1]-b[1]):Math.atan2(b[0]-a[0],b[1]-a[1])};
    O=O.filter(s=>s.l>12);
    O.forEach((s,i)=>{const g=(head(s.nodes)*180/Math.PI+360)%360;s.way=['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(g/45)%8];if(!i)return;let t=(head(s.nodes)-head(O[i-1].nodes,1))*180/Math.PI;t=(t+540)%360-180;s.turn=t;
      const a=Math.abs(t);s.dir=a<22?'straight':a<60?(t>0?'keep right':'keep left'):a<140?(t>0?'right':'left'):(t>0?'hard right':'hard left')});
    return O;
  }
}
if(typeof module!='undefined')module.exports=Router;
