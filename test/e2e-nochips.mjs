// Workout screen has no week/day buttons; Plans is where you pick another day.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForSelector('text=Open workout');
await page.click('text=Open workout');
const noChips = async () => (await page.locator('.scroll .chip.tall').count()) === 0;
ok(await noChips(), 'no week/day buttons before start');
await page.click('text=Start workout');
ok(await noChips(), 'no week/day buttons after start');
ok(await page.locator('text=/in progress|not done/').count() === 0, 'no day status labels');
ok(/Snaga/.test(await page.locator('.wkhead').innerText()), 'header shows week name');
await page.screenshot({ path: 'test/nochips-workout.png' });
await page.click('text=Home');
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.locator('.card', { hasText: 'Snaga' }).first().click();
await page.locator('button', { hasText: /^Open Dan 2$/ }).click();
ok(/DAN 2/i.test(await page.locator('.wkhead .disp').innerText()), 'Plans > Open Dan 2 opens Dan 2');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
