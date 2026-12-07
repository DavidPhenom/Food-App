import asyncio, sys, re
from playwright.async_api import async_playwright
from common import *
ROLE = sys.argv[1]
ONLY = sys.argv[2] if len(sys.argv) > 2 else None
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        ph = phone(pg)
        async def login():
            await pg.click(f'.seg button:has-text("{ROLE}")'); await pg.wait_for_timeout(250)
        await login()
        names = await pg.locator('.side li button').all_inner_texts()
        dead = []; n = 0
        for name in [n_ for n_ in names if not ONLY or re.search(ONLY, n_)]:
            await login()
            await pg.click(f'.side li button:has-text("{name}")'); await pg.wait_for_timeout(250)
            cnt = await ph.locator('button:visible, a:visible, [role=checkbox]:visible').count()
            for i in range(cnt):
                if not await pg.locator('.side li button').count():
                    await pg.reload(); await pg.wait_for_timeout(300); await login()
                await pg.click(f'.side li button:has-text("{name}")'); await pg.wait_for_timeout(150)
                els = ph.locator('button:visible, a:visible, [role=checkbox]:visible')
                if await els.count() <= i: break
                el = els.nth(i)
                try:
                    label = ((await el.get_attribute('aria-label')) or (await el.inner_text()) or '').strip().replace('\n',' ')[:40]
                    if await el.is_disabled(): continue
                    before = await ph.inner_html()
                    e0 = len(errs)
                    await el.scroll_into_view_if_needed(timeout=1500); await el.click(timeout=2000); n += 1
                    await pg.wait_for_timeout(120)
                    after = await ph.inner_html()
                    if len(errs) > e0: dead.append((name, i, label, 'ERROR ' + errs[-1][:100]))
                    elif after == before: dead.append((name, i, label, 'no change'))
                except Exception as ex:
                    dead.append((name, i, 'click-fail', str(ex)[:80]))
        print(ROLE, 'clicks', n)
        for d in dead: print('  ', d)
        print('ERRS', errs[:5])
        await b.close()
asyncio.run(main())
