# Put the closures in status_dv.py into docs/data/deer-valley.json without a full rebuild.
# Same rules as build.py. Runs are only ever split, and new pieces go at the end, because
# phones remember "it's closed" marks by run number.
#   python3 pipeline/apply_status.py          write
#   python3 pipeline/apply_status.py --check  say how many stretches of trail would change
import json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from status_dv import T,CLOSED,AS_OF,NOTE
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','docs','data','deer-valley.json')
d=json.load(open(F,encoding='utf8')); N=d['nodes']; R=d['runs']
off={}
for n,part,dd,s in T: off.setdefault(n,[]).append((part,dd,s))
zr={}
for r in R:
    if r['n']:
        z=[N[i][2] for i in r['p']]; a=zr.setdefault(r['n'],[1e9,-1e9]); a[0]=min(a[0],*z); a[1]=max(a[1],*z)
def status(o,t):
    if len(o)==1:
        s=o[0][2]; return int(s=='x' or (s=='u' and t<.5) or (s=='l' and t>.5))
    q=('Lower' if t<1/3 else 'Mid' if t<2/3 else 'Upper') if len(o)==3 else ('Lower' if t<.5 else 'Upper')
    return next((int(s=='x') for part,_,s in o if part==q),0)
changed=0;edges=0;extra=[]
for r in R:
    n=r['n']; o=off.get(n) or off.get('Daly Chutes' if n.startswith('Daly Chute') else {'Lower Lily':'Lily'}.get(n,'~'))
    if not o: continue
    lo,hi=zr[n]; pieces=[]
    for a,b in zip(r['p'],r['p'][1:]):
        c=status(o,(N[b][2]-lo)/max(hi-lo,1)); edges+=1; changed+=c!=r['c']
        if pieces and pieces[-1][0]==c: pieces[-1][1].append(b)
        else: pieces.append((c,[a,b]))
    old=dict(r); r['c'],r['p']=pieces[0]
    extra+=[{**old,'c':c,'p':p} for c,p in pieces[1:]]
R+=extra
lifts=[l['n'] for l in d['lifts'] if l['c']!=int(l['n'] in CLOSED)]
for l in d['lifts']: l['c']=int(l['n'] in CLOSED)
missing=[n for n in CLOSED if n not in {l['n'] for l in d['lifts']}]
print(f'{changed} of {edges} stretches change, {len(extra)} runs split, lifts changing: {lifts}, unknown lifts: {missing}')
if '--check' not in sys.argv:
    d['status']=AS_OF; d.pop('note',None); d.update({'note':NOTE} if NOTE else {}); json.dump(d,open(F,'w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
