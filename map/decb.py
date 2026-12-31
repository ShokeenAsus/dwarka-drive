import json
s=open('bs.dat').read();b=lambda t:int(t,36);i=0;B=[]
while i<len(s):
    qi,qj=int(s[i]),int(s[i+1]);n=b(s[i+2:i+4]);i+=4
    for k in range(n):
        r=s[i:i+7];i+=7;B.append([b(r[:2])*2+qi*2592-2700,b(r[2:4])*2+qj*2592-3900,b(r[4])*3,b(r[5])*3,b(r[6])*2.5])
json.dump(B,open('b.json','w'));print(len(B),i,len(s))
