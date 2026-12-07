import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Customer")'); await pg.wait_for_timeout(300)
        ph = phone(pg)
        await ph.locator('.tabbar >> text=Chefs').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'h_chefs')
        print('chefs:', (await text(pg))[:300].replace('\n',' | '))
        await ph.locator('button[aria-label="Open Chef Amaka Obi"]').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'h_chef')
        await ph.locator('text=Hire Amaka').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'h_step1')
        await ph.locator('text=Continue').click(); await pg.wait_for_timeout(200)
        await ph.locator('.chip:has-text("Jollof rice")').click()
        await shot(pg, 'h_step2')
        await ph.locator('text=Continue').click(); await pg.wait_for_timeout(200)
        await shot(pg, 'h_step3')
        await ph.locator('text=Continue').click(); await pg.wait_for_timeout(300)
        await ph.locator('[role=checkbox]').last.click()
        await shot(pg, 'h_step4')
        await ph.locator('text=Sign and send request').click(); await pg.wait_for_timeout(500)
        await shot(pg, 'h_booking0')
        print('booking:', (await text(pg))[:400].replace('\n',' | '))
        # auto-play
        await pg.check('.side input[type=checkbox]'); 
        for i in range(8):
            await pg.wait_for_timeout(5000)
            t = await text(pg)
            if 'Approve the ingredient list' in t: break
        await shot(pg, 'h_ing')
        print('after wait:', t[:300].replace('\n',' | '))
        await ph.locator('[role=checkbox]').click()
        await ph.locator('button:has-text("Approve")').first.click(); await pg.wait_for_timeout(500)
        for i in range(14):
            await pg.wait_for_timeout(5000)
            t = await text(pg)
            if 'Everything matched' in t: break
        await shot(pg, 'h_deliv')
        print('late:', t[:200].replace('\n',' | '))
        await ph.locator('text=Everything matched').click(); await pg.wait_for_timeout(400)
        await shot(pg, 'h_review')
        await ph.locator('button[aria-label="5 stars"], .iconbtn').first.click() if False else None
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
