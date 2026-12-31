import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), page = await (await br.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })).newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto('http://localhost:4173/gym/'); await page.click('.navb >> text=Plans'); await page.click('.plangal >> text=Kružni trening'); await page.click('text=Start this plan'); await page.click('text=Pause and start'); await page.waitForTimeout(400);
await page.click('.navb >> text=Home'); await page.click('text=Open workout'); await page.click('text=Start workout');
const open = async n => { await page.click('.exrow >> text=' + n); await page.waitForTimeout(300); };
const vals = async () => (await Promise.all([1, 2, 3, 4].map(i => page.getByLabel('Set ' + i + ' weight', { exact: true }).inputValue()))).join();
const patch = f => page.evaluate(f).then(() => page.reload()).then(() => page.waitForTimeout(400));
await open('Barbell bench press 5RM');
await page.getByLabel('Set 1 weight', { exact: true }).fill('80'); await page.getByLabel('Set 1 weight', { exact: true }).press('Enter'); await page.getByLabel('Mark set 1 done', { exact: true }).click();
await page.click('text=Exercises'); await open('Barbell bench press -30%'); ok(await vals() === '55,55,55,55', '80 done -> ' + await vals());
ok(/30% less than 80 kg = 55 kg/.test(await page.locator('.autopct').innerText()), 'shows where the number comes from');
await page.click('text=Exercises'); await open('Barbell bench press 5RM'); await page.click('text=+5 kg set'); await page.getByLabel('Mark set 2 done', { exact: true }).click();
await page.click('text=Exercises'); await open('Barbell bench press -30%'); ok(await vals() === '60,60,60,60', 'heavier set 85 done -> ' + await vals());
// workout saved by the old version: 5RM already done at a higher weight, -30% still on the program weight
await patch(() => { const s = JSON.parse(localStorage.getItem('gym_v1')), x = s.wk.ex.find(y => / -30%$/.test(y.name)); delete x.autoW; delete x.autoFrom; x.rows.forEach(r => { r.w = '50'; r.manual = false; }); localStorage.setItem('gym_v1', JSON.stringify(s)); });
ok(await vals() === '60,60,60,60', 'open workout from the old version is corrected on load: ' + await vals());
await page.screenshot({ path: '/tmp/pct.png', fullPage: false }); ok(!errs.length, 'no page errors ' + errs.join());
await br.close(); process.exit(fails ? 1 : 0);
