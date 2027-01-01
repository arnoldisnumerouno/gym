// Aaron's phone as in the photo of 17.12.2026: rejected workouts stay visible on Home, Retry sends them, the late finish sits on Tuesday.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { mockSheet } from './mock-sheet.mjs';
let fails = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) fails++; };
const m = mockSheet(), b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Paris', serviceWorkers: 'block' }), p = await ctx.newPage(), errs = [];
await p.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
p.on('pageerror', e => errs.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-17T06:55:00+01:00'));
let old = true; await ctx.route('https://script.google.com/**', async r => { const g = r.request().method() === 'GET'; const out = g ? m.get(Object.fromEntries(new globalThis.URL(r.request().url()).searchParams)) : old ? { ok: false, error: '"Dead Bug" is not in Week 3 Day A' } : m.post(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out) }); });
const U = 'http://localhost:4173/gym/'; await p.goto(U); await p.click('.navb >> text=Profile'); await p.click('.chip >> text=Aaron');
await p.fill('input >> nth=0', 'https://script.google.com/macros/s/A/exec'); await p.fill('input >> nth=1', 't'); await p.click('button.btn-p >> text=Load program'); await p.waitForSelector('text=Reload program from Sheet');
await p.waitForTimeout(400);
await p.evaluate(() => { const K = 'gym_aaron_v1', s = JSON.parse(localStorage.getItem(K)), T = (d, h, mi) => new Date(2026, 11, d, h, mi).getTime(), row = n => ({ name: n, weight: '', done: true, felt: '', detail: '8' });
  s.history = [{ ts: T(17, 6, 10), key: '3_1', ex: [], name: 'Week 3 · Day C', date: 'Thu 17.12.', dur: '2832:02', sets: 28, synced: true, err: '', body: { kind: 'log', week: 3, day: 'C', date: '2026-12-17', rows: [] } },
    { ts: T(14, 8, 45), key: '3_0', ex: [], name: 'Week 3 · Day A', date: 'Mon 14.12.', dur: '105:59', sets: 42, synced: false, err: 'x', body: { kind: 'log', tab: 'Program', week: 3, day: 'A', date: '2026-12-14', note: '', rows: [row('Leg Press'), row('Dead Bug')] } }];
  s.done = { '3_0': true, '3_1': true }; s.view = 'home'; localStorage.setItem(K, JSON.stringify(s)); });
await p.reload(); await p.waitForSelector('text=1 workout is saved on this phone but not in the Sheet'); ok(true, 'Home keeps the warning');
if (!await p.locator('[data-day="2026-12-15"]').count()) await p.click('.calmore'); if (!await p.locator('[data-day="2026-12-15"]').count()) await p.click('[aria-label="Previous month"]'); await p.click('[data-day="2026-12-15"]'); ok(await p.locator('.calpanel .calrow', { hasText: 'Day C' }).count() === 1, 'Day C in the calendar');
let s = await p.evaluate(() => JSON.parse(localStorage.getItem('gym_aaron_v1'))); ok(s.history[0].date === 'Tue 15.12.' && s.history.length === 2, 'Day C is on Tue 15.12., nothing lost');
old = false; await p.click('text=1 workout is saved'); await p.click('text=Retry 1'); await p.waitForTimeout(600);
s = await p.evaluate(() => JSON.parse(localStorage.getItem('gym_aaron_v1'))); ok(s.history[1].synced && !s.history[1].err, 'Retry sends the old workout');
ok(m.sheets.Log.data.length === 3 && m.sheets.Log.data[2][3] === 'Dead Bug', 'Sheet Log has it, Dead Bug included');
await p.click('.navb >> text=Home'); ok(await p.locator('text=not in the Sheet').count() === 0, 'warning gone'); ok(!errs.length, 'no page errors ' + errs); await b.close();
console.log(fails ? fails + ' FAILS' : 'PENDING E2E PASS'); process.exit(fails ? 1 : 0);
