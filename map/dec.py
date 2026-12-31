import json
ns=open('ns.dat').read(); s=open('es.dat').read(); b=lambda t:int(t,36)
N=[(b(ns[i:i+3])/2-3000,b(ns[i+3:i+6])/2-4000) for i in range(0,len(ns),6)]
E=[];i=0
while i<len(s):
    a,c=b(s[i:i+2]),b(s[i+2:i+4]);cl,f,l,n=int(s[i+4]),int(s[i+5]),int(s[i+6]),b(s[i+7]);i+=8
    p=[N[a]]
    for k in range(n): p.append((p[-1][0]+(b(s[i:i+2])-648)/2,p[-1][1]+(b(s[i+2:i+4])-648)/2));i+=4
    p.append(N[c]);E.append(dict(a=a,b=c,c=cl,f=f,l=l,p=p))
json.dump(dict(N=N,E=E),open('roads.json','w'));print(len(N),len(E),i,len(s))
import math
print(max(math.dist(e['p'][-1],e['p'][-2]) for e in E), min(n[0] for n in N),max(n[0] for n in N),min(n[1] for n in N),max(n[1] for n in N))
