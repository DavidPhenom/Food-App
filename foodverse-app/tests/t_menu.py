import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Restaurant")'); ph=phone(pg)
        await ph.locator('.tabbar >> text=Menu').click(); await pg.wait_for_timeout(300)
        await ph.locator('button[aria-label="Edit Moi Moi Supreme"]').click(); await pg.wait_for_timeout(300)
        print((await text(pg))[:120].replace('\n',' | '))
        await pg.click('.seg button:has-text("Customer")'); await pg.wait_for_timeout(300)
        await ph.locator('.tabbar >> text=Chefs').click(); await pg.wait_for_timeout(300)
        await ph.locator('button[aria-label="Open Chef Ifeanyi Eze"]').click(); await pg.wait_for_timeout(300)
        print((await text(pg))[:100].replace('\n',' | '))
        print(errs); await b.close()
asyncio.run(main())
