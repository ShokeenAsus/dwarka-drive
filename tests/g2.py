import sys; sys.path.insert(0,'/tmp')
from v1 import *
sh=lambda pg,f:(pg.evaluate("()=>{for(let i=0;i<8;i++)__game.draw()}"),pg.wait_for_timeout(400),pg.screenshot(path=f,timeout=150000))
with sync_playwright() as p:
    b,pg,errs=open_game(p,1280,720); pg.wait_for_timeout(1000); pg.evaluate("()=>{__game.setOrbit(.6);__game.tick(.016)}"); sh(pg,'/tmp/q0.png')
    pg.click('#bGar'); pg.click('[data-p="14721042"]'); pg.click('[data-f="2"]'); pg.click('[data-r="2"]')
    for _ in range(3): pg.click('[data-g="eng"][data-d="1"]')
    pg.click('[data-g="ride"][data-d="1"]'); pg.wait_for_timeout(200); pg.evaluate("()=>{__game.setOrbit(.6);for(let i=0;i<9;i++)__game.tick(.016)}"); sh(pg,'/tmp/q1.png')
    print(pg.evaluate("JSON.stringify([__game.TUNE.neel,__game.car.d.ph.tq[1],__game.audio.ctx&&__game.audio.ctx.state])"))
    pg.click('#gClose'); pg.click('[data-t="1"]'); pg.click('#drive'); pg.evaluate("()=>{for(let i=0;i<300;i++)__game.tick(1/60)}")
    for k in ['KeyT','KeyT','KeyY','KeyH','KeyC']: pg.keyboard.press(k)
    # sound: run every car through a real offline-ish check of the live graph
    print(pg.evaluate("""async()=>{const g=__game,o=[];for(const id of ['neel','vajra','suv','sedan','hatch','pickup']){g.setCar(id,true);const an=g.audio.ctx.createAnalyser();g.audio.out.connect(an);g.keys.up=1;for(let i=0;i<60;i++){g.tick(1/60);await new Promise(r=>setTimeout(r,8))}g.audio.horn(g.car.d.m);const d=new Float32Array(an.fftSize);let m=0;for(let k=0;k<6;k++){await new Promise(r=>setTimeout(r,40));an.getFloatTimeDomainData(d);for(const v of d)m=Math.max(m,Math.abs(v))}const f=new Float32Array(an.frequencyBinCount);an.getFloatFrequencyData(f);let s=0,w=0;f.forEach((v,i)=>{const e=10**(v/20);s+=e*i;w+=e});o.push(id+' peak '+m.toFixed(2)+' bright '+(s/w*g.audio.ctx.sampleRate/2048|0)+'Hz')}g.keys.up=0;return o.join(' | ')}"""))
    print('\n'.join(errs[:8])); b.close()
    b,pg,errs=open_game(p,390,800,True); pg.wait_for_timeout(800); sh(pg,'/tmp/q2.png'); pg.tap('#bGar'); pg.evaluate("()=>{__game.tick(.016)}"); sh(pg,'/tmp/q3.png'); pg.tap('#gClose'); pg.tap('#drive'); pg.evaluate('()=>{for(let i=0;i<150;i++)__game.tick(1/60)}'); sh(pg,'/tmp/q4.png'); pg.tap('#map'); pg.fill('#mapQ','mount'); pg.wait_for_timeout(300); pg.tap('#mapR button'); pg.wait_for_timeout(600); sh(pg,'/tmp/q5.png'); print('phone',pg.evaluate("document.getElementById('mapInfo').textContent")); print('\n'.join(errs[:8])); b.close()
    W=Image.new('RGB',(2560,720)); W.paste(Image.open('/tmp/q0.png').resize((960,540)),(0,0)); W.paste(Image.open('/tmp/q1.png').resize((960,540)),(960,0)); W.paste(Image.open('/tmp/q2.png').resize((300,615)),(1930,0)); W.paste(Image.open('/tmp/q3.png').resize((300,615)),(2240,0)); W=W.crop((0,0,2560,720)); X=Image.new('RGB',(2560,1340)); X.paste(W,(0,0)); X.paste(Image.open('/tmp/q4.png').resize((300,615)),(1930,625)); X.paste(Image.open('/tmp/q5.png').resize((300,615)),(2240,625)); X.save('/tmp/q.png')
