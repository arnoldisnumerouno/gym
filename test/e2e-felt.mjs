// How it felt: asked after each exercise (Aaron default on), shown on the summary, remembered per weight, toggle in Profile.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/aaron-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().method() === 'GET' ? { ok: true, program: PROG } : { ok: true, written: 1 }) }));
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Aaron');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/AARON/exec'); await page.fill('input >> nth=1', 'k');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
// supersets off here: this test checks one exercise at a time (supersets: test/e2e-superset.mjs)
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_aaron_v1')); s.ss = {}; localStorage.setItem('gym_aaron_v1', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('text=Reload program from Sheet');
ok(await page.locator('[aria-label="Ask after each exercise On"].chip-on').count() === 1, 'Aaron: ask after each exercise is On by default');
const session = async (fn) => { await page.click('.navb >> text=Home'); await page.click('text=Open workout'); if (await page.locator('text=Start workout').count()) await page.click('text=Start workout'); await fn(); if (await page.locator('.exscr').count()) await page.click('.backbtn'); await page.click('.finishbtn'); };
// session 1: Day A, leg press 25 kg
await session(async () => {
  await page.click('.exrow >> text=Leg Press'); await page.locator('[aria-label="Set 1 weight"]').fill('25'); await page.locator('[aria-label="Set 1 weight"]').blur();
  ok(await page.locator('.felthint').count() === 0, 'first time: no last-time hint');
  await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); ok(await page.locator('.askfelt').count() === 0, 'not asked before the last set');
  await page.locator(`[aria-label="Mark set ${2} done"], [aria-label^="Set ${2} done. Tap"]`).click(); ok(await page.locator('.askfelt').count() === 1, 'asked after the last set');
  ok(await page.locator('.askfelt').count() === 1 && await page.locator('.nextbtn').count() === 1, 'asked on the screen, Next stays available');
  await page.waitForTimeout(700); await page.screenshot({ path: 'test/felt-ask.png' });
  await page.click('.askfelt .feltb >> text=easy'); ok(await page.locator('.askfelt').count() === 0 && await page.locator('.feltsaved .feltlocked >> text=easy').count() === 1 && await page.locator('.feltsaved .chip').count() === 0, 'easy picked: bar back to Next, answer marked and not tappable');
  await page.waitForTimeout(700); await page.locator('.feltsaved').screenshot({ path: 'test/felt-locked.png' });
  await page.click('.feltsaved >> text=Change'); ok(await page.locator('.feltsaved .chip[aria-pressed=true]').innerText().then(t => /easy/i.test(t)), 'Change opens the choices, easy marked');
  await page.click('.feltsaved .chip >> text=hard'); ok(await page.locator('.feltlocked >> text=hard').count() === 1, 'changed to hard and locked again');
  await page.click('.feltsaved >> text=Change'); await page.click('.feltsaved .chip >> text=easy');
  await page.click('.feltsaved >> text=Change'); await page.click('.feltsaved .chip >> text=easy'); ok(await page.locator('.feltlocked >> text=easy').count() === 1, 'tapping the same answer keeps it');
  await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Effort (RPE)'); const r8 = page.locator('.grid5 .chip', { hasText: '8' }); await r8.click(); await r8.click();
  ok(await r8.getAttribute('aria-pressed') === 'true', 'RPE 8 marked, second tap does not clear it'); await page.waitForTimeout(300); await page.click('text=Save effort');
});
ok(await page.locator('.feltlocked >> text=easy').count() === 1, 'summary shows easy already picked');
await page.screenshot({ path: 'test/felt-summary.png', fullPage: true });
await page.click('text=Save and close'); await page.waitForTimeout(500);
const log = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_aaron_v1')).log['Leg Press']);
ok(log?.felt?.['25']?.f === 'easy', 'log remembers easy at 25 kg ' + JSON.stringify(log?.felt));
await session(async () => {}); await page.click('text=Save and close'); await page.waitForTimeout(400); // Day B
// session 3: Day A again, weight prefilled 25 -> hint
await session(async () => {
  await page.click('.exrow >> text=Leg Press');
  const h = await page.locator('.felthint').innerText().catch(() => '');
  ok(/Last time at 25 kg it felt easy/.test(h), 'hint at same weight: ' + h);
  await page.waitForTimeout(900); await page.locator('.felthint').screenshot({ path: 'test/felt-hint.png' });
  await page.locator('[aria-label="Set 1 weight"]').fill('30'); await page.locator('[aria-label="Set 1 weight"]').blur();
  ok(await page.locator('.felthint').count() === 0, 'no hint at a different weight (30 kg)');
  for (let k = 0; k < 2; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
  ok(await page.locator('.askfelt').count() === 1, 'asked again after the last set');
  ok(await page.locator('.nextbtn').count() === 1 && await page.locator('.feltsaved').count() === 0, 'no answer needed: Next is there');
});
await page.click('text=Back to workout'); await page.click('.backbtn');
// toggle off
await page.click('.navb >> text=Profile'); await page.click('[aria-label="Ask after each exercise Off"]');
await page.screenshot({ path: 'test/felt-profile.png' });
await page.click('.navb >> text=Home'); await page.click('text=Resume workout'); await page.click('.exrow >> text=Leg Press');
for (let k = 0; k < 2; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
ok(await page.locator('.askfelt').count() === 0, 'toggle Off: not asked after the last set');
await page.reload(); await page.waitForSelector('.setrow:not(.warmrow)'); ok(await page.locator('.askfelt').count() === 0, 'Off survives reload');
// Arnold default off
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_aaron_v1')); s.view = 'home'; localStorage.setItem('gym_aaron_v1', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('.navb'); await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Arnold'); await page.waitForTimeout(300);
ok(await page.locator('[aria-label="Ask after each exercise Off"].chip-on').count() === 1, 'Arnold: Off by default');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); console.log(fails ? fails + ' FAILS' : 'FELT E2E PASS');
