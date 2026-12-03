"""UI test: one phone plays a full offline match against 3 CPUs."""
import sys, time, random
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5056/'
OUT = '/home/claude/kk/shots/cpu-'
rng = random.Random(5)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 412, 'height': 892}, device_scale_factor=2)
    ctx.add_init_script("localStorage.setItem('kk_lang','ar'); localStorage.setItem('kk_server','http://127.0.0.1:1')")
    p = ctx.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(URL); p.wait_for_selector('#nm'); p.fill('#nm', 'أبو الحسن')
    p.screenshot(path=OUT + '1-home.png')
    p.click('text=العب ضد الكمبيوتر'); time.sleep(1)
    p.screenshot(path=OUT + '2-start.png')
    t0 = time.time(); shot_def = False
    while time.time() - t0 < 600:
        if p.locator('text=/المنتصر|تعادل/').count():
            time.sleep(1.5); p.screenshot(path=OUT + '4-over.png'); print('over'); break
        if p.locator('.sheet .btn.danger').count():
            if p.locator('.sheet .kcard').count() > 1: p.locator('.sheet .kcard').nth(1).click()
            if not shot_def: p.screenshot(path=OUT + '3-defend.png'); shot_def = True
            if p.locator('.sheet .btn:not(.danger):not(.ghost)').count(): p.locator('.sheet .btn:not(.danger):not(.ghost)').first.click()
            else: p.locator('.sheet .btn.danger').click()
            time.sleep(.3); continue
        if p.locator('text=خليها تمشي').count(): p.click('text=خليها تمشي'); continue
        pass_btn = p.locator('.btn.danger.sm')
        if pass_btn.count():
            if p.locator('text=العب بطاقة عشوائية').count(): p.click('text=العب بطاقة عشوائية'); continue
            cards = p.locator('.screen > div > .kcard'); n = cards.count(); done = False
            for ci in rng.sample(range(n), n):
                cards.nth(ci).click()
                foes = p.locator('button[data-pid]:not([disabled])')
                if foes.count(): foes.nth(rng.randrange(foes.count())).click()
                main = p.locator('.col > .btn:not(.ghost):not(.danger)').first
                if main.is_enabled(): main.click(); done = True; break
                cards.nth(ci).click()
            if not done: pass_btn.click()
            time.sleep(.5); continue
        time.sleep(.4)
    else:
        p.screenshot(path=OUT + '4-stuck.png'); print('TIMEOUT')
    print('errors', errs[:5], 'secs', int(time.time() - t0))
    b.close()
