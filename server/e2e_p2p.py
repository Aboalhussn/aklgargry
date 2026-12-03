"""UI end-to-end: 3 phones play a match through the real client. Screenshots to /home/claude/kk/shots."""
import sys, time, random
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:5056/'
OUT = '/home/claude/kk/shots/p2p-'
LANGS = sys.argv[1:] or ['ar']
rng = random.Random(3)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    pages = []
    for i, nm in enumerate(['أبو الحسن', 'سجاد', 'أحمد']):
        ctx = b.new_context(viewport={'width': 412, 'height': 892}, device_scale_factor=2)
        ctx.add_init_script(f"localStorage.setItem('kk_lang','{LANGS[0]}'); localStorage.setItem('kk_peer_host','127.0.0.1:9000'); localStorage.removeItem('kk_server')")
        p = ctx.new_page(); p.goto(URL); pages.append(p)
        p.on('pageerror', lambda e, i=i: print('PAGEERROR', i, e.stack[:700])); p.on('console', lambda m, i=i: print('CONSOLE', i, m.text) if m.type=='error' else None)
    A = pages[0]
    A.wait_for_selector('#nm'); A.screenshot(path=OUT + '01-home.png')
    A.fill('#nm', 'أبو الحسن' if LANGS[0] == 'ar' else 'Abo Al-Hassan'); A.click('text=/سوّي غرفة|Create a room/')
    A.wait_for_selector('text=/^[A-Z0-9]{5}$/'); code = A.inner_text('span.ltr >> nth=0').strip()
    print('code', code)
    for p, nm in zip(pages[1:], ['Sajjad', 'Ahmed']):
        p.fill('#nm', nm); p.fill('input[aria-label]:not(#nm)', code); p.click('button:has-text("ادخل"), button:has-text("Join")')
    time.sleep(1.5); A.screenshot(path=OUT + '02-lobby.png')
    A.click('.btn:not(.ghost):not(.sm)'); time.sleep(1.5)
    shots = {'turn': False, 'selected': False, 'defend': False, 'fly': False, 'fog': False}
    for it in range(900):
        acted = False
        for idx, p in enumerate(pages):
            if p.locator('.sheet .title', has_text='').count() and p.locator('text=/المنتصر|Victory|Winner|تعادل|Draw/').count():
                continue
            # defend sheet
            if p.locator('.sheet .btn.danger').count():
                if not shots['defend'] and p.locator('.sheet .kcard').count() > 1:
                    p.locator('.sheet .kcard').nth(1).click(); time.sleep(.2)
                    p.screenshot(path=OUT + '05-defend.png'); shots['defend'] = True
                elif p.locator('.sheet .kcard').count() > 1 and rng.random() < .6:
                    p.locator('.sheet .kcard').nth(1).click()
                if p.locator('.sheet .btn:not(.danger):not(.ghost)').count() and rng.random() < .8:
                    p.locator('.sheet .btn:not(.danger):not(.ghost)').first.click()
                else:
                    p.locator('.sheet .btn.danger').click()
                acted = True; time.sleep(.3); continue
            if p.locator('.sheet .btn.ghost', has_text='').count() and p.locator('text=/خليها تمشي|Let it happen/').count():
                p.locator('text=/خليها تمشي|Let it happen/').click(); acted = True; continue
            pass_btn = p.locator('.btn.danger.sm')
            if pass_btn.count() and pass_btn.is_enabled():
                if not shots['turn']:
                    p.screenshot(path=OUT + '03-turn.png'); shots['turn'] = True
                rand = p.locator('text=/العب بطاقة عشوائية|Play a random card/')
                if rand.count():
                    if not shots['fog']: p.screenshot(path=OUT + '08-fog.png'); shots['fog'] = True
                    rand.click(); acted = True; continue
                cards = p.locator('.screen > div > .kcard')
                n = cards.count(); done = False
                order = list(range(n)); rng.shuffle(order)
                for ci in order:
                    cards.nth(ci).click(); time.sleep(.05)
                    foes = p.locator('button[data-pid]:not([disabled])')
                    if foes.count(): foes.nth(rng.randrange(foes.count())).click()
                    main = p.locator('.col > .btn:not(.ghost):not(.danger)').first
                    if main.is_enabled():
                        if not shots['selected']:
                            p.screenshot(path=OUT + '04-selected.png'); shots['selected'] = True
                        main.click(); done = True
                        if not shots['fly']:
                            time.sleep(.35); 
                            for q in pages: pass
                            p.screenshot(path=OUT + '06-fly.png'); shots['fly'] = True
                        break
                    cards.nth(ci).click()  # deselect
                if not done: pass_btn.click()
                acted = True; time.sleep(.4)
        if A.locator('text=/المنتصر|Victory|Winner|تعادل|Draw/').count():
            time.sleep(2); A.screenshot(path=OUT + '07-over.png'); print('over at iter', it); break
        if not acted: time.sleep(.3)
    else:
        print('did not finish'); A.screenshot(path=OUT + '07-stuck.png')
    b.close()
