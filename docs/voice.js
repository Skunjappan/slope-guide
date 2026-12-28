// Words for the ear, and place names from the mouth. No page code here, also loads in Node.
const Voice={
  // how a step sounds: no abbreviations, no symbols a voice would stumble on
  tidy:t=>String(t).replace(/\bft\b/g,'feet').replace(/\bmi\b/g,'miles').replace(/\bmin\b/g,'minutes').replace(/\b1 minutes\b/g,'1 minute').replace(/°/g,' degree').replace(/\bBLVD\b/gi,'Boulevard').replace(/\bII\b/g,'2').replace(/\bGondola I\b/g,'Gondola 1').replace(/\s*&\s*/g,' and ').replace(/\//g,' or ').replace(/\s+/g,' ').replace(/ \./g,'.').trim(),
  lift:n=>/express|lift|gondola|tow|tram|griz/i.test(n)?n:`the ${n} lift`,
  // "hey siri, take me to the silver lake lodge please" -> every reading worth trying, longest first
  norm:s=>s.toLowerCase().normalize('NFD').replace(/&/g,' and ').replace(/[\u0300-\u036f'’.]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g,w=>['zero','one','two','three','four','five','six','seven','eight','nine','ten'].indexOf(w)).replace(/\bnumber (?=\d)/g,'no ').replace(/\bsaint\b/g,'st').trim(),
  readings(raw){
    const q=this.norm(raw),out=[q];
    const cut=q.replace(/^(hey siri |ok |okay |please )*(open |use )?(slope guide )?(and )?(can you |could you |please )*(tell me |show me |give me )?(how (do|can|would) (i|we) |how to |i want to |i need to |we want to |i would like to |id like to )?(get |go |ski |head |take me |bring me |take us |navigate |directions |the way |find )*(back |over |down |up )*(to |for )?(the )?/,'').replace(/( please| thanks| thank you| now| for me)+$/,'');
    out.push(cut||q);
    for(let i=q.indexOf(' to ');i>=0;i=q.indexOf(' to ',i+1))out.push(q.slice(i+4).replace(/^the /,'').replace(/( please| thanks| thank you| now)+$/,''));
    return out.filter(Boolean)},
  gap(a,b){let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!=b[j-1]));p=c}return p[b.length]},
  // 100 is the same name. Spaces are ignored because speech to text guesses at them ("wild cat")
  like(q,n){
    const a=q.replace(/ /g,''),b=n.replace(/ /g,'');if(!a||!b)return 0;if(a==b)return 100;
    const A=q.split(' '),B=n.split(' ');if(B.length>A.length&&a.length>3&&b.startsWith(a))return 88;
    const short=a.length<4?0:85*(1-this.gap(a,b)/Math.max(a.length,b.length)*1.4);
    const hit=A.filter(w=>B.includes(w)).length,words=hit?80*hit/A.length*(.55+.45*hit/B.length):0;
    return Math.max(short,words)},
  // list: [{k:'fam'|'place'|'lift'|'run', n}]. Returns the likely ones, best first, and whether the first is clear enough to offer alone
  match(raw,list){
    const best=new Map;
    this.readings(raw).forEach((r,ri)=>{const late=Math.max(0,ri-1)*6; // a name can hold a "to" itself: Road to Sultan
      const part=(r.match(/^(top|bottom|middle)( of)? /)||[])[1],lift=/\b(chair ?)?lift$|\bchair$/.test(r),run=/\b(run|trail|slope)$/.test(r);
      const bare=[r,r.replace(/^(top|bottom|middle)( of)? (the )?/,''),r.replace(/ (chair ?lift|lift|chair|run|trail|slope)$/,'')];bare.push(bare[1].replace(/ (chair ?lift|lift|chair|run|trail|slope)$/,''));
      list.forEach((it,i)=>{const N=this.norm(it.n).replace(/ ii$/,' 2').replace(/ i$/,' 1'),names=[N];if(it.k=='lift')names.push(N.replace(/ (express|lift)$/,''));if(it.k=='place')names.push(N.replace(/ (deer valley|inn|restaurant)$/,''));
        bare.forEach((q,j)=>{if(!q)return;for(const n of new Set(names)){let s=this.like(q,n);if(!s)continue;if(n!=N)s-=1;s-=late;if(part&&j%2)s-=5;
          if(lift)s+=it.k=='lift'?6:-14;if(run)s+=it.k=='run'?6:-14;const p=part&&j%2&&(it.k=='lift'||it.k=='run')?part:'';if(p=='middle'&&it.k=='lift')s-=20;
          const o=best.get(i);if(!o||s>o.s)best.set(i,{it,s,part:p})}})})});
    const L=[...best.values()].filter(x=>x.s>=46).sort((a,b)=>b.s-a.s),top=L[0];
    return{list:L.filter(x=>x.s>top.s-34).slice(0,6).map(x=>({...x.it,part:x.part})),sure:!!top&&top.s>=72&&!(L[1]&&top.s-L[1].s<4)}}
};
if(typeof module!='undefined')module.exports=Voice;
