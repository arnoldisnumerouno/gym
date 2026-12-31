// Plans: tap a day in any plan to see its exercises; the active plan can open that day as a workout, a plan not started cannot.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, isMobile: true });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await p.goto('http://localhost:4173/gym/'); await p.waitForSelector('text=Open workout');
await p.click('.navb >> text=Plans');
ok(await p.locator('.plangal .pill').first().innerText() === 'Active', 'status pill shows once');
await p.click('.plangal >> nth=1'); await p.click('text=Dan 3');
ok(/Dan 3/i.test(await p.locator('.disp').first().innerText()) && await p.locator('text=Band assisted pull-up').count() === 1, 'Plan 2 Dan 3 shows its exercises');
ok(await p.locator('text=Start this plan to train this day').count() === 1 && await p.locator('text=Open Dan 3').count() === 0, 'plan not started: no Open button');
ok(await p.locator('a >> text=Watch').count() >= 4, 'every exercise has a Watch link');
await p.click('.backbtn'); ok(await p.locator('text=Start this plan').count() === 1, 'back goes to the plan');
await p.click('.navb >> text=Plans'); await p.click('.planon'); await p.locator('.card', { hasText: 'Dan 2' }).first().click();
ok(await p.locator('text=Open Dan 2').count() === 1, 'active plan day has Open');
await p.click('text=Open Dan 2'); ok(/DAN 2/i.test(await p.locator('.wkhead .disp').innerText()), 'Open starts that day');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await b.close(); process.exit(fails ? 1 : 0);
