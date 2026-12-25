"""Plays through real drags in Chrome. Pictures go to the folder given first.
python play.test.py out levels 0/6   every sixth level, from the first drag to the card
python play.test.py out tools        tutorial, undo, hints, holes, doors, keyboard, list, saves
python play.test.py out sizes        window sizes
python play.test.py out speed        frame times on a slowed down processor"""
import json,sys,os,threading,importlib.util
from playwright.sync_api import sync_playwright
out=sys.argv[1];what=sys.argv[2];os.makedirs(out,exist_ok=True)
levels=json.load(open('levels.json',encoding='utf8'))
spec=importlib.util.spec_from_file_location('serve','../pawkit/serve.py');serve=importlib.util.module_from_spec(spec);spec.loader.exec_module(serve)
server=serve.Server(('127.0.0.1',0),serve.Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_address[1]}/pawyarn/'
size=lambda l:l['n']**2-len(l.get('gaps',[]))
def spot(page,n,i):
    b=page.locator('#board').bounding_box();u=b['width']/n
    return b['x']+(i%n+.5)*u,b['y']+(i//n+.5)*u
def drag(page,n,cells,steps=3):
    page.mouse.move(*spot(page,n,cells[0]));page.mouse.down()
    for i in cells[1:]:page.mouse.move(*spot(page,n,i),steps=steps)
    page.mouse.up()
def runs(l,a,b):
    """Parts of the way between two steps. The ball is picked up again behind a hole."""
    way=l['way'];pairs={tuple(h) for h in l.get('holes',[])};parts=[[way[a]]]
    for k in range(a+1,b):
        if (way[k-1],way[k]) in pairs:parts.append([way[k]])
        else:parts[-1].append(way[k])
    return parts
def play(page,l,a,b):
    for part in runs(l,a,b):
        if len(part)>1:drag(page,l['n'],part)
        page.wait_for_timeout(30)
score=lambda page:page.locator('#score').inner_text()
def expect(page,want):
    assert score(page).startswith(f'{want} '),(want,score(page))
def fresh(browser,save=None,view=(390,844),zh=True,**kw):
    page=browser.new_context(viewport=dict(width=view[0],height=view[1]),locale='zh-CN',device_scale_factor=2,**kw).new_page()
    page.errors=[];page.on('pageerror',lambda e:page.errors.append(str(e)));page.on('console',lambda m:m.type=='error' and page.errors.append(m.text))
    if save is not None:page.add_init_script("if(!localStorage.getItem('pawyarn.v2'))localStorage.setItem('pawyarn.v2',"+json.dumps(json.dumps(dict(zh=zh,muted=True,music=False,taught=True,**save)))+")")
    page.goto(url);page.wait_for_timeout(1000)
    return page
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--enable-gpu','--use-angle=d3d11'])
    if what=='levels':
        part,count=map(int,sys.argv[3].split('/'));todo=list(range(part,len(levels),count))
        page=None
        for k in todo:
            l=levels[k];total=size(l);half=total*3//5
            if page:page.context.close()
            page=fresh(browser,dict(index=k));assert score(page)==f'1 / {total}'
            # Never stop halfway through a hole.
            if any(l['way'][half-1]==h[0] for h in l.get('holes',[])):half+=1
            play(page,l,0,half);expect(page,half)
            page.wait_for_timeout(500);page.screenshot(path=f'{out}/mid{k+1}.png')
            play(page,l,half-1,total);expect(page,total)
            page.wait_for_selector('section.over',timeout=9000);page.wait_for_timeout(500);page.screenshot(path=f'{out}/won{k+1}.png')
            assert not page.errors,(k,page.errors)
        print('played',len(todo),'levels')
    if what=='tools':
        page=fresh(browser);page.wait_for_timeout(1300);page.screenshot(path=out+'/hand.png');play(page,levels[0],0,size(levels[0]))
        page.wait_for_selector('section.over',timeout=9000);page.click('#card .go');page.wait_for_timeout(800);assert page.locator('#level').inner_text()=='第 2 关'
        first=lambda place:next(i for i,l in enumerate(levels) if l['place']==place)
        k=first(6)+6;l=levels[k];n,way=l['n'],l['way'];page=fresh(browser,dict(index=k))
        play(page,l,0,12);expect(page,12)
        drag(page,n,[way[11],way[10],way[9]]);expect(page,10)
        page.mouse.click(*spot(page,n,way[4]));expect(page,5)
        page.click('#undo');expect(page,10);page.click('#reset');expect(page,1);page.click('#undo');expect(page,10)
        for j in range(3):page.click('#hint');page.wait_for_timeout(400);page.screenshot(path=f'{out}/hint{j+1}.png')
        page.reload();page.wait_for_timeout(900);expect(page,10)
        page.click('#lang');page.click('#help');page.wait_for_timeout(500);page.screenshot(path=out+'/help.png');page.click('#close');page.click('#reset');page.focus('#board')
        for a,b in zip(way,way[1:]):page.keyboard.press({1:'ArrowRight',-1:'ArrowLeft',n:'ArrowDown',-n:'ArrowUp'}[b-a])
        page.wait_for_selector('section.over',timeout=9000);assert not page.errors,page.errors
        # Through a hole and back again.
        k=first(10);l=levels[k];n,way=l['n'],l['way'];page=fresh(browser,dict(index=k));page.screenshot(path=out+'/holes.png')
        at=way.index(l['holes'][0][0]);drag(page,n,way[:at+1]);expect(page,at+2);page.wait_for_timeout(600);page.screenshot(path=out+'/through.png')
        page.mouse.click(*spot(page,n,way[at]));expect(page,at)          # tapping the entrance leaves the hole
        page.focus('#board');step={1:'ArrowRight',-1:'ArrowLeft',n:'ArrowDown',-n:'ArrowUp'}[way[at]-way[at-1]]
        page.keyboard.press(step);expect(page,at+2);page.keyboard.press('Backspace');expect(page,at)
        # A door opens in one direction only.
        for k in range(first(8),first(9)):
            l=levels[k];n,way=l['n'],l['way'];hit=next(((a,b) for a,b in l['doors'] if b in way[:-1] and a not in way[:way.index(b)+1]),None)
            if hit:break
        page=fresh(browser,dict(index=k));page.screenshot(path=out+'/doors.png');at=way.index(hit[1]);play(page,l,0,at+1);expect(page,at+1)
        drag(page,n,[hit[1],hit[0]]);expect(page,at+1);print('door says:',page.locator('#note').inner_text())
        # A broken save starts afresh, a full one shows the quilt.
        games={str(i):dict(path=l['way'],done=True) for i,l in enumerate(levels) if i<99};games['99']=dict(path=[3,999,4])
        page=fresh(browser,dict(index=99,games=games));expect(page,1);page.click('#levels')
        for j in range(7):
            page.locator('.spots button').nth(j).click();page.wait_for_timeout(250);page.screenshot(path=f'{out}/list{j}.png')
        page.click('#close');play(page,levels[99],0,size(levels[99]));page.wait_for_selector('section.over',timeout=9000);page.wait_for_timeout(500);page.screenshot(path=out+'/all.png')
        assert '100' in page.locator('#card h2').inner_text() and not page.errors,page.errors
        print('tools work')
    if what=='speed':
        page=fresh(browser,dict(index=99));c=page.context.new_cdp_session(page);c.send('Emulation.setCPUThrottlingRate',dict(rate=4))
        page.evaluate("()=>{window.t=[];let l=performance.now();const f=n=>{t.push(n-l);l=n;requestAnimationFrame(f)};requestAnimationFrame(f)}")
        play(page,levels[99],0,size(levels[99])-6)
        t=sorted(page.evaluate('t'));print('frames',len(t),'median',round(t[len(t)//2],1),'p95',round(t[int(len(t)*.95)],1),'max',round(t[-1],1))
        page.evaluate('window.t0=performance.now()');page.click('#hint');print('hint took',round(page.evaluate('performance.now()-t0')),'ms')
    if what=='sizes':
        for w,h in [(320,568),(360,640),(768,1024),(1280,720),(1920,1080),(844,390)]:
            half=size(levels[99])//2
            if any(levels[99]['way'][half-1]==x[0] for x in levels[99].get('holes',[])):half+=1
            page=fresh(browser,dict(index=99,games={'99':dict(path=levels[99]['way'][:half])}),(w,h));page.click('#hint');page.wait_for_timeout(400);page.screenshot(path=f'{out}/size{w}.png')
            wide=page.evaluate('document.documentElement.scrollWidth-innerWidth');assert wide<=0 and not page.errors,(w,h,wide,page.errors)
            page.context.close()
        print('sizes fit')
    browser.close()
