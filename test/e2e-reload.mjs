// Reload program from Sheet: days that were opened but not started get the new program; started days keep their sets.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', GOOD = JSON.parse(fs.readFileSync('test/jelena-program.json'));
const BAD = JSON.parse(JSON.stringify(GOOD)); BAD.weeks.forEach(W => Object.values(W.days).flat().forEach(e => { if (e.reps === '8-12') e.reps = 'Wed Aug 12 2026'; }));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
let prog = BAD;
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: prog }) }));
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await page.fill('input >> nth=1', 'k');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('gym_jelena_v1')));
const reps = (w, n) => w.ex.find(x => x.name === n).rows[0].reps;
// open Day B (Day A becomes a draft), nothing ticked
await page.click('.navb >> text=Plans'); await page.click('.planon'); await page.click('text=Active program'); await page.click('text=Open Day B >> nth=0'); await page.waitForTimeout(300);
let s = await st(); ok(reps(s.wk, 'Seated Cable Row') === '' && !!s.drafts['1_0'], 'bad data in open Day B and draft Day A');
prog = GOOD;
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_jelena_v1')); s.view = 'profile'; localStorage.setItem('gym_jelena_v1', JSON.stringify(s)); }); await page.reload(); await page.click('text=Reload program from Sheet'); await page.waitForTimeout(500);
s = await st(); ok(reps(s.wk, 'Seated Cable Row') === '8', 'open untouched Day B rebuilt: ' + reps(s.wk, 'Seated Cable Row'));
ok(!s.drafts['1_0'], 'untouched Day A draft dropped, will be rebuilt when opened');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
