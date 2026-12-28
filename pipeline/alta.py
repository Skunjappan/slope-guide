# Alta, built from the original public sources rather than a ready-made pack:
#   trails, lifts, lodges: OpenStreetMap (ODbL), ground: USGS 3DEP, tree cover: USFS/NLCD 2021.
# Writes pipeline/src/packs/alta in the layout build.py reads. Then: python3 pipeline/build.py alta
import json,os,re,math,urllib.request,urllib.parse
import numpy as np, cv2, tifffile
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from status_alta import RUNS,CLOSED,ALIAS,UNNAMED,HIKE,NOTE,JOINS
HERE=os.path.dirname(os.path.abspath(__file__)); D=HERE+'/src/alta'; P=HERE+'/src/packs/alta'
os.makedirs(D,exist_ok=True); os.makedirs(P+'/coarse',exist_ok=True)
X0,Y0,X1,Y1=443900,4489800,451400,4495200; OX,OY=447650,4492500      # UTM 12N box, and the local zero point
to=Transformer.from_crs(4326,26912,always_xy=True)
def get(name,url,data=None):
    f=f'{D}/{name}'
    if not os.path.exists(f):
        b=urllib.request.urlopen(urllib.request.Request(url,data,{'User-Agent':'slope-map-build'}),timeout=100).read(); open(f,'wb').write(b)
    return f
box='40.555,-111.665,40.612,-111.590'
q=f'[out:json][timeout:60];(way["piste:type"]({box});way["aerialway"]({box});nwr["name"]["tourism"]({box});nwr["name"]["amenity"]({box});nwr["name"]["building"]({box}););out body geom;'
osm=json.load(open(get('osm.json','https://overpass-api.de/api/interpreter',urllib.parse.urlencode({'data':q}).encode()),encoding='utf8'))['elements']
W,Hh=(X1-X0)//5,(Y1-Y0)//5
dem=tifffile.imread(get('dem.tif',f'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox={X0},{Y0},{X1},{Y1}&bboxSR=26912&imageSR=26912&size={W},{Hh}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image')).astype(np.float32)
alb=Transformer.from_crs(26912,5070,always_xy=True); c=[alb.transform(x,y) for x in(X0,X1) for y in(Y0,Y1)]
ax0,ax1,ay0,ay1=(round(f(p[i] for p in c)+s) for i,f,s in((0,min,-200),(0,max,200),(1,min,-200),(1,max,200)))
tcc=tifffile.TiffFile(get('canopy.tif',f'https://www.mrlc.gov/geoserver/mrlc_download/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=mrlc_download__nlcd_tcc_conus_2021_v2021-4&subset=X({ax0},{ax1})&subset=Y({ay0},{ay1})&format=image/geotiff'))
def z(x,y): return float(map_coordinates(dem,[[(Y1-OY-y)/5-.5],[(x+OX-X0)/5-.5]],order=1,mode='nearest')[0])
def pt(g): x,y=to.transform(g['lon'],g['lat']); x-=OX; y-=OY; return [round(x,1),round(y,1),round(z(x,y),1)]
# Alta's side of the ridges: Snowbird is west and south, Solitude north
AREA=np.array([[-111.6500,40.5925],[-111.6462,40.5860],[-111.6440,40.5815],[-111.6425,40.5775],[-111.6420,40.5735],[-111.6405,40.5665],[-111.6330,40.5672],[-111.6290,40.5664],[-111.6200,40.5655],[-111.5990,40.5655],[-111.5990,40.5800],[-111.6150,40.5925]],np.float32)
def ours(G): return cv2.pointPolygonTest(AREA,(float(np.mean([g['lon'] for g in G])),float(np.mean([g['lat'] for g in G]))),False)>=0
key=lambda s:re.sub(r'[^a-z0-9]','',s.lower())
off={key(n):(n,d,g) for n,d,g in RUNS}; ali={key(a):key(b) for a,b in ALIAS.items()}
runs=[];lifts=[];un=set();hit=set()
LV={1:'easy',2:'intermediate',4:'advanced'}
for e in osm:
    t=e.get('tags',{}); G=e.get('geometry')
    if e['type']!='way' or not G or not ours(G): continue
    if 'downhill' in t.get('piste:type',''):
        n=t.get('name') or t.get('piste:name') or ''; n='' if n in UNNAMED else n; k=ali.get(key(n),key(n)); o=off.get(k); d=t.get('piste:difficulty')
        if o: hit.add(k); d=d if d in('expert','extreme','freeride') and o[1]==4 else LV[o[1]]
        elif n: un.add(n)
        runs.append(dict(osmId=e['id'],name=n,difficulty=d,groomed=bool(o and o[2]),area=t.get('area')=='yes',pisteType=None,points=[pt(g) for g in G],unlisted=bool(n and not o),closed=n in CLOSED,hike=n in HIKE))
    elif t.get('aerialway') in('chair_lift','rope_tow','magic_carpet') and t.get('name'):
        L=dict(name=t['name'],type=t['aerialway'],stations=[pt(G[0]),pt(G[-1])])
        if L['name']=='Transfer Tow': L['back']='Transfer Tow back to Wildcat'
        lifts.append(L)
# unnamed tracks beside the rope tow between the two bases: everyone takes the tow, so directions should say so
a_,b_=[np.array(p[:2]) for l in lifts if l['name']=='Transfer Tow' for p in l['stations']]; ax=(b_-a_)/np.linalg.norm(b_-a_)
def beside(r): q=np.array([p[:2] for p in r['points']])-a_; return not r['name'] and np.linalg.norm(q[0]-q[-1])>150 and np.abs(q[:,0]*ax[1]-q[:,1]*ax[0]).max()<90
for r in runs: r['unlisted']=r['unlisted'] or bool(beside(r))   # the router avoids unlisted trails when it can
# short gaps in the map that people cross every day: from the end of one thing to the nearest point of the next
ends={r['name']:sorted((r['points'][0],r['points'][-1]),key=lambda p:-p[2]) for r in runs if r['name']}; ends.update({l['name']:sorted(l['stations'],key=lambda p:-p[2]) for l in lifts})
J=[]
for (a,e),b in JOINS:
    p=ends[a][e]; J.append([p,min((q for r in runs+[dict(name=l['name'],points=l['stations']) for l in lifts] if r['name']==b for q in r['points']),key=lambda q:math.dist(p[:2],q[:2]))])
print('joins',[(a,b,round(math.dist(x[:2],y[:2])),round(y[2]-x[2])) for ((a,_),b),(x,y) in zip(JOINS,J)])
print('in the map but not the resort list:',sorted(un)); print('in the resort list but not the map:',[v[0] for k,v in off.items() if k not in hit])
print('lifts',[(l['name'],[round(s[2]) for s in l['stations']]) for l in lifts])
B={}
for e in osm:
    n=e.get('tags',{}).get('name')
    if n and 'aerialway' not in e['tags'] and 'piste:type' not in e['tags']:
        b=e.get('bounds'); lo,la=((b['minlon']+b['maxlon'])/2,(b['minlat']+b['maxlat'])/2) if b else (e.get('lon'),e.get('lat'))
        if lo: B[n]=pt(dict(lon=lo,lat=la))
st={l['name']:sorted(l['stations'],key=lambda s:s[2]) for l in lifts}
PL=[[a,B[b]] for a,b in{'Alta Lodge':'Alta Lodge',"Goldminer's Daughter Lodge":"Goldminer's Daughter Lodge",'Rustler Lodge':'Rustler Lodge','Snowpine Lodge':'Snowpine Lodge',"Alf's Restaurant":"Alf's Restaurant",'Watson Shelter':'Watson Shelter','Albion Day Lodge':'Albion Grill'}.items() if b in B]
PL+=[['Wildcat base',st['Collins'][0]],['Albion base',st['Sunnyside'][0]],['Top of Collins',st['Collins'][1]],['Top of Sugarloaf',st['Sugarloaf'][1]],['Top of Supreme',st['Supreme'][1]],['Top of Wildcat',st['Wildcat'][1]]]
# terrain tiles: heights packed in red, green, blue at 10 m, first row of tiles south
res=10; S=128; nx,ny=math.ceil((X1-X0)/res/S),math.ceil((Y1-Y0)/res/S)
small=cv2.resize(dem,((X1-X0)//res,(Y1-Y0)//res),interpolation=cv2.INTER_AREA)[::-1]; big=np.pad(small,((0,ny*S-small.shape[0]),(0,nx*S-small.shape[1])),mode='edge')
for i in range(nx):
    for j in range(ny):
        v=big[j*S:(j+1)*S,i*S:(i+1)*S][::-1].astype(np.float64)+32768; r=v//256; g=v%256//1; b=(v%1)*256
        cv2.imwrite(f'{P}/coarse/{i}_{j}.png',cv2.cvtColor(np.stack([r,g,b],-1).astype(np.uint8),cv2.COLOR_RGB2BGR))
pg=tcc.pages[0]; tr=pg.tags.get('ModelTransformationTag'); sc=pg.tags.get('ModelPixelScaleTag'); a=tcc.asarray().astype(np.float32); a[a>100]=0
if sc: tp=pg.tags['ModelTiepointTag'].value; gx,gy,sx,sy=tp[3],tp[4],sc.value[0],sc.value[1]
elif tr: m=tr.value; gx,gy,sx,sy=m[3],m[7],m[0],-m[5]
else: gx,gy,sx,sy=ax0,ay1,(ax1-ax0)/a.shape[1],(ay1-ay0)/a.shape[0]
cx,cy=np.meshgrid(np.arange(X0+5,X1,10),np.arange(Y1-5,Y0,-10)); u,v=alb.transform(cx,cy)
can=map_coordinates(a,[(gy-v)/sy-.5,(u-gx)/sx-.5],order=1,mode='nearest'); cv2.imwrite(P+'/canopy.png',(can*2.55).clip(0,255).astype(np.uint8))
meta=dict(crs='EPSG:26912',origin=[OX,OY],bounds=dict(minX=X0-OX,maxX=X1-OX,minY=Y0-OY,maxY=Y1-OY),
  canopy=dict(minX=X0-OX,minY=Y0-OY,w=can.shape[1],h=can.shape[0],res=10),terrain=dict(coarse=dict(tileSize=S,tilesX=nx,tilesY=ny,res=res,minX=X0-OX,minY=Y0-OY)))
json.dump(meta,open(P+'/meta.json','w')); json.dump(dict(runs=runs,lifts=lifts,buildings=[],places=PL,note=NOTE,joins=J),open(P+'/features.json','w'))
print('runs',len(runs),'places',[p[0] for p in PL])
