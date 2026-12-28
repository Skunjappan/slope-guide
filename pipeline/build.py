import json,re,sys,base64,math,os
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
from status_dv import T,CLOSED,AS_OF,NOTE
HERE=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(HERE,'..','docs','data')
M=[('deer-valley','deer-valley','Deer Valley','Utah'),('snowbird','snowbird','Snowbird','Utah'),('aspen-snowmass','snowmass','Snowmass','Colorado'),
('copper-mountain','copper','Copper Mountain','Colorado'),('steamboat','steamboat','Steamboat','Colorado'),('jackson-hole-mountain','jackson-hole','Jackson Hole','Wyoming'),
('bigsky','big-sky','Big Sky','Montana'),('crystal-mountain','crystal','Crystal Mountain','Washington'),('killington','killington','Killington and Pico','Vermont'),
('mont-tremblant-resort-station-mont-tremblant','tremblant','Tremblant','Quebec'),('alta','alta','Alta','Utah')]
D={'novice':1,'easy':1,'intermediate':2,'advanced':4,'expert':5,'extreme':5,'freeride':5}
def pip(P,poly):
    return cv2.pointPolygonTest(np.array(poly,np.float32),(float(P[0]),float(P[1])),False)>=0
def one(slug,id,name,region):
    p=f'{HERE}/src/packs/{slug}'; meta=json.load(open(p+'/meta.json')); f=json.load(open(p+'/features.json'))
    dv=id=='deer-valley'
    runs=[r for r in f['runs'] if r.get('pisteType') in(None,'snow_park') and len(r['points'])>1]
    if dv:
        z=json.load(open(HERE+'/src/izzy-trail-data/resorts/deer-valley.json')); ids={int(o.split('/')[1]) for t in z['trails'] for o in t.get('osm_ids')or[]}
        hail={'Hill Yeah','Eclipse','Euclid','Roaring Lion','Conflict','Olympia'}
        core=[r for r in runs if r['osmId'] in ids or r['name'] in hail]
        tr=cKDTree(np.array([q[:2] for r in core for q in r['points']]))
        extra=[r for r in runs if not r['name'] and r not in core and min(tr.query([q[:2] for q in r['points']])[0])<40]
        print('  dv core',len(core),'unnamed kept',len(extra)); runs=core+extra
    lifts=[l for l in f['lifts'] if len(l['stations'])>=2]
    off={}
    if dv:
        for n,part,d,s in T: off.setdefault(n,[]).append((part,d,s))
    # nodes
    N=[];key={}
    def node(q):
        k=(round(q[0]),round(q[1]))
        if k not in key: key[k]=len(N); N.append([k[0],k[1],round(q[2],1)])
        return key[k]
    R=[]
    for r in runs:
        P=r['points']; nm=r['name'] or ''; d=D.get(r['difficulty'],0)
        if nm=='Mtn. Daisy': nm='Mountain Daisy'
        if r['area']:
            pts=sorted(P,key=lambda q:-q[2]); a,b=pts[0],pts[-1]; c=np.mean(np.array(P),0)
            P=[a,b]
        if P[0][2]<P[-1][2]-3: P=P[::-1]
        L=[node(P[0])]
        for a,b in zip(P,P[1:]):
            dist=math.dist(a[:2],b[:2]); k=max(1,math.ceil(dist/30))
            for i in range(1,k+1):
                t=i/k; n=node([a[j]+(b[j]-a[j])*t for j in range(3)])
                if n!=L[-1]: L.append(n)
        if len(L)<2: continue
        R.append(dict(n=nm,d=d,g=int(bool(r['groomed'])),p=L,**({'u':1} if r.get('unlisted') else {}),**({'c':1} if r.get('closed') else {}),**({'h':1} if r.get('hike') else {}),z=(N[L[0]][2]+N[L[-1]][2])/2))
    # official ratings and status
    zr={}
    for r in R:
        if r['n']: a=zr.setdefault(r['n'],[1e9,-1e9]); a[0]=min(a[0],min(N[i][2] for i in r['p'])); a[1]=max(a[1],max(N[i][2] for i in r['p']))
    if dv:
        R2=[]
        for r in R:
            n=r['n']; o=off.get(n) or off.get('Daly Chutes' if n.startswith('Daly Chute') else {'Lower Lily':'Lily'}.get(n,'~'))
            if not o:
                r['c']=0
                if n: r['u']=1
                R2.append(r); continue
            lo,hi=zr[n]; 
            def st(i):
                t=(N[i][2]-lo)/max(hi-lo,1)
                if len(o)==1:
                    _,d,s=o[0]; return d,int(s=='x' or (s=='u' and t<.5) or (s=='l' and t>.5))
                q=('Lower' if t<1/3 else 'Mid' if t<2/3 else 'Upper') if len(o)==3 else ('Lower' if t<.5 else 'Upper')
                for part,d,s in o:
                    if part==q: return d,int(s=='x')
                return o[0][1],0
            cur=None
            for a,b in zip(r['p'],r['p'][1:]):
                s=st(b)
                if cur and cur['k']==s: cur['p'].append(b)
                else:
                    cur=dict(n=n,g=r['g'],d=s[0],c=s[1],k=s,p=[a,b]); R2.append(cur)
        R=R2
        for r in R: r.pop('k',None)
    for r in R: r.pop('z',None)
    # connectors take the hardest... unknown rating: infer from steepness
    for r in R:
        if not r['d']:
            g=[]
            for a,b in zip(r['p'],r['p'][1:]):
                l=math.dist(N[a][:2],N[b][:2]); g.append((N[a][2]-N[b][2])/max(l,1))
            s=np.percentile(g,85); r['d']=1 if s<.2 else 2 if s<.33 else 4; r['e']=1
    A=np.array(N); run_of={}
    for i,r in enumerate(R):
        for n in r['p']: run_of.setdefault(n,set()).add(i)
    tree=cKDTree(A[:,:2]); links={}
    def add(a,b,both=False):
        if a==b: return
        links[(a,b)]=1
        if both: links[(b,a)]=1
    for a,b in tree.query_pairs(13):
        if run_of[a]&run_of[b]: continue
        if abs(A[a,2]-A[b,2])<3.5: add(a,b,True)
    def near(q,rad,lo,hi):
        best={}
        for n in tree.query_ball_point(q[:2],rad):
            dz=A[n,2]-q[2]
            if n in run_of and lo<=dz<=hi:
                dd=math.dist(q[:2],A[n,:2])
                for r in run_of[n]:
                    if r not in best or dd<best[r][0]: best[r]=(dd,n)
        return sorted(set(best.values()))
    for r_i,r in enumerate(R):
        for end,(lo,hi) in((r['p'][-1],(-14,2.5)),(r['p'][0],(-2.5,14))):
            c=[x for x in near(A[end],50,lo,hi) if r_i not in run_of[x[1]]][:4]
            for dd,n in c: add(*((end,n) if end==r['p'][-1] else (n,end)))
    L=[];nrun=len(N)
    st=[]
    seen={}
    for l in lifts:
        s=l['stations']; a,b=s[0],s[-1]
        if a[2]>b[2]: a,b=b,a
        nm=l['name'] or ('Surface lift' if l['type'] in('platter','t-bar','magic_carpet','rope_tow','drag_lift') else 'Unnamed lift')
        ia=len(N);N.append([round(a[0]),round(a[1]),round(a[2],1)]);ib=len(N);N.append([round(b[0]),round(b[1]),round(b[2],1)])
        for rad in(90,170,260):
            c=near(b,rad,-35 if rad<100 else -60,4)
            if c: break
        for dd,n in c[:10]: add(ib,n)
        for rad in(90,170,260):
            c=near(a,rad,-3,30 if rad<100 else 50)
            if c: break
        for dd,n in c[:14]: add(n,ia)
        # leaving a base: short skate to run nodes just below
        for dd,n in near(a,90,-15,1)[:5]: add(ia,n)
        o=dict(n=nm,t=l['type'],p=[ia,ib]); 
        if dv: o['c']=int(nm in CLOSED)
        L.append(o); st+=[ia,ib]
        if l.get('back'): L.append(dict(o,n=l['back'],p=[ib,ia]))   # a tow that carries people both ways
    for i in st:
        for j in st:
            if i==j: continue
            d=math.dist(N[i][:2],N[j][:2]); dz=N[j][2]-N[i][2]
            if d<200 and -30<dz<12: add(i,j)
    if f.get('joins'):
        t3=cKDTree(np.array(N)[:,:2])
        for a,b in f['joins']: add(int(t3.query(a[:2])[1]),int(t3.query(b[:2])[1]),True)
    # places
    pl=[];used=set()
    allA=np.array(N); t2=cKDTree(allA[:,:2])
    rx=re.compile(r"lodge|restaurant|house\b|cabin|center|hut\b|grill|hyatt|montage|regis|hirsch|centre|refuge|chalet des|yurt|cafe|bar\b|flyer|koko|everett|corbet",re.I)
    bad=re.compile(r"condo|patrol|fire|pump|school|church|ruins|avalanche|town|flagstaff|employee|surgery|clubhouse|control|station church|amenity|ticket|homes|motor|powder run|snowshoe inn|legacy|shadow|community|barclay|burns|stein eriksen",re.I)
    for b in f['buildings']:
        n=b.get('name')
        if not n or not rx.search(n) or bad.search(n) or n in used: continue
        c=np.mean(np.array(b['points']),0); d,i=t2.query(c)
        if d>(230 if dv else 160): continue
        used.add(n); pl.append((d,n,c))
    if dv:
        def lb(n,e=0): return N[[l for l in L if l['n']==n][0]['p'][e]]
        pl+= [(0,'Snow Park base',lb('Carpenter Express')),(0,'Silver Lake Village',lb('Sterling Express')),(0,'East Village base',lb('Keetley Express')),
              (0,'Jordanelle Gondola base',lb('Jordanelle Express Gondola')),(0,'Empire base',lb('Empire Express')),(0,'Bald Mountain summit',lb('Sterling Express',1)),(0,'Flagstaff Mountain summit',lb('Quincy Express',1)),(0,'Park Peak summit',lb('Revelator Express',1)),(0,'Bald Eagle Mountain summit',lb('Carpenter Express',1)),(0,'Gondola mid station',lb('East Village Gondola I',1))]
    pl+=[(0,n,c) for n,c in f.get('places',[])]
    P=[]
    for d,n,c in sorted(pl,key=lambda x:x[0])[:34]:
        idx=[int(i) for dd,i in sorted(zip(*[x for x in t2.query(c[:2],8)])) if dd<max(d+60,90)]
        zc=N[idx[0]][2] if idx else 0
        idx+=[l['p'][0] for l in L if l['p'][0] not in idx and math.dist(N[l['p'][0]][:2],c[:2])<170 and abs(N[l['p'][0]][2]-zc)<12]
        P.append(dict(n=n,x=round(c[0]),y=round(c[1]),p=idx))
    # terrain
    t=meta['terrain']['coarse']; ts=t['tileSize']; H=np.zeros((t['tilesY']*ts,t['tilesX']*ts),np.float32)
    for tx in range(t['tilesX']):
        for ty in range(t['tilesY']):
            fn=f'{p}/coarse/{tx}_{ty}.png'
            if not os.path.exists(fn): continue
            im=cv2.cvtColor(cv2.imread(fn),cv2.COLOR_BGR2RGB).astype(np.float32); h=im[...,0]*256+im[...,1]+im[...,2]/256-32768
            H[ty*ts:(ty+1)*ts,tx*ts:(tx+1)*ts]=h[::-1]   # row 0 = south
    b=meta['bounds']; X=np.array(N); mg=450
    x0=max(b['minX']+8,X[:,0].min()-mg);x1=min(b['maxX']-8,X[:,0].max()+mg);y0=max(b['minY']+8,X[:,1].min()-mg);y1=min(b['maxY']-8,X[:,1].max()+mg)
    H[H<-1000]=np.nan
    if np.isnan(H).any(): H=np.where(np.isnan(H),np.nanmin(H[H>0]) if (H>0).any() else 0,H)
    def samp(xs,ys,A=H,r=t['res'],mx=t['minX'],my=t['minY']): return map_coordinates(A,[(ys-my)/r-.5,(xs-mx)/r-.5],order=1,mode='nearest')
    cell=max(22,math.sqrt((x1-x0)*(y1-y0)/125000)); W=int((x1-x0)/cell)+1;Hh=int((y1-y0)/cell)+1
    gx,gy=np.meshgrid(x0+np.arange(W)*cell,y0+np.arange(Hh)*cell); G=samp(gx,gy); zmin=float(np.floor(G.min()))
    g16=np.round((G-zmin)*10).clip(0,65535).astype('<u2')
    # baked texture: row0 = north
    TW=2048; s=(W-1)*cell/TW; TH=int((Hh-1)*cell/s)
    tx,ty=np.meshgrid(x0+(np.arange(TW)+.5)*s,y0+(Hh-1)*cell-(np.arange(TH)+.5)*s); Z=samp(tx,ty)
    dzy,dzx=np.gradient(Z,s); nx,ny,nz=-dzx*1.35,dzy*1.35,np.ones_like(Z); ln=np.sqrt(nx**2+ny**2+1)
    az,el=math.radians(315),math.radians(38); lx,ly,lz=math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)
    sh=((nx*lx+ny*ly+lz)/ln).clip(0,1)/lz; 
    can=cv2.imread(p+'/canopy.png',0); c=meta['canopy']; can=can.astype(np.float32)
    C=map_coordinates(can,[(c['minY']+c['h']*c['res']-ty)/c['res']-.5,(tx-c['minX'])/c['res']-.5],order=1,mode='nearest')/255
    rng=np.random.default_rng(3); nzv=cv2.GaussianBlur(rng.random(Z.shape,dtype=np.float32),(0,0),.9); nzv=(nzv-nzv.mean())/nzv.std()
    cor=np.zeros(Z.shape,np.uint8)
    for r in R:
        q=np.array([[(N[i][0]-x0)/s,(y0+(Hh-1)*cell-N[i][1])/s] for i in r['p']],np.float32); cv2.polylines(cor,[np.round(q*16).astype(np.int32)],False,255,max(2,int(24/s)),cv2.LINE_AA,4)
    cor=cv2.GaussianBlur(cor,(0,0),1.1).astype(np.float32)/255
    tree=((C*1.5+nzv*.16)-.42)*4; tree=tree.clip(0,1)*(1-cor)
    snow=np.array([250,251,253],np.float32); shc=np.array([128,158,196],np.float32); pine=np.array([58,92,82],np.float32); pd=np.array([26,50,52],np.float32)
    k=((sh-.35)/.85).clip(0,1)[...,None]; img=shc*(1-k)+snow*k; tr3=(pd*(1-k)+pine*k)*(1+nzv[...,None]*.10); img=img*(1-tree[...,None])+tr3*tree[...,None]
    cv2.imwrite(f'{OUT}/{id}.jpg',cv2.cvtColor(img.clip(0,255).astype(np.uint8),cv2.COLOR_RGB2BGR),[cv2.IMWRITE_JPEG_QUALITY,80])
    zone=int(meta['crs'][-2:]); o=dict(id=id,name=name,region=region,utm=[zone,*meta['origin']],grid=dict(x0=round(x0,2),y0=round(y0,2),cell=round(cell,4),w=W,h=Hh,z0=zmin,b64=base64.b64encode(g16.tobytes()).decode()),
      nodes=[[round(a),round(b_),round(c_)] for a,b_,c_ in N],runs=R,lifts=L,links=[list(k) for k in links],places=P,status=AS_OF if dv else None,**({'note':NOTE if dv else f['note']} if (NOTE if dv else f.get('note')) else {}))
    json.dump(o,open(f'{OUT}/{id}.json','w'),separators=(',',':'),ensure_ascii=False)
    print(id,'nodes',len(N),'runs',len(R),'named',len({r['n'] for r in R}),'lifts',len(L),'links',len(links),'grid',W,Hh,round(cell,1),os.path.getsize(f'{OUT}/{id}.json')//1000,'KB',os.path.getsize(f'{OUT}/{id}.jpg')//1000,'KB tex; places',[q['n'] for q in P])
for m in M:
    if len(sys.argv)<2 or m[1] in sys.argv[1:]: one(*m)
