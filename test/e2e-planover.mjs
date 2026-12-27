// All days of the plan done: Home must say "Plan finished", not show Dan 1 as missed (his photo, 27.12.2026).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), page = await (await br.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })).newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.clock.setFixedTime(new Date('2026-12-27T12:25:00'));
await page.goto('http://localhost:4173/gym/'); await page.click('.navb >> text=Plans'); await page.click('.plangal >> text=Kružni trening'); await page.click('text=Start this plan'); await page.click('text=Pause and start'); await page.waitForTimeout(400);
const state = async (n, extra = {}) => { await page.evaluate(([n, extra]) => { const s = JSON.parse(localStorage.getItem('gym_v1')), ds = ['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-27'];
  s.done = { '2_0': 'skip', '2_1': 'skip', '2_2': 'skip', '2_3': 'skip' }; s.history = []; ds.forEach((d, i) => { s.sched['1_' + i] = d; if (i < n) { s.done['1_' + i] = true; s.history.unshift({ ts: +new Date(d + 'T10:00:00'), plan: 'Ciklus 2', key: '1_' + i, name: 'Tjedan 1 · Dan ' + (i + 1), date: d, synced: true, err: '' }); } });
  Object.assign(s.done, extra); s.view = 'home'; localStorage.setItem('gym_v1', JSON.stringify(s)); }, [n, extra]); await page.reload(); await page.waitForTimeout(500); };
const txt = () => page.locator('.scroll').innerText();
await state(4); let t = await txt();
ok(!/missed/i.test(t) && !/Open workout/.test(t), 'all done: nothing missed, no Open workout');
ok(/plan finished/i.test(t) && /4 of 8 days done · 4 skipped/.test(t), 'all done: Plan finished, 4 of 4');
await page.click('text=Show days'); await page.waitForTimeout(300); ok(await page.locator('text=Done ✓').count() === 4, 'calendar still shows 4 done'); await page.screenshot({ path: '/tmp/over.png' });
await page.click('text=Choose next plan'); ok(await page.locator('.plangal').count() === 2, 'button opens Plans');
await state(3); t = await txt(); ok(/DAN 4/i.test(t) && /Open workout/.test(t) && !/plan finished/i.test(t), '3 of 4 done: Dan 4 is next');
await state(0); t = await txt(); ok(/missed/i.test(t) && /DAN 1/i.test(t), 'really missed day still shows as missed');
await state(3, { '1_3': 'skip' }); t = await txt(); ok(/plan finished/i.test(t) && /3 of 8 days done · 5 skipped/.test(t), 'last day skipped: finished, 1 skipped');
ok(!errs.length, 'no page errors ' + errs.join()); await br.close(); process.exit(fails ? 1 : 0);
