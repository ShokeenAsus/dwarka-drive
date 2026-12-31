import sys; sys.path.insert(0,'/home/claude/osm')
from lib import *
import heapq,re
X0,X1,Z0,Z1=-4600,3700,-4500,4300
ins=lambda x,z,m=0:X0-m<x<X1+m and Z0-m<z<Z1+m
CL={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':6,'living_street':7,'service':8,'motorway_link':5,'trunk_link':5,'primary_link':5,'secondary_link':5,'tertiary_link':5}
def num(s,d=None):
    m=re.match(r'\s*(\d+(\.\d+)?)',str(s or '')); return float(m.group(1)) if m else d
W=[]
for e in E:
    t=e[1]; h=t.get('highway')
    if e[0][0]!='w' or h not in CL or t.get('access') in('no',) and CL[h]==8 or t.get('service') in('parking_aisle',) or t.get('tunnel') in('yes',) and CL[h]>4: continue
    p=dec(e[2]); q=[p[0]]
    for a in p[1:]:
        if a!=q[-1]: q.append(a)
    if len(q)<2 or not any(ins(*a) for a in q): continue
    c=CL[h]; one=t.get('oneway') in('yes','1','true') or t.get('junction')=='roundabout' or h=='motorway'
    if t.get('oneway')=='-1': q.reverse(); one=True
    W.append(dict(p=q,c=c,one=one,l=int(num(t.get('lanes'),0)),w=num(t.get('width')),rd=t.get('junction')=='roundabout',n=t.get('name') or t.get('ref') or '',br=t.get('bridge') not in(None,'no'),ly=int(num(t.get('layer'),1 if t.get('bridge') else 0))if t.get('layer','0')[0]!='-' else -1,tu=t.get('tunnel') not in(None,'no')))
# clip at the region edge
o=[]
for w in W:
    cur=[]
    for a in w['p']:
        if ins(*a): cur.append(a)
        else:
            if len(cur)>1:o.append({**w,'p':cur})
            cur=[]
    if len(cur)>1:o.append({**w,'p':cur})
W=o
use=collections.Counter()
for w in W:
    for i,a in enumerate(w['p']): use[a]+=1 if 0<i<len(w['p'])-1 else 2
seg=[]
for w in W:
    s=0;p=w['p']
    for i in range(1,len(p)):
        if i==len(p)-1 or use[p[i]]>1: seg.append({**w,'p':p[s:i+1]}); s=i
# merge pass-through nodes with identical attributes
key=lambda s:(s['c'],s['one'],s['l'],s['w'],s['rd'],s['n'],s['br'],s['ly'])
ch=True
while ch:
    ch=False; at=collections.defaultdict(list)
    for i,s in enumerate(seg):
        if s: at[s['p'][0]].append(i); at[s['p'][-1]].append(i)
    for n,L in at.items():
        if len(L)!=2 or L[0]==L[1]: continue
        a,b=seg[L[0]],seg[L[1]]
        if not a or not b or key(a)!=key(b): continue
        if a['p'][-1]!=n and b['p'][-1]==n: a,b=b,a; L=[L[1],L[0]]
        if a['p'][-1]!=n: 
            if a['one']: continue
            a['p']=a['p'][::-1]
        if b['p'][0]!=n:
            if b['one']: continue
            b['p']=b['p'][::-1]
        if a['p'][0]==b['p'][-1]: continue
        a['p']=a['p']+b['p'][1:]; seg[L[1]]=None; ch=True
    seg=[s for s in seg if s]
plen=lambda p:sum(math.dist(p[i-1],p[i]) for i in range(1,len(p)))
print('segments',len(seg),collections.Counter(s['c'] for s in seg),'km',round(sum(plen(s['p']) for s in seg)/1000))
# ---- flyovers: which bridge pieces really pass over something?
def inter(a,b,c,d):
    r=(b[0]-a[0],b[1]-a[1]);s=(d[0]-c[0],d[1]-c[1]);k=r[0]*s[1]-r[1]*s[0]
    if abs(k)<1e-9:return None
    t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/k;u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/k
    return (t,u) if 0<=t<=1 and 0<=u<=1 else None
rail=[dict(p=dec(e[2]),ly=int(num(e[1].get('layer'),0)) if e[1].get('layer','0')[0]!='-' else -1,br=e[1].get('bridge') not in(None,'no'),k=e[1]['railway'],tu='tunnel' in e[1]) for e in E if e[0][0]=='w' and e[1].get('railway') in('rail','subway')]
G=collections.defaultdict(list)
def cells(a,b):
    for i in range(int(min(a[0],b[0])//60),int(max(a[0],b[0])//60)+1):
        for j in range(int(min(a[1],b[1])//60),int(max(a[1],b[1])//60)+1): yield i,j
for si,s in enumerate(seg):
    for i in range(1,len(s['p'])):
        for c in cells(s['p'][i-1],s['p'][i]): G[c].append((si,i))
RG=collections.defaultdict(list)
for ri,s in enumerate(rail):
    for i in range(1,len(s['p'])):
        for c in cells(s['p'][i-1],s['p'][i]): RG[c].append((ri,i))
cross=[]
for si,s in enumerate(seg):
    if not s['br'] or s['ly']<1: continue
    s['over']=0
    for i in range(1,len(s['p'])):
        a,b=s['p'][i-1],s['p'][i]; seen=set()
        for c in cells(a,b):
            for (oi,j) in G[c]:
                if oi==si or (oi,j) in seen: continue
                seen.add((oi,j)); q=seg[oi]
                if q['c']>7 and q['c']!=6: continue
                if (q['br'] and q['ly']>=s['ly']): continue
                r=inter(a,b,q['p'][j-1],q['p'][j])
                if r and .02<r[1]<.98 or r and q['p'][j-1] not in s['p'] and q['p'][j] not in s['p']: s['over']=max(s['over'],2 if q['br'] and q['ly']>0 and q.get('over') else 1); cross.append((si,oi,a[0]+(b[0]-a[0])*r[0],a[1]+(b[1]-a[1])*r[0]))
            for (oi,j) in RG[c]:
                q=rail[oi]
                if q['ly']<0 or q['tu'] or q['br'] or q['ly']>=1: continue
                if inter(a,b,q['p'][j-1],q['p'][j]): s['over']=max(s['over'],1.15)
# connected bridge pieces share a deck height
nodes={};N=[]
def nid(a):
    if a not in nodes: nodes[a]=len(N); N.append(a)
    return nodes[a]
for s in seg: s['a'],s['b']=nid(s['p'][0]),nid(s['p'][-1])
adj=collections.defaultdict(list)
for i,s in enumerate(seg): adj[s['a']].append(i); adj[s['b']].append(i)
seen=set(); H=[0]*len(seg)
for i,s in enumerate(seg):
    if not s['br'] or i in seen: continue
    st=[i];comp=[]
    while st:
        j=st.pop()
        if j in seen: continue
        seen.add(j);comp.append(j)
        for n in (seg[j]['a'],seg[j]['b']): st+=[k for k in adj[n] if seg[k]['br'] and k not in seen and seg[k]['ly']==seg[j]['ly']]
    h=max(seg[j].get('over',0) for j in comp)
    for j in comp: H[j]=6.6*h if h else 0
fly=[i for i in range(len(seg)) if H[i]]
print('bridge pieces',sum(s['br'] for s in seg),'raised',len(fly),'km',round(sum(plen(seg[i]['p']) for i in fly)/1000,1))
for i in fly:
    s=seg[i]
    if plen(s['p'])>120: print(s['n'],s['c'],'len',round(plen(s['p'])),'h',round(H[i],1),[round(v) for v in s['p'][len(s['p'])//2]])
import pickle; pickle.dump((seg,N,H,rail,cross),open('/home/claude/osm/graph.pkl','wb'))
B=[e for e in E if e[1].get('building') and e[0][0] in 'wr' and ins(*cen(geo(e)))]; print('buildings in area',len(B))
