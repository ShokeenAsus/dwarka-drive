import sys; sys.path.insert(0,'/tmp')
from v1 import *
D="(a)=>{const g=__game;if(g.mode!=='drive'){g.startDrive();for(let i=0;i<150;i++)g.tick(1/60)}g.setTime(a[5]);g.setWx(a[6]);g.setCar(a[0],true);const b=g.lane(a[1],a[2],a[3]);g.place(b.x,b.z,b.yaw,b.y);g.setCam(a[4]);for(let i=0;i<500;i++)g.tick(1/60);g.place(b.x,b.z,b.yaw,b.y);g.keys.up=1;for(let i=0;i<(a[7]||70);i++)g.tick(1/60);g.keys.up=0;const i=g.renderer.info;i.autoReset=false;for(let k=0;k<12;k++){i.reset();g.draw()}const r=i.render.triangles;i.autoReset=true;return [r,g.S.x|0,g.S.z|0,g.S.y.toFixed(1),document.getElementById('badge').textContent].join(' ')}"
with sync_playwright() as p:
    b,pg,errs=open_game(p,1120,630); ims=[]
    for v in json.loads(sys.argv[1]):
        if v[0]=='map': pg.evaluate("(a)=>{const g=__game;g.toggleMap()}",v); pg.wait_for_timeout(500); pg.fill('#mapQ',v[1]); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy()); pg.keyboard.press('Enter'); pg.wait_for_timeout(700); print('map',pg.evaluate("document.getElementById('mapInfo').textContent")); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy()); pg.evaluate("__game.toggleMap()"); continue
        print(v[0],pg.evaluate(D,v)); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy())
    grid(ims,'/tmp/s.png',1120,630,2,.8); print('\n'.join(errs[:10])); b.close()
