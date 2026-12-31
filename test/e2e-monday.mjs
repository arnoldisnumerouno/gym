// Plans always sit on Mon/Tue/Thu/Sat. A phone whose plan started on a Sunday (Jelena) is moved once; reload buttons show they are working.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/jelena-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const add = (t, n) => { const [y, m, d] = t.split('-').map(Number); const x = new Date(y, m - 1, d + n); return iso(x); };
const dow = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await ctx.route('https://script.google.com/**', async r => { await new Promise(f => setTimeout(f, 700)); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG }) }); });
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/JELENA/exec'); await page.fill('input >> nth=1', 'jkey');
await page.click('button.btn-p >> text=Load program');
ok(await page.locator('button.btn-p >> text=Loading from Sheet…').count() === 1, 'Load program shows "Loading from Sheet…" while waiting');
await page.waitForSelector('text=Reload program from Sheet');
let st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(dow(st.sched['1_0']) === 1 && dow(st.sched['1_1']) === 2 && dow(st.sched['1_2']) === 4 && dow(st.sched['1_3']) === 6, 'fresh plan: Day A Mon, D Tue, B Thu, C Sat (' + st.sched['1_0'] + ')');
// old phone: plan started on a Sunday 3 weeks ago, week 1 done
const today = iso(new Date()), sun = add(today, -((new Date().getDay() + 7) % 7) - 7), off = [0, 1, 3, 5];
st.sched = {}; for (let w = 1; w <= 6; w++) for (let d = 0; d < 4; d++) st.sched[w + '_' + d] = add(sun, (w - 1) * 7 + off[d]);
st.done = { '1_0': 'skip', '1_1': 1, '1_2': 1, '1_3': 1 }; delete st.monday;
await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(800);
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
const mon = add(today, (8 - new Date().getDay()) % 7); // next Monday (today if Monday)
ok(st.sched['2_0'] === mon && dow(st.sched['2_0']) === 1, 'week 2 Day A moved to Monday ' + mon);
ok(st.sched['2_1'] === add(mon, 1) && st.sched['2_2'] === add(mon, 3) && st.sched['2_3'] === add(mon, 5), 'week 2 Day D Tue, B Thu, C Sat');
ok(st.sched['1_1'] === add(sun, 1), 'done days keep their dates');
// the fix runs once: a later move stays
st.sched['3_0'] = add(st.sched['3_0'], 1); await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(500);
ok((await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')))).sched['3_0'] === st.sched['3_0'], 'a day moved by hand afterwards stays moved');
// Jelena: week 1 with Day A still open and her workout on week 1 Day A -> whole week closed, she is on week 2 Day A on Monday
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
st.done = { '1_1': true, '1_2': true }; delete st.w1closed; st.history = [{ ts: Date.now() - 864e5, key: '1_1', name: 'Week 1 · Day D', date: 'x', synced: true }]; st.wk.wn = 1; st.wk.day = 0; delete st.wk.startedAt;
await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(800);
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(['1_0', '1_1', '1_2', '1_3'].every(k => st.done[k]) && st.done['1_1'] === true && st.done['1_0'] === 'skip', 'week 1 closed: open days skipped, done days stay done');
ok(st.wk.wn === 2 && st.wk.day === 0 && st.wn === 2, 'workout moved to week 2 Day A');
await page.click('.navb >> text=Home'); await page.waitForTimeout(300);
const lbl = await page.locator('.card .lbl').first().innerText();
ok(/Mon 14\.12\./i.test(lbl) && /week 2/i.test(lbl), 'home: next is Mon 14.12. week 2 (' + lbl + ')');
// her real phone (photo 13.12): week 1 Day A moved to today (Sunday), B/C/D done, app shows week 1 Day A today
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
st.sched = {}; for (let w = 1; w <= 6; w++) for (let d = 0; d < 4; d++) st.sched[w + '_' + d] = add(add(today, -((new Date().getDay() + 6) % 7)), (w - 1) * 7 + off[d]);
st.sched['1_0'] = today; st.done = { '1_1': true, '1_2': true, '1_3': true }; delete st.w1closed; delete st.monday; st.wk.wn = 1; st.wk.day = 0; st.wn = 1; st.day = 0;
await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(800);
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(st.done['1_0'] === 'skip' && st.wk.wn === 2 && st.wk.day === 0, 'photo case: week 1 closed, workout is week 2 Day A');
const nm = add(today, (8 - new Date().getDay()) % 7);
ok(st.sched['2_0'] === nm && st.sched['2_1'] === add(nm, 1) && st.sched['2_2'] === add(nm, 3) && st.sched['2_3'] === add(nm, 5), 'photo case: week 2 A Mon ' + nm + ', D Tue, B Thu, C Sat');
ok(st.sched['3_0'] === add(nm, 7), 'photo case: week 3 a week later');
await page.click('.navb >> text=Home'); await page.waitForTimeout(300);
const lbl2 = await page.locator('.card .lbl').first().innerText();
ok(!/today/i.test(lbl2) && /week 2/i.test(lbl2), 'photo case home: ' + lbl2);
// her phone after 8efd478 (photo 18:02): week 1 closed, flags set, but week 2 Day A on Mon 21.12. -> back to Mon 14.12.
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
for (let w = 2; w <= 6; w++) for (let d = 0; d < 4; d++) st.sched[w + '_' + d] = add('2026-12-21', (w - 2) * 7 + off[d]);
st.monday = 1; st.w1closed = 1; delete st.w2fix;
await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(800);
st = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
ok(st.sched['2_0'] === '2026-12-14' && st.sched['2_1'] === '2026-12-15' && st.sched['2_2'] === '2026-12-17' && st.sched['2_3'] === '2026-12-19' && st.sched['3_0'] === '2026-12-21', 'photo 18:02: week 2 back to Mon 14 / Tue 15 / Thu 17 / Sat 19, week 3 Mon 21');
st.sched['2_0'] = '2026-12-15'; await page.evaluate(s => localStorage.setItem('gym_jelena_v1', JSON.stringify(s)), st); await page.reload(); await page.waitForTimeout(500);
ok((await page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')))).sched['2_0'] === '2026-12-15', 'runs once: a later move stays');
// reload app button
await page.click('.navb >> text=Profile'); await page.click('text=Reload app');
await page.waitForSelector('text=App reloaded ✓', { timeout: 15000 }).then(() => ok(true, 'toast "App reloaded ✓" after reload'), () => ok(false, 'toast "App reloaded ✓" after reload'));
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await browser.close(); process.exitCode = fails ? 1 : 0; console.log(fails ? fails + ' FAILS' : 'all ok');
