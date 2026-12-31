// An open Day 2 saved before push-ups were added gets Sklekovi; sets already ticked stay; export rows line up with the Sheet.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch(); const page = await browser.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
// open Dan 2 via Plans, tick one set of Scapular pull-up, then strip Sklekovi to fake the old version
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.click('text=Open Dan 2 >> nth=0');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.ex = s.wk.ex.filter(x => x.name !== 'Sklekovi'); s.wk.ex[0].rows[0].done = true; s.wk.startedAt = Date.now(); localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await page.waitForTimeout(500);
const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_v1')));
const names = s.wk.ex.map(x => x.name);
ok(names.indexOf('Sklekovi') === names.indexOf('FlexBar Tyler Twist') + 1, 'Sklekovi back after FlexBar');
ok(s.wk.ex[0].rows[0].done === true, 'ticked set kept');
ok(s.wk.ex.find(x => x.name === 'Sklekovi').rows.length === 3, 'Sklekovi 3 sets in week 1');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
