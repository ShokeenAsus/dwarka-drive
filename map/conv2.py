import sys; sys.path.insert(0,'/home/claude/osm')
from lib import *
import pickle,heapq,re,random
random.seed(5)
seg,N,H,rail,cross=pickle.load(open('/home/claude/osm/graph.pkl','rb'))
plen=lambda p:sum(math.dist(p[i-1],p[i]) for i in range(1,len(p)))
keep=lambda x,z:-4500<x<3500 and -3950<z<4250
def dp(p,e):
    if len(p)<3: return p
    a,b=p[0],p[-1];L=math.dist(a,b) or 1e-9;m=0;k=0
    for i in range(1,len(p)-1):
        q=p[i]; d=abs((b[0]-a[0])*(a[1]-q[1])-(a[0]-q[0])*(b[1]-a[1]))/L if L>1e-6 else math.dist(a,q)
        if d>m:m=d;k=i
    return dp(p[:k+1],e)[:-1]+dp(p[k:],e) if m>e else [a,b]
# drop small lanes outside Dwarka itself, and dust
seg2=[];H2=[];mp={}
for i,s in enumerate(seg):
    m=s['p'][len(s['p'])//2]
    if s['c']>=6 and (not keep(*m) or plen(s['p'])<6 and not s['br']): continue
    mp[i]=len(seg2);seg2.append(s);H2.append(H[i])
cross=[(mp[a],mp[b],x,z) for a,b,x,z in cross if a in mp and b in mp]; seg,H=seg2,H2
# ---- height field on a fine graph (12 m steps)
fp=[];fadj=[];nidx={}
def fn(a):
    if a not in nidx: nidx[a]=len(fp);fp.append(a);fadj.append([])
    return nidx[a]
fine=[]
for s in seg:
    p=s['p'];ids=[fn(p[0])]
    for i in range(1,len(p)):
        L=math.dist(p[i-1],p[i]);n=max(1,round(L/12)) if s['c']<=5 or s['br'] else 1
        for k in range(1,n):
            q=(p[i-1][0]+(p[i][0]-p[i-1][0])*k/n,p[i-1][1]+(p[i][1]-p[i-1][1])*k/n); fp.append(q);fadj.append([]);ids.append(len(fp)-1)
        ids.append(fn(p[i]))
    fine.append(ids);g=.048 if s['c']<=1 or s['c']==5 else .07
    for a,b in zip(ids,ids[1:]):
        L=math.dist(fp[a],fp[b]);fadj[a].append((b,L*g,L));fadj[b].append((a,L*g,L))
base=[0]*len(fp)
for ids,h in zip(fine,H):
    if h:
        for k in ids: base[k]=max(base[k],6.6)
def near(si,x,z): return min(fine[si],key=lambda k:(fp[k][0]-x)**2+(fp[k][1]-z)**2)
cr=[(near(a,x,z),near(b,x,z),a,b) for a,b,x,z in cross]
def field():
    h=[0]*len(fp);q=[]
    for i,v in enumerate(base):
        if v>0:h[i]=v;heapq.heappush(q,(-v,i))
    while q:
        v,i=heapq.heappop(q);v=-v
        if v<h[i]-1e-9: continue
        for j,d,_ in fadj[i]:
            if v-d>h[j]+1e-9 and v-d>0: h[j]=v-d;heapq.heappush(q,(-h[j],j))
    return h
for it in range(6):
    h=field();ch=0
    for u,l,a,b in cr:
        if a!=b and seg[a]['ly']>=(seg[b]['ly'] if seg[b]['br'] else 0):
            need=h[l]+6.4
            if need>base[u]+.1 and need<20:
                for k in fine[a]:
                    if math.dist(fp[k],fp[u])<26: base[k]=max(base[k],need)
                ch+=1
    print('pass',it,'raised points',sum(v>.3 for v in h),'max',round(max(h),1),'changes',ch)
    if not ch: break
h=field()
for _ in range(14):
    h=[h[i]*.5+.5*(sum(h[j]/max(L,3) for j,_,L in fadj[i])/sum(1/max(L,3) for *_,L in fadj[i])) if fadj[i] and h[i]>0 else h[i] for i in range(len(fp))]
h=[0 if v<.12 else v for v in h]
bad=[(round(fp[u][0]),round(fp[u][1]),round(h[u]-h[l],1)) for u,l,a,b in cr if a!=b and h[u]-h[l]<4.6]; print('low clearance',len(bad),bad[:14])
gr=max((abs(h[i]-h[j])/L,i) for i in range(len(fp)) for j,_,L in fadj[i] if L>4); print('steepest',round(gr[0],3),fp[gr[1]])
sg=collections.Counter(s['c'] for s,ids in zip(seg,fine) if max(h[k] for k in ids)>.5); print('raised by class',sg)
# ---- pack roads. node coords in 0.2 m
R=lambda v:round(v*5)
nn={};NN=[];ED=[];names=[''];ni={'':0}
def nm(s):
    s={'Mount Carmel':'Mount Carmel School'}.get(s,s)
    if s not in ni: ni[s]=len(names);names.append(s)
    return ni[s]
def nod(k):
    if k not in nn: nn[k]=len(NN);NN.append([R(fp[k][0]),R(fp[k][1]),round(h[k]*10)])
    return nn[k]
for s,ids in zip(seg,fine):
    up=max(h[k] for k in ids)>0
    if up: q=[(fp[k][0],fp[k][1],h[k]) for k in ids]
    else: q=[(a,b,0) for a,b in dp([fp[k] for k in ids],.35 if s['c']<6 else .8)]
    a,b=nod(ids[0]),nod(ids[-1]); f=(1 if s['one'] else 0)|(2 if s['rd'] else 0)|(4 if s['br'] and up else 0)|(8 if up else 0)
    mid=[];px,pz=NN[a][0],NN[a][1]
    for x,z,y in q[1:-1]:
        X,Z=R(x),R(z);mid+=[X-px,Z-pz]+([round(y*10)] if up else []);px,pz=X,Z
    ED.append([a,b,s['c'],f,s['l'],round((s['w'] or 0)*10),nm(s['n']),mid])
print('nodes',len(NN),'edges',len(ED))
# ---- buildings
ins2=lambda x,z:-4500<x<3500 and -3950<z<4250
def pip(P,x,z):
    r=False;j=len(P)-1
    for i in range(len(P)):
        if (P[i][1]>z)!=(P[j][1]>z) and x<(P[j][0]-P[i][0])*(z-P[i][1])/(P[j][1]-P[i][1])+P[i][0]: r=not r
        j=i
    return r
enc=[]
SOC=re.compile(r'apart|cghs|society|vihar|enclave|kunj|residenc|flats|pocket|dda|colony|towers?|heights|nagar|garden|homes?|quarters|niwas|sadan|awas|villa|block',re.I)
for e in E:
    t=e[1];n=t.get('name')
    if e[0][0]=='n' or not n or t.get('highway') or t.get('railway'): continue
    if t.get('building') and not t.get('amenity') in('school','hospital','college','university'): continue
    p=geo(e)
    if len(p)<5 or math.dist(p[0],p[-1])>25 : continue
    A=abs(par(p)); x,z=cen(p)
    if A<700 or A>900000 or not ins2(x,z): continue
    k='school' if t.get('amenity') in('school','college','university','kindergarten','prep_school') else 'hospital' if t.get('amenity') in('hospital','clinic') else 'park' if t.get('leisure') or t.get('landuse') in('grass','recreation_ground','forest') or re.search('park|garden|lake|ground|court',n,re.I) and not SOC.search(n.replace('Garden','')) else 'worship' if t.get('landuse')=='religious' or t.get('amenity')=='place_of_worship' else 'shop' if t.get('landuse') in('retail','commercial') or t.get('shop') else 'fuel' if t.get('amenity')=='fuel' else 'water' if t.get('natural')=='water' else 'other' if t.get('amenity') or t.get('office') or t.get('landuse') not in(None,'residential') or t.get('natural') or t.get('place') else 'home'
    enc.append(dict(n=n.strip(),k=k,p=dp(p[:-1] if p[0]==p[-1] else p,1),A=A,c=(x,z),t=t))
enc.sort(key=lambda q:q['A']);u=[]
for q in enc:
    if any(q['n'].lower()==r['n'].lower() and math.dist(q['c'],r['c'])<160 for r in u): continue
    u.append(q)
enc=u;print('named grounds',len(enc),collections.Counter(q['k'] for q in enc))
B=[]
for e in E:
    t=e[1]
    if not t.get('building') or e[0][0]=='n' or t['building'] in('train_station','roof','storage_tank','fuel_storage_tank','van') : continue
    p=geo(e)
    if len(p)<4: continue
    if p[0]==p[-1]: p=p[:-1]
    x,z=cen(p)
    if not ins2(x,z): continue
    q=dp(p+[p[0]],.45)[:-1]
    if len(q)<3: q=p
    A=par(q)
    if abs(A)<14: continue
    if A<0:q=q[::-1]
    B.append(dict(p=q,A=abs(A),c=(x,z),t=t,n=(t.get('name') or t.get('addr:housename') or '').strip()))
print('buildings',len(B),'corners',sum(len(b['p']) for b in B))
bg=collections.defaultdict(list)
for i,b in enumerate(B): bg[int(b['c'][0]//60),int(b['c'][1]//60)].append(i)
def nb(x,z,r):
    for i in range(int((x-r)//60),int((x+r)//60)+1):
        for j in range(int((z-r)//60),int((z+r)//60)+1): yield from bg.get((i,j),())
KN={'apartments':1,'residential':1,'house':0,'school':2,'college':2,'university':2,'kindergarten':2,'hospital':3,'commercial':4,'retail':5,'office':4,'hotel':4,'public':6,'hangar':7,'warehouse':7,'industrial':7,'service':8,'guardhouse':8,'shed':8,'garage':8,'temple':9}
for b in B:
    x,z=b['c'];t=b['t'];r=random.Random(round(x*7+z*13));s=next((q for q in enc if q['k']!='park' and pip(q['p'],x,z)),None);b['s']=s
    dens=sum(1 for i in nb(x,z,45) if math.dist(B[i]['c'],(x,z))<45); lv=num=None
    m=re.match(r'\d+',t.get('building:levels','')); lv=int(m.group()) if m else None; m=re.match(r'\d+(\.\d+)?',t.get('height','')); 
    if m and not lv: lv=max(1,round(float(m.group())/3.2))
    k=KN.get(t['building']); am=t.get('amenity'); nl=(b['n']+' '+(s['n'] if s else '')).lower()
    if am in('school','college','university'):k=2
    elif am in('hospital','clinic'):k=3
    elif am=='place_of_worship':k=9
    elif t.get('shop')=='mall' or re.search(r'\bmall\b|city centre|plaza',b['n'],re.I):k=5
    if k is None:
        if b['A']<36:k=8
        elif s and s['k']=='school':k=2
        elif s and s['k']=='hospital':k=3
        elif s and s['k']=='worship':k=9
        elif s and s['k']=='shop':k=5
        elif s and s['k']=='home':k=1
        elif b['A']<230 and dens>=9:k=0
        elif b['A']>2600:k=4
        else:k=1 if b['A']>150 else 0
    if not lv:
        if k==0:lv=r.choice([2,3,3,4,4])
        elif k==1:
            tall=re.search(r'cghs|society|apartment|residenc|heights|tower|kunj|enclave|vihar',nl); dda=re.search(r'dda|pocket|sfs|mig|lig|janta',nl)
            lv=r.choice([4,4,5]) if dda else r.choice([8,8,9,9,10]) if tall and b['A']>220 else r.choice([4,4,5]) if dens>7 else r.choice([5,7,8,8,9])
            if s and not dda: rr=random.Random(s['n']);lv=max(4,rr.choice([8,8,9,9,10,7])) if tall and b['A']>200 else lv
        else:lv={2:r.choice([3,4,4]),3:r.choice([4,5,6]),4:r.choice([4,5,6]),5:r.choice([2,3,3]),6:r.choice([2,3,4]),7:2,8:1,9:1}[k]
    b['k']=k;b['l']=max(1,min(lv,26))
for e in E:
    t=e[1];n=t.get('name');a=t.get('amenity')
    if e[0][0]!='n' or not n or a not in('school','college','hospital','university'): continue
    x,z=geo(e)[0]; c=[(0 if pip(B[i]['p'],x,z) else math.dist(B[i]['c'],(x,z)),i) for i in nb(x,z,40) if B[i]['A']>330 and not B[i]['n'] and math.dist(B[i]['c'],(x,z))<46]
    if not c: continue
    b=B[min(c)[1]]; n={'Mount Carmel':'Mount Carmel School'}.get(n,n); b['n']=n;b['k']=3 if a=='hospital' else 2;b['l']=max(4,min(b['l'],7)) if a=='hospital' else 4
    if b['s'] is None:
        p=b['p'];L,q=max((math.dist(p[i-1],p[i]),i) for i in range(len(p)));u=((p[q][0]-p[q-1][0])/L,(p[q][1]-p[q-1][1])/L)
        U=[v[0]*u[0]+v[1]*u[1] for v in p];V=[-v[0]*u[1]+v[1]*u[0] for v in p];m=13;c=[(min(U)-m,min(V)-m),(max(U)+m,min(V)-m),(max(U)+m,max(V)+m),(min(U)-m,max(V)+m)]
        g=dict(n=n,k='hospital' if a=='hospital' else 'school',p=[(v[0]*u[0]-v[1]*u[1],v[0]*u[1]+v[1]*u[0]) for v in c],A=(max(U)-min(U)+26)*(max(V)-min(V)+26),c=b['c'],t={});enc.append(g);b['s']=g
print('kinds',collections.Counter(b['k'] for b in B),'levels',collections.Counter(b['l'] for b in B).most_common(12))
# ---- road lookup for facing
rg=collections.defaultdict(list)
for s in seg:
    for i in range(1,len(s['p'])):
        a,b=s['p'][i-1],s['p'][i];n=int(math.dist(a,b)//50)+1
        for k in range(n+1): rg[int((a[0]+(b[0]-a[0])*k/n)//50),int((a[1]+(b[1]-a[1])*k/n)//50)].append((a,b,s))
def road(x,z,mx=9,big=False):
    best=(1e9,None,None)
    for i in range(int(x//50)-2,int(x//50)+3):
        for j in range(int(z//50)-2,int(z//50)+3):
            for a,b,s in rg.get((i,j),()):
                if s['c']>mx or (big and s['c']==8): continue
                dx,dz=b[0]-a[0],b[1]-a[1];L=dx*dx+dz*dz or 1e-9;t=max(0,min(1,((x-a[0])*dx+(z-a[1])*dz)/L));q=(a[0]+dx*t,a[1]+dz*t);d=math.dist(q,(x,z))
                if d<best[0]:best=(d,q,s)
    return best
# ---- sign boards: building names high up, shops at street level
SG=[];used=collections.defaultdict(int)
def wall(b,tx,tz):
    p=b['p'];o=[]
    for i in range(len(p)):
        a,c=p[i],p[(i+1)%len(p)];L=math.dist(a,c)
        if L<3: continue
        nx,nz=(c[1]-a[1])/L,-(c[0]-a[0])/L;mx,mz=(a[0]+c[0])/2,(a[1]+c[1])/2
        f=((tx-mx)*nx+(tz-mz)*nz)/(math.dist((tx,tz),(mx,mz)) or 1); t=max(0,min(1,((tx-a[0])*(c[0]-a[0])+(tz-a[1])*(c[1]-a[1]))/L/L)); d=math.dist((tx,tz),(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t))
        o.append((-f*min(L,30)-(40 if f>.6 else 0)+d*.6,i,a,c,L,nx,nz,t))
    return min(o) if o else None
tn=lambda s:re.sub(r'\s+',' ',s).strip()[:34]
lab=[];seen=set()
PR={'school':3,'hospital':3,'shop':2,'home':2,'worship':2,'park':2,'other':2,'fuel':1,'water':2}
for q in enc: lab.append([nm(q['n']),q['k'],round(q['c'][0]),round(q['c'][1]),3 if q['A']>25000 or q['k'] in('school','hospital') else 2]);seen.add(q['n'].lower())
for i,b in enumerate(B):
    if not b['n']: continue
    r=road(*b['c'],7) 
    if r[1] is None: r=road(*b['c'])
    if r[1] is None: continue
    w=wall(b,*r[1])
    if w: _,wi,a,c,L,nx,nz,t=w;H_=b['l']*(3.9 if b['k'] in(4,5) else 3.1);SG.append([round((a[0]+c[0])*2.5),round((a[1]+c[1])*2.5),round(math.degrees(math.atan2(nx,nz))),nm(tn(b['n'])),1,round(max(2.6,H_-1.6)*10),round(min(L*.8,18)*10)])
    if b['n'].lower() not in seen: lab.append([nm(b['n']),{2:'school',3:'hospital',5:'shop',9:'worship'}.get(b['k'],'home' if b['k']==1 else 'other'),round(b['c'][0]),round(b['c'][1]),2]);seen.add(b['n'].lower())
AM={'bank':'bank','atm':'bank','cafe':'food','restaurant':'food','fast_food':'food','ice_cream':'food','bar':'food','food_court':'food','pharmacy':'med','clinic':'hospital','hospital':'hospital','doctors':'hospital','dentist':'hospital','school':'school','kindergarten':'school','college':'school','university':'school','prep_school':'school','place_of_worship':'worship','fuel':'fuel','police':'police','post_office':'other','community_centre':'other','cinema':'shop','library':'other','marketplace':'shop','events_venue':'other','veterinary':'med','fire_station':'police','language_school':'school'}
ns=0
for e in E:
    t=e[1];n=t.get('name') or t.get('brand')
    if not n or t.get('building') or t.get('highway') or t.get('railway'): continue
    k='shop' if t.get('shop') else AM.get(t.get('amenity')) or ('other' if t.get('office') else 'hotel' if t.get('tourism') in('hotel','guest_house') else None)
    if not k: continue
    p=geo(e)
    if not p: continue
    x,z=cen(p)
    if not ins2(x,z): continue
    if n.lower() not in seen or e[0][0]=='n' and k in('school','hospital','police','worship'):
        if (n.lower(),round(x/150),round(z/150)) not in seen: lab.append([nm(n),k,round(x),round(z),3 if k in('school','hospital','police') else 1]);seen.add((n.lower(),round(x/150),round(z/150)))
    best=None
    for i in nb(x,z,40):
        b=B[i]
        if b['k']==8 and b['A']<20: continue
        if pip(b['p'],x,z): best=(0,i);break
        w=wall(b,x,z)
        if w:
            a,c,tt=w[2],w[3],w[7];d=math.dist((x,z),(a[0]+(c[0]-a[0])*tt,a[1]+(c[1]-a[1])*tt))
            if d<26 and (best is None or d<best[0]): best=(d,i)
    if not best: continue
    b=B[best[1]]; tx,tz=x,z
    if b['n'] and (n.lower() in b['n'].lower()): continue
    if best[0]==0:
        r=road(x,z)
        if r[1] is None: continue
        tx,tz=r[1]
    w=wall(b,tx,tz)
    if not w: continue
    _,wi,a,c,L,nx,nz,tt=w;slots=max(1,int(L//4.6));s0=min(slots-1,int(tt*slots));j=None
    for lvl in range(2 if b['l']>1 else 1):
        for o in sorted(range(slots),key=lambda q:abs(q-s0)):
            if not used[best[1],wi,o,lvl]: j=(o,lvl);break
        if j: break
    if not j: continue
    used[(best[1],wi,*j)]=1;f=(j[0]+.5)/slots;sw=min(4.3,L/slots*.94);SG.append([round((a[0]+(c[0]-a[0])*f)*5),round((a[1]+(c[1]-a[1])*f)*5),round(math.degrees(math.atan2(nx,nz))),nm(tn(n)),{'food':2,'bank':3,'med':4,'hospital':4,'school':5,'worship':6}.get(k,0),round((3.15+j[1]*3.05)*10),round(sw*10)]);ns+=1
print('sign boards',len(SG),'of which shops and offices',ns,'names',len(names),'labels',len(lab))
# ---- grounds with walls and gates
GD=[]
for q in enc:
    if q['k'] in('water',): continue
    best=(1e9,None)
    P=q['p']
    for i in range(len(P)):
        a,c=P[i],P[(i+1)%len(P)];L=math.dist(a,c)
        if L<9: continue
        for f in (.5,.3,.7):
            m=(a[0]+(c[0]-a[0])*f,a[1]+(c[1]-a[1])*f);r=road(*m,7)
            if r[1] and r[0]+(0 if r[2]['c']<6 else 4)<best[0]: best=(r[0]+(0 if r[2]['c']<6 else 4),(i,f))
    GD.append([nm(q['n']),q['k'],[round(v*5) for a in P for v in a],best[1][0] if best[1] else -1,round(best[1][1]*10) if best[1] else 0])
# areas: green and water
AR=[]
for e in E:
    t=e[1]
    if e[0][0]=='n': continue
    k='w' if t.get('natural')=='water' else 'g' if t.get('leisure')=='golf_course' else 'p' if t.get('leisure') in('park','garden','pitch','playground','recreation_ground','stadium','sports_centre') or t.get('landuse') in('grass','forest','recreation_ground','meadow','farmland','orchard','village_green','cemetery') or t.get('natural') in('wood','scrub','grassland') else None
    if not k: continue
    p=geo(e)
    if len(p)<4 or abs(par(p))<250: continue
    x,z=cen(p)
    if not(-5200<x<4200 and -4800<z<4900): continue
    p=dp(p if p[0]==p[-1] else p+[p[0]],1.5)[:-1]
    if len(p)<3: continue
    f='f' if t.get('landuse')=='farmland' else k; AR.append([f,nm(t.get('name','')),[round(v) for a in p for v in a]])
print('green/water',len(AR),collections.Counter(a[0] for a in AR))
sec=[[t['name'],round(geo(e)[0][0]),round(geo(e)[0][1])] for e in E for t in [e[1]] if t.get('place') and t.get('name') and geo(e) and ins2(*geo(e)[0])]
print('places',len(sec),[s[0] for s in sec][:70])
st=[[e[1]['name'],round(cen(geo(e))[0]),round(cen(geo(e))[1])] for e in E if e[1].get('railway')=='station' and e[1].get('name')]; print('stations',st)
BB=[]
for b in B:
    o=[];px=pz=0
    for x,z in b['p']: X,Z=R(x),R(z);o+=[X-px,Z-pz];px,pz=X,Z
    BB.append([b['k'],b['l'],enc.index(b['s']) if b['s'] else -1,o])
wg=collections.defaultdict(list)
for b in B:
    p=b['p']
    for i in range(len(p)):
        a,c=p[i],p[(i+1)%len(p)]
        for gx in range(int(min(a[0],c[0])//12),int(max(a[0],c[0])//12)+1):
            for gz in range(int(min(a[1],c[1])//12),int(max(a[1],c[1])//12)+1): wg[gx,gz].append((a,c))
def wd(x,z):
    m=9
    for i in range(int(x//12)-1,int(x//12)+2):
        for j in range(int(z//12)-1,int(z//12)+2):
            for a,c in wg.get((i,j),()):
                dx,dz=c[0]-a[0],c[1]-a[1];t=max(0,min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz or 1)));m=min(m,math.hypot(x-a[0]-dx*t,z-a[1]-dz*t))
    return m
DW={6:2.9,7:2.3,8:2.1};sz=collections.Counter()
for s_,e_ in zip(seg,ED):
    if s_['c']<6: continue
    p=s_['p'];v=[]
    for i in range(1,len(p)):
        n=max(1,int(math.dist(p[i-1],p[i])//5))
        for k in range(n): v.append(wd(p[i-1][0]+(p[i][0]-p[i-1][0])*(k+.5)/n,p[i-1][1]+(p[i][1]-p[i-1][1])*(k+.5)/n))
    v.sort();w=(s_['w'] or 2*DW[s_['c']])/2;w=max(1.35,min(w,v[len(v)//6]-.35));e_[5]=round(w*20);sz[round(w*2)]+=1
print('lane widths (m)',sorted(sz.items()))
out=dict(names=names,nodes=NN,edges=ED,b=BB,signs=SG,grounds=GD,areas=AR,labels=lab,places=sec,stations=st)
for i,b in enumerate(B):
    if math.dist(b['c'],(1330,2145))<130: print('MC',[round(v) for v in b['c']],round(b['A']),b['k'],b['l'],b['n'],b['s'] and b['s']['n'])
for q in enc:
    if math.dist(q['c'],(1330,2145))<330: print('ground',q['n'],q['k'],round(q['A']),[round(v) for v in q['c']])
s=json.dumps(out,separators=(',',':'),ensure_ascii=False).encode();z=gzip.compress(s,9);open('/home/claude/dwarka-drive/assets/map.json.gz','wb').write(z);print('packed',len(s),'->',len(z))
