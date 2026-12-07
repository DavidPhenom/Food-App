import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Restaurant")'); await pg.wait_for_timeout(400)
        ph = phone(pg)
        print((await text(pg))[:200].replace('\n',' | '))
        await ph.locator('button:has-text("Accept")').first.click(); await pg.wait_for_timeout(200)
        await ph.locator('.sheet .btn:has-text("Accept order")').click(); await pg.wait_for_timeout(300)
        await ph.locator('.seg button, .segc button:has-text("Preparing")').first.click() if False else None
        await ph.locator('.segc button:has-text("Preparing")').click(); await pg.wait_for_timeout(200)
        print('prep:', (await text(pg))[300:500].replace('\n',' | '))
        await ph.locator('button:has-text("Mark ready")').first.click(); await pg.wait_for_timeout(200)
        await ph.locator('.tabbar >> text=Menu').click(); await pg.wait_for_timeout(300); await shot(pg,'r_menu')
        await ph.locator('button[aria-label="Add a dish"]').click(); await pg.wait_for_timeout(200)
        await ph.locator('text=Continue').click(); await pg.wait_for_timeout(200)
        print('validation:', 'Give the dish a name.' in await text(pg))
        await ph.locator('input[aria-label="Dish name"]').fill('Test Dish')
        await ph.locator('input[aria-label="Price"]').fill('4500')
        await ph.locator('textarea[aria-label="Description"]').fill('A test dish for checking')
        await ph.locator('text=Continue').click(); await pg.wait_for_timeout(200)
        await shot(pg,'r_edit2')
        await ph.locator('.btn:has-text("Save dish")').click(); await pg.wait_for_timeout(300)
        print((await text(pg))[:120].replace('\n',' | '))
        await ph.locator('.btn:has-text("Back to menu")').click(); await pg.wait_for_timeout(200)
        await ph.locator('.tabbar >> text=Analytics').click(); await pg.wait_for_timeout(300); await shot(pg,'r_an')
        await ph.locator('.tabbar >> text=Settings').click(); await pg.wait_for_timeout(200)
        for t in ['Opening hours','Team','Reviews','Restaurant profile']:
            await ph.locator(f'.listrow:has-text("{t}")').first.click(); await pg.wait_for_timeout(250); print(t,'ok'); 
            await ph.locator('.iconbtn[aria-label="Go back"]').first.click(); await pg.wait_for_timeout(200)
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
