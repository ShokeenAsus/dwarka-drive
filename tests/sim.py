from shot import *
with sync_playwright() as p:
    b,pg,errs=open_game(p,320,200)
    print(pg.evaluate("""()=>{const g=__game,S=g.S,o=[];g.startDrive();for(let i=0;i<120;i++)g.tick(1/60);const l0=g.lane(-1024,-1404,1),PX=l0.x,PZ=l0.z;g.traffic.forEach(t=>{t.top=0});const P1=dt=>{const k=g.keys,I={th:0,br:0,st:0,hb:0,nos:0};g.surf.pad=1;g.tick(dt);S.x=PX;S.z=PZ};
    // longest straight-ish edge
    const e=g.edges.filter(e=>!e.link&&!e.round).sort((a,b)=>b.len-a.len)[0];o.push('edge '+e.len.toFixed(0));
    for(const c of ['neel','vajra','suv','sedan','hatch','pickup']){g.setCar(c,true);let t100=0,top=0,lat=0,brk=0;for(const nos of [0,1]){g.place(PX,PZ,0);S.nos=1;let t=0;for(let i=0;i<60*45;i++){g.keys.up=1;g.keys.nitro=0;S.nos=nos?1:0;g.keys.nitro=nos;P1(1/60);t+=1/60;if(!nos&&!t100&&S.u>27.78)t100=t;if(nos)top=Math.max(top,S.u*3.6);else brk=Math.max(brk,S.u*3.6)}}
     g.place(PX,PZ,0);g.keys.nitro=0;S.nos=0;let r=0;for(let i=0;i<300;i++){g.keys.up=S.u<22?1:0;P1(1/60)}g.keys.left=1;let y0=0;for(let i=0;i<240;i++){g.keys.up=S.u<22?1:0;P1(1/60);if(i==120)y0=S.yaw}lat=Math.abs(S.yaw-y0)/2*Math.hypot(S.vx,S.vz)/9.81;const slip=Math.abs(S.slipR||0);g.keys.left=0;
     o.push([c,'0-100',t100.toFixed(2),'top',brk.toFixed(0),'nitro',top.toFixed(0),'latG',lat.toFixed(2),'slip',slip.toFixed(2),'u',S.u.toFixed(1)].join(' '))}
    for(const k in g.keys)g.keys[k]=0;return o.join('\\n')}"""))
    pg.evaluate("__game.surf.pad=0")
    b.close();b,pg,errs=open_game(p,320,200);pg.evaluate("__game.startDrive()")
    print(pg.evaluate("""()=>{const g=__game,S=g.S;g.setCar('sedan',true);const o=[];let b=g.lane(-1024,-1404,1);g.place(b.x,b.z,b.yaw);const seen=new Map();let maxStuck=0,ov=0,n=0,off=0;
    for(let i=0;i<60*180;i++){g.tick(1/60);if(i%30===0){const T=g.traffic.filter(t=>t.e);for(let a=0;a<T.length;a++)for(let c=a+1;c<T.length;c++){n++;if(Math.hypot(T[a].x-T[c].x,T[a].z-T[c].z)<1.9)ov++}for(const t of T)maxStuck=Math.max(maxStuck,t.stuck)}}
    const T=g.traffic;return ['active',T.filter(t=>t.e).length,'within250',T.filter(t=>t.e&&Math.hypot(t.x-S.x,t.z-S.z)<250).length,'still',T.filter(t=>t.e&&t.v<.3).length,'maxstuck',maxStuck.toFixed(1),'overlaps',ov,'moved',Math.hypot(S.x-b.x,S.z-b.z).toFixed(1)].join(' ')}"""))
    print(pg.evaluate("""()=>{const g=__game,S=g.S;let bad=0,wet=0,maxy=0;const ids=['neel','vajra','suv','sedan','hatch','pickup'];let t=0;
    for(let k=0;k<60;k++){if(k%5===0){g.setCar(ids[(k/5|0)%6],true);const e=g.edges[(k*97)%g.edges.length],q=e.path.at(e.len/2,{}),b=g.lane(q.x,q.z,1);g.place(b.x,b.z,b.yaw)}for(const q in g.keys)g.keys[q]=0;g.keys.up=Math.random()<.85?1:0;g.keys.down=Math.random()<.1?1:0;g.keys.left=Math.random()<.35?1:0;g.keys.right=Math.random()<.35?1:0;g.keys.hand=Math.random()<.15?1:0;g.keys.nitro=Math.random()<.3?1:0;for(let i=0;i<600;i++){g.tick(1/60);if(!isFinite(S.x+S.z+S.u+S.yaw+S.y))bad++;maxy=Math.max(maxy,Math.abs(S.y));}if(k%6===0)g.toggleMap(),g.tick(1/60),g.toggleMap()}
    for(const q in g.keys)g.keys[q]=0;return 'soak10min bad='+bad+' maxy='+maxy.toFixed(2)}"""))
    print(pg.evaluate("""()=>{const g=__game,o=[];g.setCar('sedan',true);const b=g.lane(-1024,-1404,1);g.place(b.x,b.z,b.yaw);for(const [n,x,z] of [['d21',1308,3033],['vegas',-1549,-2295],['s21',-500,1500]]){g.setWay(x,z);let L=0;const r=g.route;for(let i=1;i<r.length;i++)L+=Math.hypot((r[i].x??r[i][0])-(r[i-1].x??r[i-1][0]),(r[i].z??r[i][1])-(r[i-1].z??r[i-1][1]));o.push(n+' pts '+r.length+' m '+(L|0))}let t=performance.now();for(let i=0;i<300;i++)g.tick(1/60);o.push('ms/tick '+((performance.now()-t)/300).toFixed(2));return o.join(' | ')}"""))
    print('\n'.join(errs[:8])); b.close()
