import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Chef")'); await pg.wait_for_timeout(400)
        ph = phone(pg)
        await shot(pg, 'c_dash'); print((await text(pg))[:250].replace('\n',' | '))
        await ph.locator('button:has-text("Tolu A.")').first.click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_req')
        b0 = await ph.locator('text=Tick').count(); print('tick btn', b0)
        await ph.locator('text=I have read and can follow all of them').click()
        await ph.locator('text=Sign and accept').click(); await pg.wait_for_timeout(500)
        print('job:', (await text(pg))[:200].replace('\n',' | '))
        await shot(pg, 'c_job1')
        await ph.locator('text=Start from a basic list').click()
        await ph.locator('input[aria-label="Ingredient name"]').fill('Peanut oil')
        await ph.locator('text=Add to list').click(); await pg.wait_for_timeout(200)
        await shot(pg, 'c_conflict')
        print('conflict:', 'Send for customer approval' in await text(pg), await ph.locator('text=Send for customer approval').is_disabled())
        await ph.locator('button[aria-label="Remove Peanut oil"]').click()
        await ph.locator('text=Send for customer approval').click(); await pg.wait_for_timeout(400)
        print('after submit:', (await text(pg))[:160].replace('\n',' | '))
        for t in ['Jobs','Earnings','Profile']:
            await ph.locator(f'.tabbar >> text={t}').click(); await pg.wait_for_timeout(250); print(t, 'ok')
        await ph.locator('text=Availability').click(); await pg.wait_for_timeout(250); await shot(pg,'c_avail')
        await ph.locator('.iconbtn[aria-label="Go back"]').click() if await ph.locator('.iconbtn[aria-label="Go back"]').count() else None
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
