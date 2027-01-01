// Skip a day + view a finished workout + reload button (Jelena: did Day D, skips missed Day A, Day B comes next).
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/jelena-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
const posts = [];
await ctx.route('https://script.google.com/**', async r => {
  const hd = { 'access-control-allow-origin': '*' };
  if (r.request().method() === 'GET') return r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true, program: PROG }) });
  posts.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 200, contentType: 'application/json', headers: hd, body: JSON.stringify({ ok: true }) });
});
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/JELENA/exec'); await page.fill('input >> nth=1', 'jkey');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
const head = async () => (await page.locator('.hero .disp').first().innerText()).toUpperCase();
// do Day D: 2 sets of the first exercise
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.click('text=Open Day D >> nth=0');
await page.waitForTimeout(300); if (await page.locator('text=Start workout').count()) await page.click('text=Start workout');
await page.click('.exrow >> text=Glute Bridge');
for (let k = 0; k < 2; k++) await page.locator(`[aria-label="Mark set ${k + 1} done"], [aria-label^="Set ${k + 1} done. Tap"]`).click();
await page.click('.backbtn'); await page.click('.finishbtn'); await page.click('text=Save and close'); await page.waitForTimeout(800);
ok(posts.length === 1 && posts[0].day === 'D', 'Day D saved and sent');
await page.click('.navb >> text=Home'); await page.waitForSelector('text=Hi, Jelena');
ok(/DAY A/.test(await head()), 'home: Day A still open after Day D');
// skip Day A
await page.click('.hero >> button:text-is("Skip")'); await page.waitForSelector('text=Skip Day A');
await page.screenshot({ path: 'test/skipday-sheet.png' });
await page.click("text=Couldn't get to the gym"); await page.waitForTimeout(300);
ok(/DAY B/.test(await head()), 'home: Day B is next after skipping A (' + await head() + ')');
await page.screenshot({ path: 'test/skipday-home.png' });
let st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(st.done['1_0'] === 'skip', 'Day A stored as skip');
ok(posts.length === 1, 'skip sends nothing to the Sheet');
ok(st.history[0].skip && st.history[0].reason === "Couldn't get to the gym", 'skip in history with reason');
// plans shows skipped
await page.click('.navb >> text=Plans'); await page.click('.planon'); ok(await page.locator('text=1 skipped').count() >= 1, 'plans shows 1 skipped');
// profile: history has skipped row and clickable Day D
await page.click('.navb >> text=Profile');
ok(await page.locator('.histrow >> text=Skipped').count() === 1, 'history shows skipped row');
await page.screenshot({ path: 'test/skipday-profile.png', fullPage: true });
await page.locator('button.histrow').first().click(); await page.waitForSelector('.pastex');
const txt = await page.locator('.scroll').innerText();
ok(/Day D/i.test(txt) && /Set 1:/.test(txt) && /Set 2:/.test(txt), 'past view shows Day D sets');
await page.screenshot({ path: 'test/skipday-past.png', fullPage: true });
await page.click('.backbtn');
// undo
await page.click('.histrow >> text=Undo'); await page.waitForTimeout(200);
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(!st.done['1_0'] && !st.history.some(h => h.skip), 'undo removes the skip');
await page.click('.navb >> text=Home'); ok(/DAY A/.test(await head()), 'home: Day A back after undo');
// view from Plans
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.click('text=View workout >> nth=0');
ok(await page.locator('.pastex').count() > 0, 'View workout from Plans opens the past view');
// reload button
await page.click('.navb >> text=Profile'); await page.click('text=Reload app'); await page.waitForTimeout(2500);
await page.waitForSelector('text=Profile');
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(st.done['1_1'] === true || Object.values(st.done).includes(true), 'data kept after reload');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
