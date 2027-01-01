import sys,asyncio,time
from playwright.sync_api import sync_playwright
def open_game(p,w=1280,h=720,mobile=False):
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=b.new_context(viewport={'width':w,'height':h},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
    pg=c.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:600]) if m.type in('error','warning') and 'GPU stall' not in m.text else None)
    pg.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)[:900]))
    def rt(r):
        u=r.request.url
        if 'three@0.160.0/' in u: r.fulfill(path='/home/claude/t/node_modules/three/'+u.split('three@0.160.0/')[1],content_type='text/javascript',headers={'access-control-allow-origin':'*'})
        elif u.startswith('file:') or u.startswith('data:') or u.startswith('blob:'): r.continue_()
        elif 'fonts.googleapis' in u:
            css=''
            for fam,d,subs in (('Teko','teko',{'latin':'U+0-24F,U+2000-22FF','devanagari':'U+900-97F,U+200C-200D'}),('Saira Semi Condensed','saira-semi-condensed',{'latin':'U+0-24F,U+2000-22FF'})):
                for wt in (400,500,600,700):
                    for sb,ur in subs.items():
                        css+="@font-face{font-family:'%s';font-weight:%d;src:url(https://fonts.gstatic.com/%s/%s-%s-%d-normal.woff2);unicode-range:%s}\n"%(fam,wt,d,d,sb,wt,ur)
            r.fulfill(body=css,content_type='text/css',headers={'access-control-allow-origin':'*'})
        elif 'gstatic' in u:
            import os
            f='/home/claude/t/node_modules/@fontsource/'+u.split('gstatic.com/')[1].replace('/','/files/',1)
            r.fulfill(path=f,content_type='font/woff2',headers={'access-control-allow-origin':'*'}) if os.path.exists(f) else r.abort()
        else: r.abort()
    pg.route('**/*',rt); pg.add_init_script('window.__manual=true')
    t=time.time(); pg.goto('file:///home/claude/dwarka-drive/index.html',wait_until='commit')
    try: pg.wait_for_function("(window.__game&&__game.mode==='menu'&&document.getElementById('load').classList.contains('done'))||document.getElementById('hint').textContent.includes('went wrong')",timeout=240000)
    except Exception as e: print('TIMEOUT',str(e)[:200], pg.evaluate("document.getElementById('hint').textContent"))
    print('load s',round(time.time()-t,1)); print('\n'.join(errs[:12])); return b,pg,errs
