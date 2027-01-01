// Warm-up set (both people, skippable, never counts), Reset exercise and Restart workout.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('[aria-label="Workout menu"]'); ok(await page.locator('.menu >> text=Restart workout').count() === 1 && await page.locator('.menu >> text=Workout note').count() === 1, 'menu: note and Restart workout'); await page.click('[aria-label="Close"]');
await page.click('.exrow >> text=Clamshell'); ok(await page.locator('.warmrow').count() === 0, 'korekcijske: no warm-up'); await page.click('.backbtn');
await page.click('.exrow >> text=Barbell back squat').catch(() => page.click('.exrow >> nth=4'));
ok(await page.locator('.warmrow').count() === 1, 'squat: warm-up row');
ok(await page.locator('[aria-label="Warm-up weight"]').inputValue() === '42.5', 'warm-up 42.5 kg for 85 kg');
await page.waitForTimeout(700); await page.locator('.warmrow').screenshot({ path: 'test/warm-row.png' });
await page.click('[aria-label="Mark warm-up done"]'); ok(await page.locator('.warmrow.d').count() === 1, 'warm-up ticks');
ok(await page.locator('.timermini').count() === 0, 'warm-up does not start the rest timer');
await page.click('[aria-label="Warm-up done. Tap to undo"]'); await page.click('[aria-label="Skip warm-up"]'); ok(await page.locator('text=Warm-up skipped').count() === 1, 'warm-up can be skipped');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click();
await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
ok(await page.locator('.setrow:not(.warmrow) .tick.on').count() === 0 && await page.locator('text=Warm-up skipped').count() === 0, 'Reset exercise clears sets and warm-up');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.click('.backbtn');
await page.screenshot({ path: '/tmp/r1.png' }); await page.click('[aria-label="Workout menu"]'); await page.click('.menu >> text=Restart workout'); await page.click('.sheet button >> text=Restart workout'); await page.waitForTimeout(300);
ok(await page.locator('text=Start workout').count() === 1, 'Restart: back to Start workout');
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_v1')).wk);
ok(!st.startedAt && st.ex.every(x => x.rows.every(r => !r.done)), 'Restart: no sets done, timer cleared');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); process.exit(fails ? 1 : 0);
