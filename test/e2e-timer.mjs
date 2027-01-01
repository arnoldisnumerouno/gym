// Full-screen timer: EMOM (work, rest with reps, next minute by itself), a hold in seconds, screen stays on, phone locked for long.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { window.__lock = { on: 0, asked: 0 }; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { __lock.on++; __lock.asked++; const l = { released: false, release: async () => { if (!l.released) { l.released = true; __lock.on--; } } }; window.__last = l; return l; } } }); });
const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '0')); // starts full screen, the bar is the default
await page.clock.install({ time: new Date('2026-12-28T09:00:00') });
const run = async s => { for (let i = 0; i < s * 2; i++) await page.clock.runFor(500); await page.waitForTimeout(60); };
const S = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); return { work: s.work, rest: s.rest, cur: s.wk.ex[s.cur].name, ex: Object.fromEntries(s.wk.ex.map(x => [x.name, x.rows.map(r => [r.done, r.reps])])) }; });
const lock = () => page.evaluate(() => window.__lock), T = () => page.locator('.timer').innerText();
// Design rule: red is the accent, so in the timer only the main button may use it; no coloured frame; texts at least 14 px.
const look = (sel, n) => page.evaluate(q => { const t = document.querySelector(q), bad = []; let pr = 0; [t, ...t.querySelectorAll('*')].forEach(e => { const c = getComputedStyle(e), red = 'rgb(255, 43, 74)'; if (e.matches('.btn-p')) { pr++; return; } if (c.color === red || c.backgroundColor === red || (c.borderTopColor === red && c.borderTopWidth !== '0px') || c.boxShadow.includes('inset')) bad.push(e.className || e.tagName); if (e.children.length === 0 && e.textContent.trim() && parseFloat(c.fontSize) < 14) bad.push('small text ' + e.textContent); }); return { bad, pr }; }, sel).then(r => ok(!r.bad.length && r.pr <= 1, n + ': no red outside the main button ' + r.bad.join()));
const PU = 'Sklek na koljenima (deficit)', UR = 'Upright row (sipka)';
await page.goto('http://localhost:4173/gym/'); await run(1);
await page.click('.navb >> text=Plans'); await page.click('.plangal >> text=Kružni trening'); await page.click('text=Start this plan'); await page.click('text=Pause and start'); await run(1);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); [0, 1, 2, 3].forEach(i => { s.done['1_' + i] = true; }); s.view = 'home'; localStorage.setItem('gym_v1', JSON.stringify(s)); });
await page.reload(); await run(1);
await page.click('text=Open workout'); await page.click('text=Start workout'); await run(1); await page.click('.exrow >> text=Knee push-up'); await run(1);
ok((await lock()).on === 0, 'no lock before a timer');
await page.click('.starttimer'); await run(1);
ok(/get ready/i.test(await T()) && (await lock()).on === 1, 'get ready, screen kept on');
await page.waitForTimeout(400); const box = await page.locator('.timer').boundingBox(); ok(box.width === 360 && box.height === 740, 'covers the whole screen');
await run(10); ok(/work/i.test(await T()) && /0:0[4-7]/.test(await T()) && /to 1:00/.test(await T()), 'work counts up'); await look('.timer', 'work'); await page.screenshot({ path: '/tmp/t-work.png' });
await run(54.5); let s = await S(), t = await T();
ok(!s.work && s.rest.auto && s.ex[PU][0][0] === true && s.cur === UR, 'minute over: set ticked, rest on, upright row next'); ok(/How many reps/i.test(t), 'asks for reps');
ok(/−(0:5\d|1:00)/.test(t), 'rest counts down with a minus'); await page.fill('.timerreps input', '22'); await page.locator('.timerreps [aria-label="One rep more"]').click(); await run(1); await look('.timer', 'rest with reps'); await page.screenshot({ path: '/tmp/t-rest.png' });
const h = await page.evaluate(() => { const e = document.querySelector('.timer'); return e.scrollHeight - e.clientHeight; }); ok(h <= 0, 'rest screen fits without scrolling');
const end = s.rest.endAt; await run(60); s = await S();
ok(s.ex[PU][0][1] === '23', 'reps saved'); ok(s.work && s.work.startAt === end && s.ex[UR][0][0] === false, 'next minute started by itself, exactly at the end of the rest');
ok((await lock()).asked === 1 && (await lock()).on === 1, 'same lock through work and rest');
const we = s.work.endAt; await page.click('text=Done early'); await run(1); s = await S(); ok(s.rest.endAt === we + 60000 && s.ex[UR][0][0], 'done early keeps the EMOM clock');
await page.evaluate(() => { window.__last.release(); document.dispatchEvent(new Event('visibilitychange')); }); await run(1); ok((await lock()).on === 1, 'lock asked again after the app was hidden');
await page.clock.fastForward(20 * 60000); await run(1); s = await S();
ok(!s.work && Object.values(s.ex).flat().filter(r => r[0]).length === 2, 'phone locked 20 min: nothing ticked by itself'); ok((await lock()).on === 0, 'screen may turn off again');
await page.click('.timer >> text=Close'); await page.waitForTimeout(50); await run(1); ok(await page.locator('.timer').count() === 0, 'closed');
await page.locator('.backbtn').click(); await run(1); await page.click('.exrow >> text=/hollow/i'); await run(1);
await page.click('.starttimer'); await run(31.5); s = await S(); const hb = s.ex['Hollow body hold'];
ok(hb[0][0] && !hb[1][0] && s.rest && !s.rest.auto && !/How many/i.test(await T()), 'hold 25 s: ticked, full-screen rest, no reps question');
await run(65); ok(/rest over/i.test(await T()) && !(await S()).work, 'hold: next set waits for a tap');
await page.click('.timer >> text=Start 25 s'); await run(2); await page.click('.timer >> text=Stop'); await run(1); s = await S(); ok(!s.work && !s.ex['Hollow body hold'][1][0] && (await lock()).on === 0, 'stop: not ticked, lock released');
// ordinary rest after a tick: full screen, pull down to the bar, pull up again, choice remembered
const pull = async (sel, from, by) => { const b = await page.locator(sel).boundingBox(), x = b.x + 60, y = b.y + from; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x, y + (by * i) / 6); await page.mouse.up(); await run(1); };
await page.locator(`[aria-label="Mark set ${2} done"], [aria-label^="Set ${2} done. Tap"]`).click(); await run(1); ok(await page.locator('.timer').count() === 1 && /−0:5\d|−1:/.test(await T()), 'ticking a set opens the rest full screen'); await page.waitForTimeout(400); await look('.timer', 'rest'); await page.screenshot({ path: '/tmp/t-normal.png' });
await pull('.timer', 150, 40); ok(await page.locator('.timer').count() === 1, 'a short pull does nothing');
await pull('.timer', 150, 200); ok(await page.locator('.timer').count() === 0 && await page.locator('.timermini').count() === 1, 'pulled down: small bar'); await page.waitForTimeout(400); await look('.timermini', 'small bar'); await page.waitForTimeout(100); await page.screenshot({ path: '/tmp/t-mini.png' });
const mb = await page.locator('.timermini').boundingBox(); ok(await page.locator('.nextbar').count() === 0 && await page.evaluate(() => { const c = ['.timermini [aria-label="15 seconds less"]', '.timermini [aria-label="15 seconds more"]', '.ministop'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.top + r.height / 2; }); return Math.max(...c) - Math.min(...c) <= 3; }), 'one bar, one row: −15, +15 and Skip on the same line'); ok(Math.abs(mb.y + mb.height - 740) <= 1 && mb.height <= 110, 'it sits at the bottom, ' + Math.round(mb.height) + ' px high'); ok(await page.evaluate(() => [...document.querySelectorAll('.timermini button')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.right <= 360; })), 'buttons at least 44 px and inside 360 px'); ok((await lock()).on === 1, 'screen still stays on');
await pull('.timermini', 20, -80); ok(await page.locator('.timer').count() === 1, 'pulled up: full screen');
await page.click('[aria-label="Minimise timer"]'); await run(1); await page.click('.ministop'); await run(1); ok(!(await S()).rest, 'stop on the bar');
await page.locator(`[aria-label="Mark set ${3} done"], [aria-label^="Set ${3} done. Tap"]`).click(); await run(1); ok(await page.locator('.timermini').count() === 1 && await page.locator('.timer').count() === 0, 'next rest stays small');
await page.click('.timermini', { position: { x: 60, y: 30 } }); await run(1); ok(await page.locator('.timer').count() === 1, 'tap on the bar opens it');
// How did it feel? is asked on the timer too
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.settings.askEach = true; s.rest = { endAt: Date.now() + 60000, dur: 60000 }; localStorage.setItem('gym_v1', JSON.stringify(s)); }); await page.reload(); await run(1);
ok(await page.locator('.timerfelt').count() === 1, 'felt question on the timer'); await page.click('.timerfelt >> text=easy'); await run(1); ok(await page.locator('.timerfelt').count() === 0, 'answered');
// small bar: the felt question is inside it, and Next from it opens the next exercise while the rest goes on
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.felt = {}; localStorage.setItem('gym_v1', JSON.stringify(s)); }); await page.click('[aria-label="Minimise timer"]'); await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gym_v1')); s.wk.felt = {}; localStorage.setItem('gym_v1', JSON.stringify(s)); }); await page.reload(); await run(1);
ok(await page.locator('.exscr .askfelt').count() === 1 && await page.locator('.nextbar').count() === 0, 'felt question on the screen, one bar at the bottom'); await page.waitForTimeout(300); await page.screenshot({ path: '/tmp/t-minifelt.png' });
await page.click('.askfelt >> text=easy'); await run(1); const c0 = (await S()).cur; await page.click('.timermini .nextbtn'); await run(1); s = await S();
ok(s.cur !== c0 && !!s.rest && await page.locator('.timermini').count() === 1, 'Next from the timer bar: next exercise, rest goes on');
await page.click('.ministop'); await run(1); ok(await page.locator('.timermini').count() === 0, 'timer stopped');
ok(!errs.length, 'no page errors ' + errs.join()); await br.close(); process.exit(fails ? 1 : 0);
