// Supersets end to end: Arnold picks a partner, ticking a set goes to the partner without rest, the round ends with rest and back.
// Aaron gets the suggested pairs and sees them in the list.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/aaron-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG }) }));
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('.exrow >> text=Barbell back squat');
await page.click('text=+ Superset with…');
await page.click('.sheet button >> text=Hollow body hold'); await page.click('.sheet >> text=Done');
ok(await page.locator('.sscard').count() === 1, 'superset card shows on squat');
ok(await page.locator('.sscard .ssrow').count() === 2, 'card lists squat and hollow body');
const title = () => page.locator('.disp').first().innerText();
const rows = page.locator('.setrow:not(.warmrow)');
await rows.nth(0).locator('.tick').click(); await page.waitForTimeout(300);
ok(/Hollow body/i.test(await title()), 'after squat set 1: on Hollow body hold (' + await title() + ')');
ok(await page.locator('text=Stop rest').count() === 0, 'no rest inside the round');
await rows.nth(0).locator('.tick').click(); await page.waitForTimeout(300);
ok(/squat/i.test(await title()), 'after hollow set 1: back on squat');
ok(await page.locator('text=Stop rest').count() === 1, 'rest runs after the round');
ok(await page.locator('.sscard').innerText().then(t => t.includes('1/')), 'card shows 1 done per exercise');
await page.screenshot({ path: 'test/superset-exercise.png' });
// Next button points to the partner
ok(/Hollow body/i.test(await page.locator('.nextbtn').innerText()), 'Next goes to the partner');
await page.click('text=Exercises');
ok(await page.locator('text=Superset · no rest between').count() === 1, 'list: superset label');
const names = await page.locator('.exrow .clamp2').allInnerTexts(), si = names.findIndex(n => /back squat/i.test(n));
ok(/Hollow body/i.test(names[si + 1]), 'list: partner right after squat');
ok(await page.locator('.exrow').nth(si).innerText().then(t => /with Hollow body/i.test(t)), 'list row says "with Hollow body hold"');
await page.screenshot({ path: 'test/superset-list.png' });
// saved for every week of this day, survives reload
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_v1')).ss);
ok(JSON.stringify(saved.d0) === JSON.stringify([['Cucanj sa sipkom', 'Hollow body hold']]), 'pair saved for Dan 1: ' + JSON.stringify(saved));
await page.reload(); await page.waitForSelector('text=Superset · no rest between');
// remove
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.view = 'exercise'; s.cur = s.wk.ex.findIndex(x => x.name === 'Cucanj sa sipkom'); localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.sscard');
await page.click('.sscard >> text=Change'); await page.click('.sheet button >> text=out of the superset');
ok(await page.locator('.sscard').count() === 0, 'superset removed');
ok(await page.locator('text=+ Superset with…').count() === 1, 'add button back');

// Aaron: suggested pairs
await page.click('text=Exercises'); await page.click('.backbtn >> text=Home'); await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Aaron');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/AARON/exec'); await page.fill('input >> nth=1', 'k');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
const ass = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_aaron_v1')).ss);
ok(ass && ass.A && ass.A.length === 4 && ass.B.length === 4, 'Aaron has suggested pairs');
await page.click('.navb >> text=Home'); await page.click('text=Open workout');
ok(await page.locator('text=Superset · no rest between').count() >= 3, 'Aaron Day A list shows supersets (' + await page.locator('text=Superset · no rest between').count() + ')');
await page.screenshot({ path: 'test/superset-aaron.png' });
// Aaron answers "How did it feel?" for both exercises of the pair at the end
await page.click('text=Start workout'); await page.click('.exrow >> text=Leg Press');
const tickFirstOpen = () => page.locator('.setrow:not(.warmrow):not(.rowon) .tick').first().click();
for (let k = 0; k < 4; k++) { await tickFirstOpen(); await page.waitForTimeout(250); if (await page.locator('text=Stop rest').count()) await page.click('text=Stop rest'); }
ok(await page.locator('.askfelt').count() === 1, 'pair done: asked how it felt');
const a1 = await page.locator('.askfelt').innerText(); await page.click('.askfelt .chip >> text=ok');
const a2 = await page.locator('.askfelt').innerText().catch(() => '');
ok(await page.locator('.askfelt .feltprev').innerText().catch(() => '').then(x => /^✓ .+: ok$/.test(x)), 'second question shows the first answer as recorded'); await page.waitForTimeout(300); await page.locator('.askfelt').screenshot({ path: 'test/felt-pair.png' });
ok(/Machine Chest Press|Leg Press/.test(a1) && /Machine Chest Press|Leg Press/.test(a2) && a1.split('\n')[1] !== a2.split('\n')[1], 'asked for both: ' + a1.split('\n')[1] + ' / ' + a2.split('\n')[1]);
await page.click('.askfelt .chip >> text=easy');
ok(await page.locator('.askfelt').count() === 0, 'no more questions');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await browser.close(); process.exitCode = fails ? 1 : 0; console.log(fails ? fails + ' FAILED' : 'all ok');
