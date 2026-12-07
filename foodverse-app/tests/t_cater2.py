import asyncio, json
from playwright.async_api import async_playwright
from common import *
async def main():
    async with async_playwright() as p:
        b, pg, errs = await open_page(p)
        ph = phone(pg)
        async def role(r): await pg.click(f'.seg button:has-text("{r}")'); await pg.wait_for_timeout(350)
        async def state(): return json.loads(await pg.evaluate("localStorage.getItem('fv.state.v3')"))
        # restaurant sees seeded enquiry
        await role('Restaurant')
        print('orders card:', 'Catering enquiries' in await text(pg), '|', [l for l in (await text(pg)).split('\n') if 'new ·' in l])
        await ph.locator('button:has-text("Catering enquiries")').first.click(); await pg.wait_for_timeout(300)
        await shot(pg, 'r_list')
        await ph.locator('button[aria-label="Open enquiry CT-30244"]').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'r_enq')
        print('accept disabled until ticked:', await ph.locator('.btn:has-text("Accept and sign")').is_disabled())
        await ph.locator('button:has-text("Tick all")').click()
        await ph.locator('.btn:has-text("Accept and sign")').click(); await pg.wait_for_timeout(400)
        st = await state(); c = [x for x in st['caterings'] if x['id']=='CT-30244'][0]; print('accepted:', c['status'], c['escrow'], 'balance', st['rest']['balance'])
        await shot(pg, 'r_menu')
        # menu: package 'royal' has Egusi(shellfish) fine; nuts: Chin chin? try submit
        await ph.locator('.btn:has-text("Send menu for approval")').click(); await pg.wait_for_timeout(400)
        c = [x for x in (await state())['caterings'] if x['id']=='CT-30244'][0]; print('menu status:', c['status'], [d['name'] for d in c['menu']['list']])
        print('t:', (await text(pg))[:0])
        # customer cancel flow on a new royal request
        await role('Customer')
        await ph.locator('.tabbar >> text=Chefs').click(); await pg.wait_for_timeout(200)
        await ph.locator('.segc button:has-text("Caterers")').click(); await pg.wait_for_timeout(200)
        await ph.locator('button[aria-label="Open Royal Taste Catering"]').click(); await pg.wait_for_timeout(200)
        await ph.locator('.btn:has-text("Plan an event")').click(); await pg.wait_for_timeout(200)
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(200)
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(200)
        await ph.locator('.btn:has-text("Continue")').click(); await pg.wait_for_timeout(300)
        await ph.locator('[role=checkbox]').last.click(); await ph.locator('.btn:has-text("Sign and send request")').click(); await pg.wait_for_timeout(500)
        st = await state(); nb = st['caterings'][0]; print('new royal:', nb['id'], nb['status'], 'restaurant notif:', st['notifs']['restaurant'][0]['title'])
        await ph.locator('text=Cancel event').click(); await pg.wait_for_timeout(300)
        await ph.locator('.sheet .btn:has-text("Cancel event"), .btn:has-text("Cancel event")').last.click(); await pg.wait_for_timeout(400)
        nb = (await state())['caterings'][0]; print('cancelled:', nb['status'], nb['escrow'])
        # customer list tabs
        await ph.locator('button[aria-label="Go back"]').first.click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_list'); print('list:', (await text(pg))[:300].replace('\n',' | '))
        # dispute path via Bellfield past booking? open completed seeded and view contract
        await ph.locator('.segc button:has-text("Past")').click(); await pg.wait_for_timeout(200)
        await ph.locator('button:has-text("CT-30112")').click(); await pg.wait_for_timeout(300)
        await shot(pg, 'c_past'); await ph.locator('text=Contract and ledger').click(); await pg.wait_for_timeout(300)
        await ph.locator('.segc button:has-text("Ledger")').click(); await pg.wait_for_timeout(300)
        print('ledger ok:', 'Chain verified' in await text(pg)); await shot(pg, 'c_ledger')
        # old-state backfill: remove caterings and reload
        await pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('fv.state.v3'));delete s.caterings;delete s.ui.caterer;localStorage.setItem('fv.state.v3',JSON.stringify(s))})()")
        await pg.reload(); await pg.wait_for_timeout(500)
        await role('Customer'); print('backfill loaded:', len((await state()).get('caterings', [])) )
        print('errors:', errs[:5]); await b.close()
asyncio.run(main())
