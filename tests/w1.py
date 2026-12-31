import sys; sys.path.insert(0,'/tmp')
from v1 import *
W="(a)=>{const g=__game;if(g.mode!=='drive')g.startDrive();for(let i=0;i<120;i++)g.tick(1/60);g.setCar(a[0],true);const b=g.lane(a[1],a[2],1);g.place(b.x,b.z,b.yaw);g.setCam(a[3]);g.setTime(a[4]);g.setWx(a[5]);for(let i=0;i<700;i++)g.tick(1/60);g.keys.up=1;for(let i=0;i<130;i++)g.tick(1/60);g.keys.up=0;for(let i=0;i<14;i++)g.draw()}"
with sync_playwright() as p:
    b,pg,errs=open_game(p,900,506); ims=[]
    for v in json.loads(sys.argv[1]):
        pg.evaluate(W,v); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy())
    grid(ims,'/tmp/w.png',900,506,2,1); print('\n'.join(errs[:10])); b.close()
