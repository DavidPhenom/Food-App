import asyncio, os, sys, json
from playwright.async_api import async_playwright
URL = os.environ.get('FV_URL', 'file:///home/claude/fv/app/dist-single/index.html')
SHOTS = '/tmp/claude-0/-home-claude/fc653d7f-7788-5bdf-a3fe-ac6dd346c939/scratchpad/shots'
async def open_page(p, w=1280, h=900):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'Failed to load' not in m.text and 'ERR_TUNNEL' not in m.text else None)
    await pg.goto(URL)
    await pg.wait_for_timeout(400)
    return b, pg, errs
def phone(pg): return pg.locator('.phone')
async def shot(pg, name): await phone(pg).screenshot(path=f'{SHOTS}/{name}.png')
async def text(pg): return await phone(pg).inner_text()
