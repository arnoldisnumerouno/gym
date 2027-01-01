// Reorder exercises with a real finger drag and with the arrows, 360 px wide: superset moves whole, Next follows, saved, mid-workout, Sheet rows, reset.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/jelena-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1'));
let posted = null;
await ctx.route('https://script.google.com/**', async r => {
  const headers = { 'access-control-allow-origin': '*' }, m = r.request().method(), b = m === 'POST' ? JSON.parse(r.request().postData()) : {};
  if (b.rows) posted = b;
  await r.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ ok: true, program: PROG, written: (b.rows || []).length }) });
});
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const list = () => page.locator('.exrow .clamp2').allInnerTexts(), reo = () => page.locator('.reorow').evaluateAll(l => l.map(r => [...r.querySelectorAll('.reoname')].map(n => n.textContent).join(' + ')));
const st = k => page.evaluate(q => JSON.parse(localStorage.getItem(q)), k), title = () => page.locator('.disp').first().innerText();
const drag = async (from, to, hold = 0) => {
  const a = await page.locator('.reohandle').nth(from).boundingBox(), b = to < 0 ? { y: 720, height: 0 } : await page.locator('.reohandle').nth(to).boundingBox();
  const x = a.x + a.width / 2, y0 = a.y + a.height / 2, y1 = b.y + b.height / 2;
  await touch('touchStart', x, y0); for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y0 + (y1 - y0) * i / 10); await page.waitForTimeout(16); }
  if (hold) await page.waitForTimeout(hold);
  if (from === 0 && to === 2) await page.screenshot({ path: 'test/order-drag.png' });
  await touch('touchEnd'); await page.waitForTimeout(250);
};
// Arnold
await page.goto(URL); await page.waitForSelector('text=Open workout'); await page.click('text=Open workout'); await page.click('text=Start workout');
const first = await list(), prog0 = (await st('gym_v1')).wk.ex.map(x => x.name).join(); await page.click('button >> text=Reorder'); let r0 = await reo();
ok(r0.length >= 8 && await page.locator('.abar >> text=Reset').count() === 0, r0.length + ' blocks, no reset before a change');
const hs = await page.locator('.reorow, .reobtn, .reohandle').evaluateAll(l => l.map(e => e.getBoundingClientRect()).every(r => r.height >= 44 && r.right <= 360 && r.left >= 0));
ok(hs, 'rows and buttons fit 360 px and are at least 44 px high');
await page.evaluate(() => { document.querySelector('.scroll').scrollTop = 0; });
await drag(0, 2); let r1 = await reo();
ok(r1[2] === r0[0] && r1[0] === r0[1] && r1[1] === r0[2], 'finger drag moves row 1 to place 3: ' + r1.slice(0, 3).join(' | '));
await page.evaluate(() => { document.querySelector('.scroll').scrollTop = 0; });
await drag(0, -1, 4000); let r2 = await reo();
ok(r2[r2.length - 1] === r1[0], 'holding at the bottom edge scrolls and drops last: ' + r2[r2.length - 1]);
const r3 = await reo(); await page.locator('.reorow').nth(1).locator('.reobtn').nth(0).click(); const r4 = await reo();
ok(r4[0] === r3[1] && r4[1] === r3[0], 'arrow up swaps with the row above');
await page.click('text=Save order'); const l1 = await list();
ok(l1.length === first.length && l1[0] === r4[0] && await page.locator('text=Your order.').count() === 1, 'list shows the own order, all ' + l1.length + ' rows there');
ok([...l1].sort().join() === [...first].sort().join(), 'same exercises as before');
await page.reload(); await page.waitForSelector('text=Your order.'); ok((await list()).join() === l1.join(), 'order survives a reload');
// mid-workout: ticked set stays with its exercise, Next follows the order
await page.locator('.exrow').nth(0).click(); const t0 = await title(); ok(await page.locator('.abtitle').innerText() === '1 of ' + l1.length, 'first in own order is 1 of ' + l1.length);
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.waitForTimeout(200);
await page.click('.backbtn'); await page.click('button >> text=Reorder'); await page.locator('.reorow').nth(0).locator('.reobtn').nth(1).click(); await page.click('text=Save order');
const s1 = await st('gym_v1'), tk = s1.wk.ex.filter(x => x.rows.some(r => r.done)); ok(tk.length === 1 && (await page.locator('.seg').getAttribute('aria-label')).includes('of ' + l1.length), 'moving mid-workout keeps the ticked set (' + t0 + ')');
ok(s1.wk.ex.map(x => x.name).join() === prog0, 'workout data keeps the program order');
await page.click('button >> text=Reorder'); await page.click('.abar >> text=Reset'); await page.click('text=Save order');
ok((await list()).join() === first.join() && !(await st('gym_v1')).ord.d0, 'Reset order brings the program order back');
await page.locator('.backbtn').first().click();
// Jelena: suggested supersets
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena'); await page.waitForSelector('text=Program not loaded yet');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await page.fill('input >> nth=1', 'k');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
await page.click('.navb >> text=Home'); await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('button >> text=Reorder'); const j0 = await reo(), k = j0.findIndex(n => n.includes(' + '));
ok(/Hip Thrust.*Face Pull/.test(j0[k]), 'superset is one row: ' + j0[k]);
await page.screenshot({ path: 'test/order-jelena.png' });
await page.locator('.reorow').nth(k).locator('.reobtn').nth(1).click(); const j1 = await reo(); ok(j1[k + 1] === j0[k], 'superset moves whole');
await page.click('text=Save order'); const jl = await list(), fp = jl.indexOf('Face Pull'); ok(/Hip Thrust/.test(jl[fp - 1]), 'pair still together in the list');
await page.locator('.exrow >> text=Dead Bug').first().click(); await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.click('.backbtn');
await page.click('.finishbtn'); await page.screenshot({ path: 'test/order-list.png' });
await page.locator('button >> text=/^Save/').first().click(); await page.waitForTimeout(800);
const dr = posted?.rows?.find(r => JSON.stringify(r).includes('Dead Bug')); ok(!!dr, 'Sheet gets Dead Bug by name after a reorder: ' + JSON.stringify(dr)?.slice(0, 140));
ok(errs.length === 0, 'no page errors ' + errs.join());
await browser.close(); process.exitCode = fails ? 1 : 0; console.log(fails ? fails + ' FAILED' : 'ORDER E2E PASS');
