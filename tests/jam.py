from shot import *
with sync_playwright() as p:
    b,pg,errs=open_game(p,320,200)
    for off in (0,1):
      print(pg.evaluate("""([off])=>{const g=__game,S=g.S;g.startDrive();const b=g.lane(-1024,-1404,1);if(off)g.place(b.x+Math.cos(b.yaw)*12,b.z-Math.sin(b.yaw)*12,b.yaw);else g.place(b.x,b.z,b.yaw);const P={},R={};
      for(let i=0;i<60*150;i++){g.tick(1/60);if(i%60===0){const T=g.traffic.filter(t=>t.e);for(let a=0;a<T.length;a++)for(let c=a+1;c<T.length;c++)if(Math.hypot(T[a].x-T[c].x,T[a].z-T[c].z)<1.9){const k=[T[a].k,T[c].k,T[a].turn?'T':'-',T[c].turn?'T':'-',T[a].hit>0||T[c].hit>0?'hit':''].join(' ');P[k]=(P[k]||0)+1}}}
      return JSON.stringify([P,g.traffic.filter(t=>t.stuck>5).map(t=>[t.k,t.turn?'turn':'edge',t.stuck|0,Math.hypot(t.x-S.x,t.z-S.z)|0,t.e.hw])])}""",[off]))
    b.close()
