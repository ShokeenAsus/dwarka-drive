import sys; sys.path.insert(0,'/tmp')
from v1 import *
# view: [x,y,z, tx,ty,tz, t, w]
F="(a)=>{const g=__game;if(g.mode!=='drive'){g.startDrive();for(let i=0;i<150;i++)g.tick(1/60)}if(a[7]!==undefined){g.setTime(a[6]);g.setWx(a[7])}const b=g.lane(a[3],a[5],0);g.place(b.x,b.z,b.yaw,b.y);for(let i=0;i<16;i++)g.tick(.016);const c=g.camera;c.position.set(a[0],a[1],a[2]);c.up.set(0,1,0);c.lookAt(a[3],a[4],a[5]);c.fov=58;c.near=.5;c.updateProjectionMatrix();g.sky.position.copy(c.position);document.getElementById('hud').style.opacity=0;for(let i=0;i<10;i++)g.draw()}"
with sync_playwright() as p:
    b,pg,errs=open_game(p,1000,560); ims=[]
    if len(errs)==0:
        print(pg.evaluate("()=>{const g=__game,i=g.renderer.info;i.autoReset=false;i.reset();g.draw();return JSON.stringify([i.render,i.memory,g.edges.length,g.stock.length,g.stock.filter(b=>b.gone).length,g.plants.length,g.signals.length,g.tiles.length,g.grid.size, performance.memory&&performance.memory.usedJSHeapSize/1e6|0])}"))
        for v in json.loads(sys.argv[1]):
            pg.evaluate(F,v); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy())
        grid(ims,'/tmp/m.png',1000,560,2,.9)
    print('\n'.join(errs[:10])); b.close()
