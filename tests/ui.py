from shot import *
from PIL import Image
sh=lambda pg,f:(pg.evaluate("()=>{for(let i=0;i<8;i++)__game.draw()}"),pg.wait_for_timeout(500),pg.screenshot(path=f,timeout=150000))
with sync_playwright() as p:
    b,pg,errs=open_game(p,1280,720); pg.wait_for_timeout(1200); pg.evaluate("()=>{__game.setOrbit(.6);__game.tick(.016)}"); sh(pg,'/tmp/u0.png')
    pg.mouse.click(790,620); pg.wait_for_timeout(200); print('card',pg.evaluate("__game.car.id")); pg.click('#drive'); pg.evaluate("()=>{for(let i=0;i<150;i++)__game.tick(1/60)}")
    pg.keyboard.press('Digit6'); print('key6',pg.evaluate("__game.car.id")); pg.keyboard.press('KeyM'); pg.wait_for_timeout(500); print('map',pg.evaluate("document.getElementById('bigmap').className"))
    pg.mouse.click(900,250); pg.wait_for_timeout(300); print('info',pg.evaluate("document.getElementById('mapInfo').textContent+'|'+__game.route.length")); pg.mouse.move(640,360); pg.mouse.wheel(0,500); pg.wait_for_timeout(300); pg.mouse.down(); pg.mouse.move(760,300,steps=4); pg.mouse.up(); pg.wait_for_timeout(300); sh(pg,'/tmp/u1.png')
    pg.click('#goThere'); pg.evaluate("()=>{for(let i=0;i<30;i++)__game.tick(1/60)}"); print('jump',pg.evaluate("[__game.S.x|0,__game.S.z|0,document.getElementById('bigmap').className,document.getElementById('badge').textContent].join(' ')"))
    pg.keyboard.press('KeyC'); pg.evaluate("()=>{for(let i=0;i<30;i++)__game.tick(1/60)}"); sh(pg,'/tmp/u2.png'); print('\n'.join(errs[:8])); b.close()
    b,pg,errs=open_game(p,390,800,True); pg.wait_for_timeout(1200); pg.evaluate("()=>{__game.setOrbit(.7);__game.tick(.016)}"); sh(pg,'/tmp/u3.png')
    pg.evaluate("()=>{__game.startDrive();for(let i=0;i<150;i++)__game.tick(1/60)}"); sh(pg,'/tmp/u4.png'); pg.tap('#map'); pg.wait_for_timeout(500); pg.touchscreen.tap(200,420); pg.wait_for_timeout(300); sh(pg,'/tmp/u5.png')
    print('mob',pg.evaluate("document.getElementById('mapInfo').textContent")); print('\n'.join(errs[:8])); b.close()
    W=Image.new('RGB',(2560,1440))
    for i in range(3): W.paste(Image.open(f'/tmp/u{i}.png'),((i%2)*1280,(i//2)*720))
    pass
    W.resize((1920,1080)).save('/tmp/ui.png')
