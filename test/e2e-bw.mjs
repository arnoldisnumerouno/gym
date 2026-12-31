import { makeWorkout } from '../src/logic.js';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
// seed a previous squat best of 80 kg so 87.5 counts as a PR
const log = { 'Cucanj sa sipkom': { w: 80, reps: [5], best: 80, date: '2026-11-20' } };
const seed = JSON.stringify({ v: 1, log, wk: makeWorkout(1, 0, log) });
await page.addInitScript(sd => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('gym_v1', sd); } }, seed);
await page.goto(URL); await page.waitForSelector('text=Open workout');
const xp = async () => parseInt((await page.locator('text=/\\d+ \\/ \\d+ XP/').innerText()));
ok(await page.locator('.lbl', { hasText: 'Body weight' }).count() === 1, 'Body weight card on Home');
ok(await page.locator('text=Not logged today').count() === 1, 'status: not logged today');
const x0 = await xp();
await page.fill('#bwin', '82.4'); await page.click('.card:has(#bwin) >> text=Save');
ok(await page.locator('text=Body weight saved · +5 XP').count() === 1, 'toast +5 XP');
ok(await page.locator('text=Logged today · 82.4 kg').count() === 1, 'status shows 82.4');
ok(await xp() === x0 + 5, 'XP +5');
await page.fill('#bwin', '82.1'); await page.click('.card:has(#bwin) >> text=Save');
ok(await page.locator('text=Logged today · 82.1 kg').count() === 1 && await xp() === x0 + 5, 'same day: replaced, no extra XP');
ok(await page.locator('.bwbars div').count() === 1, 'one bar for one day');
await page.reload(); await page.waitForSelector('text=Open workout');
ok(await page.locator('text=Logged today · 82.1 kg').count() === 1 && await page.inputValue('#bwin') === '82.1', 'kept after reload');
await page.screenshot({ path: 'test/shot-home-bw.png', fullPage: true });
// PR flow
await page.click('text=Open workout'); await page.click('text=Start workout'); await page.click('text=Barbell back squat');
await page.locator('.setrow:not(.warmrow) input').nth(1).fill('87.5'); await page.locator('.setrow:not(.warmrow) input').nth(1).blur(); await page.locator('.setrow:not(.warmrow) .tick').first().click();
await page.click('text=Exercises'); await page.click('text=Finish workout');
ok(await page.locator('.scroll >> text=New personal best').count() === 1, 'summary shows new PR');
await page.click('text=Save and close'); await page.waitForTimeout(600);
await page.click('.navb >> text=Home'); await page.waitForTimeout(300);
const prCard = page.locator('.card:has(.lbl:text("Recent personal bests"))');
ok(/Barbell squat|Back squat|squat/i.test(await prCard.innerText()) && /87.5 kg/.test(await prCard.innerText()), 'PR on Home: ' + (await prCard.innerText()).replace(/\n/g, ' | '));
await page.evaluate(() => document.querySelector('.scroll').scrollTo(0, 2000)); await page.screenshot({ path: 'test/shot-home-pr.png' });
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); console.log(fails ? fails + ' FAILS' : 'E2E BW PASS'); process.exit(fails ? 1 : 0);
