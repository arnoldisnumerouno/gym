// The selected choice must be clearly different from the others (yellow), and tapping another one moves it.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), page = await (await br.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
await page.goto('http://localhost:4173/gym/'); await page.click('.navb >> text=Profile'); await page.waitForTimeout(400);
const bg = t => page.locator('.chip', { hasText: new RegExp('^' + t + '$') }).evaluateAll(l => l.map(b => getComputedStyle(b).backgroundColor === 'rgb(255, 214, 0)'));
ok((await bg('Beep'))[0] && !(await bg('Off'))[0], 'Beep is on and yellow, Off is not');
await page.locator('.chip', { hasText: /^Off$/ }).first().click(); await page.waitForTimeout(100); ok(!(await bg('Beep'))[0] && (await bg('Off'))[0], 'tap Off: yellow moves');
await page.locator('.chip', { hasText: /^Beep$/ }).click(); await page.locator('.card', { hasText: 'Rest timer sound' }).last().screenshot({ path: '/tmp/c1.png' });
await page.screenshot({ path: '/tmp/c0.png' });
await page.click('.navb >> text=Home'); await page.click('text=Open workout'); await page.locator('.exrow').nth(3).click(); await page.click('.restchip'); await page.waitForTimeout(500);
ok(await page.locator('.restcard .chip-on').count() === 1, 'one rest time is picked');
await page.locator('.restcard').screenshot({ path: '/tmp/c2.png' });
await br.close(); process.exit(fails ? 1 : 0);
