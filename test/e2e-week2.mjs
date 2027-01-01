// His phone on 27.12.2026: week 1 of Kruzni trening finished on the old version, then the app updates and week 2 is there.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true }), posts = [];
await ctx.route('https://script.google.com/**', r => { const b = r.request().postData(); if (b) posts.push(JSON.parse(b)); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"written":9}' }); });
const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await page.clock.setFixedTime(new Date('2026-12-28T09:00:00'));
await page.goto('http://localhost:4173/gym/'); await page.click('.navb >> text=Plans'); await page.click('.plangal >> text=Kružni trening'); await page.click('text=Start this plan'); await page.click('text=Pause and start'); await page.waitForTimeout(400);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.sched = {}; s.done = {}; s.history = []; ['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-27'].forEach((d, i) => { s.sched['1_' + i] = d; s.done['1_' + i] = true; s.history.unshift({ ts: +new Date(d + 'T10:00:00'), plan: 'Ciklus 2', key: '1_' + i, name: 'Tjedan 1 · Dan ' + (i + 1), date: d, synced: true, err: '' }); });
  Object.keys(s.ss).filter(k => k.startsWith('w2')).forEach(k => delete s.ss[k]); s.settings = { ...s.settings, url: 'https://script.google.com/macros/s/X/exec', token: 't' }; s.view = 'home'; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForTimeout(500); let t = await page.locator('.scroll').innerText();
ok(/today · tjedan 2/i.test(t) && /DAN 1/i.test(t) && !/plan finished/i.test(t), 'Home: today, week 2, Dan 1'); await page.screenshot({ path: '/tmp/w2-home.png' });
await page.click('text=Open workout'); await page.click('text=Start workout'); await page.screenshot({ path: '/tmp/w2-list.png' });
await page.click('.exrow >> text=Knee push-up'); t = await page.locator('.sscard').innerText();
ok(/Rest after each: 1 min, 1 min, 1 min/.test(t) && await page.locator('.sscard .ssrow').count() === 3, 'EMOM group of 3 with rest minutes'); await page.waitForTimeout(400); await page.screenshot({ path: '/tmp/w2-emom.png', fullPage: true });
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.waitForTimeout(300);
const st = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); return { n: s.wk.ex[s.cur].name, d: s.rest?.dur, t: s.wk.ex.filter(x => x.rows.some(r => r.done)).length }; });
ok(st.n === 'Upright row (sipka)' && st.d === 60000, 'tick push-up: rest 1 min, then upright row ' + JSON.stringify(st));
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.ex.forEach(x => { x.rows.forEach(r => { r.done = true; r.reps = r.reps || '20'; }); if (x.warm) x.warm.skipped = true; }); s.view = 'workout'; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.click('.finishbtn'); await page.waitForTimeout(300); await page.locator('button.btn-p >> text=/Save|Finish/').first().click(); await page.waitForTimeout(1200);
const p = posts.find(x => x.cell); ok(p?.tab === 'Ciklus 2' && p.cell === 'G80' && p.rows[6].name === 'Bench press 80%' && p.rows[6].values.join() === '65,65,65,65,65,DA', 'sent to G80, bench 65: ' + JSON.stringify(p?.rows[6]));
ok(!errs.length, 'no page errors ' + errs.join()); await br.close(); process.exit(fails ? 1 : 0);
