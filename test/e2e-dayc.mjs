// Aaron Day C end to end with the real sheet program: 4 days in Plans, Day C session, log goes to Day C.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/aaron-real-dayc.json'));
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
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Aaron');
await page.waitForSelector('text=Program not loaded yet');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/AARON/exec'); await page.fill('input >> nth=1', 'aaronkey');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.waitForTimeout(300);
const body = await page.locator('body').innerText();
ok(/4\s*days \/ week/.test(body), 'Plans: 4 days a week');
ok(['Open Day A', 'Open Day C', 'Open Day B', 'Open Day A · 2nd'].every(t => body.includes(t)), 'week 1: A, C, B, A 2nd');
await page.screenshot({ path: 'test/dayc-plans.png', fullPage: true });
await page.click('text=Open Day C >> nth=0'); await page.waitForTimeout(300);
await page.screenshot({ path: 'test/dayc-workout.png', fullPage: true });
const wtxt = await page.locator('body').innerText();
ok(['Seated Dumbbell Curl', 'Hammer Curl', 'Reverse Wrist Curl', "Farmer's Hold", 'Stretching'].every(t => wtxt.includes(t)), 'Day C exercises listed');
await page.click('text=Start workout');
await page.click('.exrow >> text=Hammer Curl'); await page.locator('[aria-label="Set 1 weight"]').fill('10'); await page.locator('[aria-label="Set 1 weight"]').blur();
for (let k = 0; k < 2; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
await page.screenshot({ path: 'test/dayc-hammer.png' });
await page.click('.backbtn'); await page.click('.finishbtn'); await page.click('text=Save and close'); await page.waitForTimeout(800);
ok(posted && posted.week === 1 && posted.day === 'C', 'posted to Week 1 Day C');
const h = posted && posted.rows.find(r => r.name === 'Hammer Curl');
ok(h && h.weight === 10 && h.done, 'hammer curl 10 kg done ' + JSON.stringify(h));
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); console.log(fails ? fails + ' FAILS' : 'DAY C E2E PASS');
