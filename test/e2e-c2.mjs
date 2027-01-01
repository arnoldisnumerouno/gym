// Arnold: Ciklus 2 shows under Plans, starts (Ciklus 1 paused), default supersets incl. a tri-set, picker builds a group of 3,
// Next follows the shown order, the finished day is sent to tab Ciklus 2 from the right cell. Progress sits in the bottom bar.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
const posts = [];
await ctx.route('https://script.google.com/**', r => { const b = r.request().postData(); if (b) posts.push(JSON.parse(b)); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, written: 9 }) }); });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.settings = { ...(s.settings || {}), url: 'https://script.google.com/macros/s/X/exec', token: 't' }; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.click('.navb >> text=Plans');
ok(await page.locator('.plangal').count() === 2 && /Back to gym/i.test(await page.locator('.plangal').nth(0).innerText()) && /Kružni trening/i.test(await page.locator('.plangal').nth(1).innerText()), 'Plans shows cards Back to gym and Kružni trening');
ok(/2 weeks · 4 days\/week · ~75 min/.test(await page.locator('.plangal').nth(1).innerText()), 'card shows weeks and days');
await page.click('.plangal >> text=Kružni trening'); await page.click('text=Start this plan'); await page.click('text=Pause and start'); await page.waitForTimeout(400);
ok(await page.locator('text=Active program').locator('..').innerText().then(t => /Plan 2 · Kružni trening/.test(t)), 'Plan 2 is the active plan');
await page.click('.navb >> text=Plans'); ok(/Paused/.test(await page.locator('.plangal').nth(0).innerText()), 'Back to gym card says Paused'); await page.click('.plangal >> text=Kružni trening');
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_v1')));
ok(st.planTab === 'Ciklus 2' && st.ss.d1[0].length === 3, 'default tri-set saved for Dan 2');
await page.click('.navb >> text=Home'); await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('.exrow >> text=Barbell upright row');
ok(await page.locator('.sscard .ssrow').count() === 2, 'upright row + hammer curl is a default superset');
await page.click('.sscard >> text=Change'); await page.click('.sheet button >> text=Barbell bench press -30%'); await page.click('.sheet >> text=Done');
ok(await page.locator('.sscard .ssrow').count() === 3, 'picker made a tri-set');
ok(/1Barbell upright row.*2Dumbbell hammer curl.*3Barbell bench press -30%/s.test((await page.locator('.sscard').innerText()).replace(/\n/g, '')), 'tri-set numbered 1, 2, 3');
ok(await page.locator('.topbar').innerText().then(t => !/done/.test(t)), 'top bar has no progress text');
ok(/Exercise \d+ of 12, \d+ done/i.test(await page.locator('.nextinfo').getAttribute('aria-label')), 'progress in the bottom bar: ' + await page.locator('.nextinfo').getAttribute('aria-label'));
// Next follows the shown order: from the last of the group to the next listed exercise
await page.click('text=Exercises');
const names = await page.locator('.exrow .clamp2').allInnerTexts();
{ const u = names.findIndex(n => /upright/i.test(n)); ok(u > 0 && /hammer/i.test(names[u + 1]) && /-30%/.test(names[u + 2]), 'list shows the group together: ' + names.join(' | ')); }
await page.click('.exrow >> text=Barbell bench press -30%');
ok(/^Next:\s+Barbell upright row/.test(await page.locator('.nextbtn').innerText()), 'last of the group: Next goes back to the first of the group (' + (await page.locator('.nextbtn').innerText()).replace(/\n/g, ' ') + ')');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.ex.filter(x => /Upright|Cekic|-30%/.test(x.name)).forEach(x => x.rows.forEach(r => { r.done = true; r.w = r.w || '30'; })); localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.nextbtn');
ok(/incline dumbbell curl/i.test(await page.locator('.nextbtn').innerText()), 'group finished: Next is the next listed exercise (' + (await page.locator('.nextbtn').innerText()).replace(/\n/g, ' ') + ')');
// tick everything and finish
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.ex.forEach(x => x.rows.forEach(r => { r.done = true; if (x.kind === 'kg' && r.w === '') r.w = '40'; })); s.wk.ex.forEach(x => { if (x.warm) x.warm.skipped = true; }); s.view = 'workout'; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.click('text=Finish workout'); await page.waitForTimeout(300);
const fin = page.locator('button.btn-p >> text=/Save|Finish/').first(); await fin.click(); await page.waitForTimeout(1500);
const p = posts.find(x => x.cell);
ok(p && p.tab === 'Ciklus 2' && p.cell === 'G7', 'sent to tab Ciklus 2 from G7: ' + JSON.stringify(p && { tab: p.tab, cell: p.cell }));
ok(p && p.rows[1].name === 'Scapular pull-up' && p.rows.some(r => r.name === 'Bench press 5RM') && p.rows.length === 17, 'rows match the Ciklus 2 Sheet layout (' + (p && p.rows.length) + ')');
ok(!errs.length, 'no page errors ' + errs.join(' '));
await browser.close(); process.exit(fails ? 1 : 0);
