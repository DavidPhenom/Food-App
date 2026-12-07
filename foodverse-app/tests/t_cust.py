import asyncio
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        await pg.click('.seg button:has-text("Customer")'); await pg.wait_for_timeout(400)
        ph = phone(pg); await shot(pg,'u_home')
        print((await text(pg))[:200].replace('\n',' | '))
        await pg.check('.side input[type=checkbox]')
        await ph.locator('button[aria-label="Search dishes"]').click(); await pg.wait_for_timeout(200)
        await ph.locator('input[aria-label="Search"]').fill('high protein no shellfish under 8000'); await pg.wait_for_timeout(200); await shot(pg,'u_search')
        await ph.locator('button[aria-label^="Open "]').first.click(); await pg.wait_for_timeout(300); await shot(pg,'u_detail')
        await ph.locator('.btn:has-text("Add to cart")').click(); await pg.wait_for_timeout(300)
        print('cart:', (await text(pg))[:160].replace('\n',' | ')); await shot(pg,'u_cart')
        await ph.locator('.btn:has-text("Checkout")').click(); await pg.wait_for_timeout(300)
        await ph.locator('.btn:has-text("Place order")').click(); await pg.wait_for_timeout(1500)
        print('conf:', (await text(pg))[:120].replace('\n',' | '))
        await ph.locator('.btn:has-text("Track order")').click(); await pg.wait_for_timeout(300)
        for i in range(12):
            await pg.wait_for_timeout(5000); t=await text(pg)
            if 'Enjoy your meal' in t: break
        print('track:', t[:200].replace('\n',' | ')); await shot(pg,'u_track')
        await ph.locator('.btn:has-text("Rate this order")').click(); await pg.wait_for_timeout(200)
        await ph.locator('[aria-label*="star"]').nth(4).click()
        await ph.locator('.btn:has-text("Submit rating")').click(); await pg.wait_for_timeout(300)
        print('rated:', (await text(pg))[:100].replace('\n',' | '))
        await pg.click('.side li button:has-text("Profile")'); await pg.wait_for_timeout(300)
        for t_ in ['Addresses','Payment methods','Favourites','Settings']:
            await ph.locator(f'.listrow:has-text("{t_}")').first.click(); await pg.wait_for_timeout(250); print(t_, 'ok')
            await ph.locator('.iconbtn[aria-label="Go back"]').first.click(); await pg.wait_for_timeout(200)
        await shot(pg,'u_profile')
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
