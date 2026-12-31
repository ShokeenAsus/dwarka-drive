from shot import *
import json
JS="""([car,cam,mode])=>{const g=__game;if(g.mode!=='drive')g.startDrive();g.setCar(car,true);const b=g.lane(-1024,-1404,1);g.place(b.x,b.z,b.yaw);g.setCam(cam);for(const k in g.keys)g.keys[k]=0;for(let i=0;i<130;i++)g.tick(1/60);
const c=document.createElement('canvas');c.width=160;c.height=90;const x=c.getContext('2d',{willReadFrequently:true}),src=g.renderer.domElement;let prev=null,lum=[],ch=[],jump=[];if(mode)g.keys.up=1;
for(let f=0;f<(mode?36:10);f++){for(let i=0;i<(mode?3:1);i++)g.tick(1/60);g.draw();x.drawImage(src,0,0,160,90);const d=x.getImageData(0,0,160,90).data;let s=0,n=0,blk=0;for(let i=0;i<d.length;i+=4){const l=d[i]*.3+d[i+1]*.6+d[i+2]*.1;s+=l;if(prev&&Math.abs(l-prev[i/4])>14)n++;}const a=new Float32Array(14400);for(let i=0;i<14400;i++)a[i]=d[i*4]*.3+d[i*4+1]*.6+d[i*4+2]*.1;prev=a;lum.push(s/14400);if(f)ch.push(n/144);}
g.keys.up=0;let mj=0;for(let i=1;i<lum.length;i++)mj=Math.max(mj,Math.abs(lum[i]-lum[i-1]));return [car,cam,mode?'drive':'still','lum',Math.min(...lum).toFixed(1),Math.max(...lum).toFixed(1),'maxjump',mj.toFixed(2),'chg%',Math.max(...ch).toFixed(2)].join(' ')}"""
with sync_playwright() as p:
    b,pg,errs=open_game(p,800,450)
    for car in ['hatch']:
        for cam in (0,1,2):
            for m in (0,1): print(pg.evaluate(JS,[car,cam,m]),flush=True)
    print('\n'.join(errs[:8])); b.close()
