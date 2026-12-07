import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Courier")'); await pg.wait_for_timeout(400)
        ph = phone(pg)
        await shot(pg,'k_dash'); print((await text(pg))[:300].replace('\n',' | '))
        await ph.locator('button:has-text("Accept")').first.click(); await pg.wait_for_timeout(400)
        await shot(pg,'k_act0'); print((await text(pg))[:200].replace('\n',' | '))
        for i in range(4):
            btn = ph.locator('.btn:not(.sec)').first
            await btn.click(); await pg.wait_for_timeout(300)
            print(i, (await text(pg))[:90].replace('\n',' | '))
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
