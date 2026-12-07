import asyncio, json
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        ph = phone(pg)
        async def role(r): await pg.click(f'.seg button:has-text("{r}")'); await pg.wait_for_timeout(350)
        async def state(): return json.loads(await pg.evaluate("localStorage.getItem('fv.state.v3')"))
        await role('Customer')
        await ph.locator('.tabbar >> text=Chefs').click(); await pg.wait_for_timeout(300)
        await ph.locator('.segc button:has-text("Caterers")').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_browse'); print('browse:', (await text(pg))[:260].replace('\n',' | '))
        # size filter
        await ph.locator('.chip:has-text("Grand")').click(); await pg.wait_for_timeout(200)
        t = await text(pg); print('grand filter -> zest hidden:', 'Zest' not in t, '| royal shown:', 'Royal Taste Catering' in t)
        await ph.locator('.chip:has-text("Small")').click(); await pg.wait_for_timeout(200)
        print('small -> bellfield hidden (min 40):', 'Bellfield' not in await text(pg))
        await ph.locator('.chip:has-text("Any size")').click()
        await ph.locator('button[aria-label="Open Bellfield Events Catering"]').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_profile'); print('profile fit:', 'Safe fit' in await text(pg) or 'With controls' in await text(pg))
        await ph.locator('.btn:has-text("Plan an event")').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_step1')
        # guest validation: below min 40
        g = ph.locator('input[aria-label="Number of guests"]'); await g.fill('20'); await pg.wait_for_timeout(200)
        print('min msg:', 'at least 40' in await text(pg))
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(200)
        print('blocked at step1:', 'Step 1 of 4' in await text(pg))
        await ph.locator('.chip:has-text("Large")').click(); await pg.wait_for_timeout(200)
        print('large 120 + discount:', '8% group discount' in await text(pg), (await g.input_value()))
        await ph.locator('.chip:has-text("Wedding")').click()
        await shot(pg, 'c_step1b')
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(300)
        await ph.locator('button:has-text("Plated service")').click()
        await ph.locator('button:has-text("Gold")').click(); await pg.wait_for_timeout(200)
        await ph.locator('[role=switch][aria-label="Drinks package"]').click()
        await shot(pg, 'c_step2'); print('step2 total shown:', (await text(pg))[-120:].replace('\n',' | '))
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_step3'); print('step3 has shellfish prefilled:', 'Shellfish' in await text(pg))
        # add a nut allergy for 4 guests
        await ph.locator('.chip:has-text("Nuts")').click(); await pg.wait_for_timeout(150)
        await shot(pg, 'c_step3b')
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(400)
        t = await text(pg); print('step4 nut clause:', 'ALLERGEN EXCLUSION' in t or 'MUST FOLLOW' in t)
        await ph.locator('[role=checkbox]').last.click()
        await shot(pg, 'c_step4')
        await ph.locator('.btn:has-text("Sign and send request")').click(); await pg.wait_for_timeout(600)
        await shot(pg, 'c_booking0'); print('booking:', (await text(pg))[:300].replace('\n',' | '))
        st = await state(); bk = st['caterings'][0]; print('state:', bk['id'], bk['status'], bk['guests'], bk['price']['total'], bk['escrow'])
        # non-royal caterer auto-responds even without autoplay
        for i in range(6):
            await pg.wait_for_timeout(5000)
            if 'Approve the final menu' in await text(pg): break
        t = await text(pg); print('menu stage:', 'Approve the final menu' in t); await shot(pg, 'c_menu')
        bk = (await state())['caterings'][0]; print('menu list:', [d['name'] for d in bk['menu']['list']], 'escrow', bk['escrow'])
        assert not any('Egusi' in d['name'] for d in bk['menu']['list']), 'shellfish dish leaked'
        await ph.locator('[role=checkbox]').click(); await ph.locator('.btn:has-text("Approve menu")').click(); await pg.wait_for_timeout(400)
        print('approved:', 'You approved' in await text(pg))
        await ph.locator('text=Demo: jump to event day').click(); await pg.wait_for_timeout(300)
        for i in range(6):
            await pg.wait_for_timeout(4000)
            if 'The caterer has finished' in await text(pg): break
        await shot(pg, 'c_served'); print('served:', 'The caterer has finished' in await text(pg))
        await ph.locator('.btn:has-text("Everything matched")').click(); await pg.wait_for_timeout(500)
        await ph.locator('[aria-label*="star" i]').nth(4).click() if await ph.locator('[aria-label*="star" i]').count() else None
        print('review screen:', 'Rate your caterer' in await text(pg))
        await shot(pg, 'c_review')
        bk = (await state())['caterings'][0]; print('final:', bk['status'], bk['escrow'])
        # contract + ledger
        await pg.evaluate("1")
        print('errors:', errs[:5])
        await b.close()
asyncio.run(main())
