// Pressing the keyboard Enter/arrow key in a set field applies the value like tapping outside.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
const run = async how => {
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('text=Open workout'); await page.click('text=Start workout'); await page.click('text=Barbell back squat');
  const w2 = page.locator('.setrow:not(.warmrow) input').nth(3); await w2.fill('39');
  if (how === 'enter') await w2.press('Enter'); else await w2.blur();
  await page.waitForTimeout(200);
  return { focused: await w2.evaluate(e => document.activeElement === e), w3: await page.locator('.setrow:not(.warmrow) input').nth(5).inputValue(), saved: await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('gym_v1')).wk).includes('"39"')) };
};
const byBlur = await run('blur'), byEnter = await run('enter');
ok(!byEnter.focused, 'Enter closes the field');
ok(byEnter.w3 === byBlur.w3, 'Enter applies weight same as tapping out (set 3 = ' + byEnter.w3 + ')');
ok(byEnter.saved, 'weight 39 saved');
ok(await page.locator('.setrow:not(.warmrow) input').nth(3).getAttribute('enterkeyhint') === 'done', 'keyboard shows Done key');
ok(errs.length === 0, 'no page errors');
await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
