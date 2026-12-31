// Jelena's phone as in the photo of 24.12.: last kickback set lighter than the rest. Previous must say 6.8 kg.
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/', PROG = JSON.parse(fs.readFileSync('test/jelena-program.json'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().method() === 'GET' ? { ok: true, program: PROG } : { ok: true, written: 1 }) }));
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('.navb >> text=Profile'); await page.click('.chip >> text=Jelena');
await page.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await page.fill('input >> nth=1', 'k');
await page.click('button.btn-p >> text=Load program'); await page.waitForSelector('text=Reload program from Sheet');
const seeded = await page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.includes('jelena')), s = JSON.parse(localStorage.getItem(key));
  const DAY = s.prog, R = 'Cable Kickback - RIGHT', L = 'Cable Kickback - LEFT', ws = [6.8, 6.8, 6.8, 4.5];
  const mk = r => ({ w: 4.5, reps: r.map(String), best: 9, date: 'Tue 22.12.', felt: { 4.5: { f: 'ok', date: 'Tue 22.12.' } } });
  s.log = { [R]: mk([12, 12, 12, 12]), [L]: mk([15, 15, 15, 12]) };
  s.history = [{ ts: Date.now() - 2 * 864e5, dated: 1, key: '3_3', name: 'Week 3 · Day D', date: 'Tue 22.12.', dur: '60:00', sets: 8, synced: true, ex: [[R, [12, 12, 12, 12]], [L, [15, 15, 15, 12]]].map(([n, r]) => ({ n, k: 'kg', s: 0, f: 'ok', r: r.map((q, i) => [String(ws[i]), String(q), 1]) })) }];
  const x = side => ({ name: side, how: '', sec: 'MAIN', kind: 'kg', rest: 90, plan: ['12-15 reps', '12-15 reps', '12-15 reps'], planW: null, base: 3, variant: null, prev: s.log[side], res: null, meta: { base: 'Cable Kickback' }, rows: [0, 1, 2].map(() => ({ w: '4.5', reps: '12', done: false, manual: false })), warm: { w: '', reps: '12', done: false, skipped: false, manual: false }, pair: side === R ? 1 : undefined });
  s.wk = { ...s.wk, startedAt: Date.now() - 56 * 6e4, ex: [x(R), x(L)] }; s.view = 'exercise'; s.cur = 0; s.ss = {};
  localStorage.setItem(key, JSON.stringify(s)); return key;
});
await page.reload(); await page.waitForSelector('text=Previous'); await page.waitForTimeout(700);
const prev = page.locator('.card', { has: page.locator('.lbl', { hasText: /^Previous$/ }) }).last(), t = await prev.innerText();
ok(/6\.8 kg/i.test(t) && t.includes('12 × 6.8, 12 × 6.8, 12 × 6.8, 12 × 4.5'), 'right: ' + JSON.stringify(t));
ok((await page.locator('.felthint').innerText()).includes('at 6.8 kg it felt ok'), 'felt hint at 6.8 kg');
ok(await page.locator('.setrow:not(.warmrow) input').nth(1).inputValue() === '6.8', 'first set offers 6.8 kg');
await page.screenshot({ path: '/tmp/lastset.png' });
await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.cur = 1; localStorage.setItem(k, JSON.stringify(s)); }, seeded);
await page.reload(); await page.waitForSelector('text=Previous');
ok((await prev.innerText()).includes('15 × 6.8, 15 × 6.8, 15 × 6.8, 12 × 4.5'), 'left shows 15 × 6.8');
ok(!errs.length, 'no page errors ' + errs.join());
await browser.close(); process.exitCode = fails ? 1 : 0;
