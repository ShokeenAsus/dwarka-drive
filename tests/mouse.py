import sys; sys.path.insert(0,'/tmp')
from v1 import *
T="(n)=>{for(let i=0;i<n;i++)__game.tick(1/60)}"
def shot(pg,ims): pg.evaluate("()=>{for(let i=0;i<8;i++)__game.draw()}"); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/z.png',timeout=150000); ims.append(Image.open('/tmp/z.png').copy())
def drag(pg,dx,dy):
    pg.mouse.move(600,330); pg.mouse.down(); pg.mouse.move(600+dx,330+dy,steps=6); pg.mouse.up()
with sync_playwright() as p:
    b,pg,errs=open_game(p,1120,630); ims=[]; st=lambda l:print(l,pg.evaluate("JSON.stringify([__game.LK.yaw,__game.LK.pitch,__game.LK.zoom,__game.car.root.position.distanceTo(__game.camera.position),__game.camera.position.y].map(v=>+v.toFixed(2)))"))
    o0=pg.evaluate("__game.camera.position.x"); drag(pg,200,40); pg.evaluate(T,2); print('menu orbit moved',round(pg.evaluate("__game.camera.position.x")-o0,2))
    pg.click('#drive'); pg.evaluate(T,150); pg.evaluate("()=>{const g=__game,b=g.lane(1390,2230,2.6);g.place(b.x,b.z,b.yaw,b.y);g.setTime(1);g.setWx(1)}"); pg.evaluate(T,700); st('rest'); shot(pg,ims)
    drag(pg,-330,60); pg.evaluate(T,2); st('drag'); shot(pg,ims); pg.mouse.wheel(0,600); pg.evaluate(T,2); st('wheel out'); drag(pg,0,260); pg.evaluate(T,2); st('high'); shot(pg,ims); drag(pg,0,-900); pg.evaluate(T,2); st('low clamp')
    pg.evaluate("__game.keys.up=1"); pg.evaluate(T,60*6); st('recentred while driving'); pg.evaluate("__game.keys.up=0")
    pg.keyboard.press('KeyC'); pg.evaluate(T,5); drag(pg,260,0); pg.evaluate(T,2); st('cockpit look left'); shot(pg,ims); pg.keyboard.press('KeyC'); pg.keyboard.press('KeyC'); pg.evaluate(T,2); drag(pg,100,80); pg.evaluate(T,2); st('cinematic')
    pg.keyboard.press('KeyV'); pg.wait_for_timeout(300); print('lock',pg.evaluate("!!document.pointerLockElement+' '+document.getElementById('toast').textContent"))
    print(pg.evaluate("()=>{const g=__game,o=[];const i=g.renderer.info;i.autoReset=false;for(const v of [0,1,2,3]){g.setView(v);for(let k=0;k<20;k++)g.tick(1/60);i.reset();g.draw();o.push(v+': '+(i.render.triangles/1e6).toFixed(2)+'M '+i.render.calls)}g.setView(2);return o.join(' | ')}"))
    grid(ims,'/tmp/k.png',1120,630,2,.8); print('\n'.join(errs[:8])); b.close()
