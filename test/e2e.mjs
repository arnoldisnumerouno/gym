import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
const errs = []; page.on('pageerror', e => errs.push(e.message));
let posted = null;
await ctx.route('https://script.google.com/**', async r => { posted = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, written: (posted.rows || []).length }) }); });
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.screenshot({ path: 'test/shot-home.png' });
// settings
await page.click('.navb >> text=Profile');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/TEST/exec'); await page.fill('input >> nth=1', 'tajna');
await page.click('.navb >> text=Home');
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.screenshot({ path: 'test/shot-workout.png' });
await page.click('text=Barbell back squat');
await page.locator('.setrow:not(.warmrow) input').nth(1).fill('87.5'); await page.locator('.setrow:not(.warmrow) input').nth(1).blur();
await page.locator('.setrow:not(.warmrow) .tick').first().click();
await page.screenshot({ path: 'test/shot-exercise.png' }); await page.evaluate(() => document.querySelector('.scroll').scrollTo(0, 700)); await page.screenshot({ path: 'test/shot-exercise2.png' });
const before = await page.locator('.setrow:not(.warmrow) input').nth(3).inputValue();
// simulate phone lock: reload
await page.reload(); await page.waitForSelector('.setrow:not(.warmrow)');
ok((await page.locator('.scroll .disp').first().innerText()).toUpperCase() === 'BARBELL BACK SQUAT', 'after reload still on same exercise');
ok(await page.locator('.setrow:not(.warmrow) .tick.on').count() === 1, 'after reload set 1 still done');
ok(await page.locator('.setrow:not(.warmrow) input').nth(1).inputValue() === '87.5', 'after reload weight kept');
ok(before === '87.5' || before === '87.5', 'next sets follow weight change: ' + before);
ok(await page.locator('.ringwrap').count() === 1, 'rest timer survives reload');
// offline
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload(); // ensure SW controls page
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls page');
await ctx.setOffline(true); await page.reload(); await page.waitForSelector('.setrow:not(.warmrow)', { timeout: 8000 }).catch(() => {});
ok(await page.locator('.setrow:not(.warmrow)').count() > 0, 'works offline after reload');
await ctx.setOffline(false);
// manifest
const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); return l ? (await fetch(l.href)).json() : null; });
ok(man && man.display === 'standalone' && man.icons.some(i => i.sizes === '512x512') && man.start_url === '/gym/', 'manifest installable fields');
// finish & sync
await page.click('text=Exercises'); await page.click('text=Finish workout');
await page.screenshot({ path: 'test/shot-summary.png' });
await page.click('text=Save and close');
await page.waitForTimeout(800);
ok(posted && posted.token === 'tajna' && posted.cell === 'G9' && posted.tab === 'Ciklus 1', 'posted to sheet with cell G9');
ok(posted && posted.rows[6].name === 'Cucanj sa sipkom' && posted.rows[6].values[0] === 87.5, 'squat row sent: ' + JSON.stringify(posted && posted.rows[6]));
await page.waitForTimeout(500); await page.click('.navb >> text=Profile');
ok(await page.locator('text=in Sheet ✓').count() === 1, 'history shows synced');
await page.click('.navb >> text=Home');
ok(/DAN 2/i.test(await page.locator('.card .disp').first().innerText()), 'home moves to Dan 2');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
for (const t of ['Plans', 'Exercises', 'Market', 'Profile']) { await page.click('.navb >> text=' + t); await page.waitForTimeout(400); await page.screenshot({ path: 'test/shot-' + t.toLowerCase() + '.png' }); }
await page.click('.navb >> text=Exercises'); await page.click('text=Conventional deadlift'); ok(await page.locator('text=Plan in Back to gym').count() === 1, 'exercise detail opens'); await page.screenshot({ path: 'test/shot-detail.png' });
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); ok(await page.locator('text=Tjedan 1 · Snaga').count() >= 1 && (await page.locator('text=Open Dan 1').count() + await page.locator('text=View workout').count()) >= 1, 'program preview opens');
ok(errs.length === 0, 'no page errors after all screens ' + errs.join('; '));
await browser.close();
console.log(fails ? fails + ' FAILS' : 'E2E PASS');
