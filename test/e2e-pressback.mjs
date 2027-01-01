// Landmine press, Lu raise (Dan 4) and dips (Dan 2) are back; a Dan 4 left open on the old version is updated and keeps ticked sets.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const P = JSON.parse(fs.readFileSync('src/program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch(), page = await b.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await page.goto('http://localhost:4173/gym/'); await page.waitForSelector('text=Open workout');
const { makeWorkout } = await import('../src/logic.js');
const wk = makeWorkout(3, 3); const i = wk.ex.findIndex(x => x.name === 'Landmine press');
wk.ex[i] = { ...wk.ex[i], name: 'Kosi bench s bucicama' }; wk.ex = wk.ex.filter(x => x.name !== 'Lu raise'); wk.ex[0].rows[0].done = true; wk.startedAt = Date.now();
await page.evaluate(w => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk = w; s.view = 'workout'; s.ss = { d3: [['Kosi bench s bucicama', 'Dragon flag negativ']] }; localStorage.setItem('gym_v1', JSON.stringify(s)); }, wk);
await page.reload(); await page.waitForTimeout(800);
const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_v1'))), names = s.wk.ex.map(x => x.name);
ok(names.join() === P[2][3].rows.filter(r => typeof r !== 'string').map(r => r[0]).join(), 'open Dan 4 updated to the new list');
ok(s.wk.ex[0].rows[0].done, 'ticked set kept');
const txt = await page.innerText('body'); ok(/landmine press/i.test(txt) && /lu raise/i.test(txt) && !/incline dumbbell/i.test(txt), 'shown on the workout screen');
ok(P[1][3].rows.some(r => r[0] === 'Kosi bench s bucicama') && P[2][1].rows.every(r => r[0] !== 'Dipovi na paralelama'), 'done weeks untouched');
ok([3, 4].every(w => P[w][1].rows.some(r => r[0] === 'Dipovi na paralelama')), 'dips on Dan 2 in weeks 4 and 5');
await page.screenshot({ path: '/tmp/d4.png', fullPage: true });
ok(!errs.length, 'no page errors ' + errs); await b.close(); console.log(fails ? 'FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
