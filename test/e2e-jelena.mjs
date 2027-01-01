// Jelena end to end: switch person, load program from (mocked) Sheet, Day B with RDL and Bulgarian, save, check what is sent.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/jelena-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
let posted = null;
await ctx.route('https://script.google.com/**', async r => {
  const hd = { 'access-control-allow-origin': '*' };
  if (r.request().method() === 'GET') return r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true, program: PROG }) });
  posted = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true, written: (posted.rows || []).length }) });
});
await page.goto(URL); await page.waitForSelector('text=Open workout');
const arnoldBefore = await page.evaluate(() => localStorage.getItem('gym_v1'));
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena');
await page.waitForSelector('text=Program not loaded yet'); ok(true, 'Jelena starts with program not loaded');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/JELENA/exec'); await page.fill('input >> nth=1', 'jkey');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
// supersets off here: this test checks one exercise at a time (supersets: test/e2e-superset.mjs)
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_jelena_v1')); s.ss = {}; localStorage.setItem('gym_jelena_v1', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('text=Reload program from Sheet');
await page.click('.navb >> text=Home'); await page.waitForSelector('text=Hi, Jelena');
ok(/DAY A/i.test(await page.locator('.hero .disp').first().innerText()), 'home: next is Day A');
await page.screenshot({ path: 'test/jelena-home.png' });
// go to Day B through Plans
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.click('text=Open Day B >> nth=0');
await page.waitForTimeout(300); if (await page.locator('text=Start workout').count()) await page.click('text=Start workout');
await page.screenshot({ path: 'test/jelena-dayb.png', fullPage: true });
ok(await page.locator('.exrow >> text=Romanian Deadlift').count() === 1, 'Day B has RDL');
ok(await page.locator('.exrow >> text=Bulgarian Split Squat').count() === 1 && /left/.test(await page.locator('.exrow', { hasText: 'Bulgarian Split Squat' }).innerText()) && /right/.test(await page.locator('.exrow', { hasText: 'Bulgarian Split Squat' }).innerText()), 'Bulgarian is one row, left and right');
await page.click('.exrow >> text=Romanian Deadlift');
await page.locator('[aria-label="Set 1 weight"]').fill('8'); await page.locator('[aria-label="Set 1 weight"]').blur();
for (let k = 0; k < 3; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
await page.screenshot({ path: 'test/jelena-rdl.png' });
await page.click('.backbtn'); await page.click('.finishbtn');
await page.click('text=Save and close'); await page.waitForTimeout(800);
ok(posted && posted.token === 'jkey' && posted.week === 1 && posted.day === 'B', 'posted to Jelena sheet: week 1 Day B');
const rdl = posted && posted.rows.find(r => r.name === 'Romanian Deadlift (dumbbells)');
ok(rdl && rdl.weight === 8 && rdl.done === true, 'RDL row ' + JSON.stringify(rdl));
ok(posted && posted.rows.some(r => r.name === 'Bulgarian Split Squat'), 'Bulgarian sent as one row');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Arnold'); await page.waitForTimeout(300);
const strip = t => { const o = JSON.parse(t); delete o.view; delete o.monday; return JSON.stringify(o); }; // monday: one-time schedule check flag
ok(strip(await page.evaluate(() => localStorage.getItem('gym_v1'))) === strip(arnoldBefore), 'Arnold data unchanged');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
