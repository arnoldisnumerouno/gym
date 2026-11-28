import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
let posted = null;
await ctx.route('https://script.google.com/**', async r => { posted = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, written: (posted.rows || []).length }) }); });
await page.goto(URL); await page.waitForSelector('text=Otvori trening');
await page.screenshot({ path: 'test/shot-home.png' });
// settings
await page.click('text=Postavke');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/TEST/exec'); await page.fill('input >> nth=1', 'tajna');
await page.click('text=Home');
await page.click('text=Otvori trening'); await page.click('text=Počni trening');
await page.screenshot({ path: 'test/shot-workout.png' });
await page.click('text=Cucanj sa sipkom');
await page.locator('.setrow input').first().fill('87.5');
await page.locator('.tick').first().click();
await page.screenshot({ path: 'test/shot-exercise.png' });
const before = await page.locator('.setrow input').nth(2).inputValue();
// simulate phone lock: reload
await page.reload(); await page.waitForSelector('.setrow');
ok(await page.locator('.h1').innerText() === 'Cucanj sa sipkom', 'after reload still on same exercise');
ok(await page.locator('.tick.on').count() === 1, 'after reload set 1 still done');
ok(await page.locator('.setrow input').first().inputValue() === '87.5', 'after reload weight kept');
ok(before === '87.5' || before === '87.5', 'next sets follow weight change: ' + before);
ok(await page.locator('.rest').count() === 1, 'rest timer survives reload');
// offline
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload(); // ensure SW controls page
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls page');
await ctx.setOffline(true); await page.reload(); await page.waitForSelector('.setrow', { timeout: 8000 }).catch(() => {});
ok(await page.locator('.setrow').count() > 0, 'works offline after reload');
await ctx.setOffline(false);
// manifest
const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); return l ? (await fetch(l.href)).json() : null; });
ok(man && man.display === 'standalone' && man.icons.some(i => i.sizes === '512x512') && man.start_url === '/gym/', 'manifest installable fields');
// finish & sync
await page.click('text=Trening'); await page.click('text=Završi trening');
await page.screenshot({ path: 'test/shot-summary.png' });
await page.click('text=Spremi i upiši u tablicu');
await page.waitForTimeout(800);
ok(posted && posted.token === 'tajna' && posted.cell === 'G9' && posted.tab === 'Ciklus 1', 'posted to sheet with cell G9');
ok(posted && posted.rows[6].name === 'Cucanj sa sipkom' && posted.rows[6].values[0] === 87.5, 'squat row sent: ' + JSON.stringify(posted && posted.rows[6]));
await page.click('text=Povijest treninga');
ok(await page.locator('.ok').count() === 1, 'history shows synced');
await page.click('text=Home');
ok(/Dan 2/.test(await page.locator('.h1').innerText()), 'home moves to Dan 2');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close();
console.log(fails ? fails + ' FAILS' : 'E2E PASS');
