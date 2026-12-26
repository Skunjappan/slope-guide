process.chdir(__dirname+'/..');
const R=require('../docs/router.js'),fs=require('fs');
const load=i=>JSON.parse(fs.readFileSync(`docs/data/${i}.json`));
for(const id of fs.readdirSync('docs/data').filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5))){
 const m=load(id),r=new R(m),open={max:5,mode:'fast',runClosed:()=>0,liftClosed:()=>0};
 let bad=[],n=0;const out=[];
 m.lifts.forEach((a,i)=>{let k=0;m.lifts.forEach((b,j)=>{if(i==j)return;n++;if(!r.find(new Map([[a.p[1],0]]),new Set([b.p[0]]),open))k++});out.push([a.n,k])});
 m.lifts.forEach((b,j)=>{let k=0;m.lifts.forEach((a,i)=>{if(i!=j&&!r.find(new Map([[a.p[1],0]]),new Set([b.p[0]]),open))k++});if(k>m.lifts.length*.3)bad.push('into '+b.n+':'+k)});
 const un=[...r.names.keys()].filter(t=>!m.lifts.some(l=>r.find(new Map([[l.p[1],0]]),new Set(r.trailNodes(t,'top')),open)));
 const stuck=[...r.names.keys()].filter(t=>!m.lifts.some(l=>r.find(new Map(r.trailNodes(t,'bottom').map(x=>[x,0])),new Set([l.p[0]]),open)));
 console.log(id,'lift pairs',n,'fail',out.reduce((s,x)=>s+x[1],0),'| from',out.filter(x=>x[1]>m.lifts.length*.3).map(x=>x.join(':')).join(', '),'|',bad.join(', '),'\n   trails no lift reaches',un.length,'/',r.names.size,un.slice(0,14).join('; '),'\n   trails that dead-end',stuck.length,stuck.slice(0,14).join('; '));
}
