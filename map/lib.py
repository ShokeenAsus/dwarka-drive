import gzip,json,collections,math
d=json.load(gzip.open('/home/claude/osm/full.json.gz')); E=d['e']
def dec(g):
    x=z=0;o=[]
    for i in range(0,len(g)-1,2): x+=g[i];z+=g[i+1];o.append((x/5,z/5))
    return o
def geo(e):
    if e[0][0]!='r': return dec(e[2])
    r=[dec(m[1]) for m in e[2] if m[0]==0 and m[1]]
    return max(r,key=len) if r else []
def cen(p): return (sum(a for a,_ in p)/len(p),sum(b for _,b in p)/len(p)) if p else (9e9,9e9)
def par(p): return sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))/2
