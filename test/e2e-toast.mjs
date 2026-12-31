// Toast sits at the bottom above the nav bar and never blocks Back.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForSelector('text=Open workout');
await page.fill('#bwin', '82.4'); await page.click('.card:has(#bwin) >> text=Save');
const t = page.locator('.toast'); await t.waitFor(); await page.waitForTimeout(400);
const b = await t.boundingBox(), nav = await page.locator('.navbar').boundingBox();
ok(b.y > 915 / 2, 'toast in bottom half (y=' + Math.round(b.y) + ')');
ok(b.y + b.height <= nav.y, 'toast above nav bar');
ok(await t.evaluate(e => getComputedStyle(e).pointerEvents) === 'none', 'taps go through toast');
await page.screenshot({ path: 'test/toast-bottom.png' });
await page.click('.navb >> text=Plans', { timeout: 2000 }); ok(await page.locator('.plangal').count() >= 1, 'nav works while toast shows');
await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
