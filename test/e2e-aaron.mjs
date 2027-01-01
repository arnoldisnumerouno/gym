// Aaron end to end: switch person, load program from (mocked) Sheet, do part of a session, save, check what is sent.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/aaron-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
let posted = null, gets = 0;
await ctx.route('https://script.google.com/**', async r => {
  const hd = { 'access-control-allow-origin': '*' };
  if (r.request().method() === 'GET') { gets++; return r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true, program: PROG }) }); }
  posted = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true, written: (posted.rows || []).length }) });
});
// Arnold has data already: keep a copy to compare
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.xp = 1234; s.settings.url = 'https://script.google.com/macros/s/ARNOLD/exec'; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('text=Open workout');
const arnoldBefore = await page.evaluate(() => localStorage.getItem('gym_v1'));
await page.click('.navb >> text=Profile'); await page.screenshot({ path: 'test/aaron-profile-arnold.png' });
await page.click('.chip >> text=Aaron');
await page.waitForSelector('text=Program not loaded yet'); ok(true, 'Aaron starts with program not loaded');
await page.screenshot({ path: 'test/aaron-setup.png' });
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/AARON/exec'); await page.fill('input >> nth=1', 'aaronkey');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
// supersets off here: this test checks one exercise at a time (supersets: test/e2e-superset.mjs)
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_aaron_v1')); s.ss = {}; localStorage.setItem('gym_aaron_v1', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('text=Reload program from Sheet');
ok(gets === 1, 'program fetched once');
await page.click('.navb >> text=Home'); await page.waitForSelector('text=Hi, Aaron');
ok(/DAY A/i.test(await page.locator('.hero .disp').first().innerText()), 'home: next is Day A');
await page.screenshot({ path: 'test/aaron-home.png' });
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.screenshot({ path: 'test/aaron-workout.png' });
ok(await page.locator('text=Note for week 1.').count() === 1, 'week note shown');
await page.click('.exrow >> text=Cat-Cow'); await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click();
ok(await page.locator('.timermini').count() === 0, 'warm-up tick does not start rest timer');
await page.screenshot({ path: 'test/aaron-warmup.png' });
await page.click('.backbtn'); await page.click('.exrow >> text=Leg Press');
await page.locator('[aria-label="Set 1 weight"]').fill('25'); await page.locator('[aria-label="Set 1 weight"]').blur();
for (let k = 0; k < 2; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
ok(await page.locator('[aria-label="Set 2 weight"]').inputValue() === '25', 'set 2 follows weight 25');
await page.screenshot({ path: 'test/aaron-exercise.png' });
await page.click('.backbtn'); await page.click('.exrow >> text=Single-Leg Leg Extension >> nth=0');
ok(await page.locator('.sidetabs .sson >> text=Right').count() === 1 && await page.locator('.setrow:not(.warmrow)').count() === 3, 'leg extension right: 3 sets');
await page.reload(); await page.waitForSelector('.setrow:not(.warmrow)'); ok(await page.locator('.setrow:not(.warmrow)').count() === 3, 'after reload still on Aaron exercise');
await page.click('.backbtn'); await page.click('.finishbtn');
await page.click('.chip >> text=ok >> nth=0');
await page.screenshot({ path: 'test/aaron-summary.png', fullPage: true });
await page.click('text=Save and close'); await page.waitForTimeout(800);
ok(posted && posted.token === 'aaronkey' && posted.kind === 'log' && posted.week === 1 && posted.day === 'A', 'posted to Aaron sheet: week 1 Day A');
const lp = posted && posted.rows.find(r => r.name === 'Leg Press');
ok(lp && lp.weight === 25 && lp.done === true && lp.felt === 'ok', 'leg press row ' + JSON.stringify(lp));
ok(posted && posted.rows.find(r => r.name === 'Cat-Cow').done === true && posted.rows.find(r => r.name === 'Machine Chest Press').done === false, 'cat-cow done, chest press not');
await page.click('.navb >> text=Profile'); await page.waitForTimeout(300);
ok(await page.locator('text=in Sheet ✓').count() === 1, 'Aaron history synced');
await page.click('.navb >> text=Home'); ok(/DAY B/i.test(await page.locator('.hero .disp').first().innerText()), 'next session is Day B');
for (const t of ['Plans', 'Exercises']) { await page.click('.navb >> text=' + t); await page.waitForTimeout(300); await page.screenshot({ path: 'test/aaron-' + t.toLowerCase() + '.png' }); }
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); ok(await page.locator('text=Open Day A').count() >= 1, 'preview opens');
await page.screenshot({ path: 'test/aaron-preview.png' });
// back to Arnold: his data unchanged
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Arnold'); await page.waitForTimeout(300);
const strip = t => { const o = JSON.parse(t); delete o.view; return JSON.stringify(o); };
const after = await page.evaluate(() => localStorage.getItem('gym_v1'));
ok(strip(after) === strip(arnoldBefore) && JSON.parse(after).xp === 1234, 'Arnold data unchanged after using Aaron (only the open screen differs)');
await page.click('.navb >> text=Home'); ok(await page.locator('text=Hi, Arnold').count() === 1, 'Arnold home back');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); console.log(fails ? fails + ' FAILS' : 'AARON E2E PASS');
