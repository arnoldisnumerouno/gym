// No button may show the browser's own frame or font (history rows did, 31.12.2026).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), page = await (await br.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1'));
await page.goto('http://localhost:4173/gym/'); await page.waitForSelector('.navb');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')), h = (n, i) => ({ ts: Date.now() - i * 864e5, key: '1_' + i, name: n, date: 'Thu 31.12.', dur: '65:12', sets: 25, synced: true, err: '' }); s.history = [h('Tjedan 2 · Dan 1', 0), h('Tjedan 1 · Dan 4', 1), { ...h('Tjedan 1 · Dan 3', 2), skip: true, reason: 'No time' }]; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.navb');
const bad = () => page.evaluate(() => [...document.querySelectorAll('button')].filter(b => { const c = getComputedStyle(b); return /outset/.test(c.borderStyle) || (b.innerText.trim() && !/Barlow|Bebas/.test(c.fontFamily)); }).map(b => b.className + ':' + b.innerText.slice(0, 20)));
for (const t of ['Home', 'Plans', 'Exercises', 'Market', 'Profile']) { await page.click('.navb >> text=' + t); await page.waitForTimeout(300); const b = await bad(); ok(!b.length, t + ' ' + b.join(' | ')); }
await page.locator('.histrow').first().scrollIntoViewIfNeeded(); const x = await page.evaluate(() => [...document.querySelectorAll('.histrow')].map(r => [r, r.firstElementChild.firstElementChild].map(e => Math.round(e.getBoundingClientRect().left)).join()));
ok(new Set(x).size === 1 && x[0].split(',')[0] === x[0].split(',')[1], 'all rows start on the same line ' + x.join(' ')); await page.locator('.card:has(.histrow)').screenshot({ path: '/tmp/hist.png' });
await page.click('.navb >> text=Home'); await page.click('text=Open workout'); await page.waitForTimeout(300); ok(!(await bad()).length, 'workout ' + (await bad()).join(' | '));
await page.locator('.exrow').first().click(); await page.waitForTimeout(300); ok(!(await bad()).length, 'exercise ' + (await bad()).join(' | '));
await br.close(); process.exit(fails ? 1 : 0);
