import sys; sys.path.insert(0,'/tmp')
from v1 import *
# slide a car down every lane of every road and record anything that touches it
with sync_playwright() as p:
    b,pg,errs=open_game(p,320,180)
    print(pg.evaluate("""()=>{const g=__game,S=g.S,o=[];g.startDrive();g.traffic.length=0;const car=g.car,P=car.d.ph,A={},C={};const ex=[];let n=0,hit=0;
    for(const e of g.edges){if(e.len<6)continue;const offs=e.small?[0]:e.one?Array.from({length:e.lanes},(_,i)=>e.hw-.55-3.5*(i+.5)).filter(o=>Math.abs(o)<e.hw-.9):Array.from({length:e.lanes/2},(_,i)=>3.5*(e.lanes/2-i-.5));
      for(const d of e.one||e.small?[1]:[1,-1])for(const f of offs){let run=0;for(let s=2.5;s<e.len-2.5;s+=2){e.path.at(s,A);const dx=A.dx*d,dz=A.dz*d;S.x=A.x+dz*f;S.z=A.z-dx*f;S.yaw=Math.atan2(dx,dz);S.y=A.y+.05;S.deck=A.y>.02?A.y:0;S.vx=dx*5;S.vz=dz*5;S.r=0;S.deck=(g.deckAt(S.x,S.z,S.y)?g.DQ.h:0);const x0=S.x,z0=S.z;g.events.length=0;const W=[];g.__log=W;g.collide(car,P);n++;const m=Math.hypot(S.x-x0,S.z-z0);if(m>.02){hit++;const k=(e.small?'small':'main')+(e.up?'-up':'')+' c'+e.c;C[k]=(C[k]||0)+1;if(ex.length<4000)ex.push([k,x0|0,z0|0,A.y.toFixed(1),m.toFixed(2),e.id])}}}}
    const by={};for(const q of ex)(by[q[0]]||=[]).push(q);for(const k in by){const u=new Set(by[k].map(q=>q[5]));o.push(k+' hits '+C[k]+' on '+u.size+' roads: '+by[k].filter((q,i,a)=>!i||a[i-1][5]!==q[5]).sort((a,b)=>b[4]-a[4]).slice(0,8).map(q=>q.slice(1).join(',')).join(' | '))}
    // trees with a collider but no drawing
    const R=[95,95],cap=[260,150];let worst=[0,0];for(let i=0;i<3000;i++){const e=g.edges[(i*7919)%g.edges.length],a=e.path.at(e.len/2,{}),c=[0,0];for(const q of g.plants)if(q.k<2&&Math.abs(q.x-a.x)<101&&Math.abs(q.z-a.z)<101&&Math.hypot(q.x-a.x,q.z-a.z)<101)c[q.k]++;worst=worst.map((v,j)=>Math.max(v,c[j]))}
    return 'samples '+n+' hits '+hit+'\\n'+o.join('\\n')+'\\nmost trees near one spot '+worst+' caps '+cap}"""))
    print('\n'.join(errs[:6])); b.close()
