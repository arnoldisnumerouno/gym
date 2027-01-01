// Skipping a set: counters drop the skipped set (2/3, not 2/4) and the yellow "last set" moves to the last set still to do.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('.exrow >> text=Barbell back squat');
const rows = page.locator('.setrow:not(.warmrow)'); const n = await rows.count();
const hint = k => rows.nth(k).locator('.hint').last().innerText();
ok(n >= 3, 'squat has ' + n + ' sets');
ok(await hint(n - 1) === 'last set', 'before skip: last row is "last set"');
await rows.nth(0).locator('.tick').click(); await rows.nth(1).locator('.tick').click();
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Skip this set');
ok(await hint(n - 2) === 'last set', 'after skip: set ' + (n - 1) + ' is "last set"');
ok(await hint(n - 1) !== 'last set', 'skipped set no longer "last set"');
const live = n - 1, left = live - 2;
ok(await page.locator('text=' + left + ' of ' + live + ' sets left').count() === 1, 'sets left counts ' + live);
await page.click('.ministop'); // the small timer hides the sets line, so stop it first
ok(await page.locator('text=2 of ' + live + ' sets').count() === 1, 'bottom bar 2 of ' + live);
await page.click('text=Exercises');
ok(await page.locator('.exrow', { hasText: 'Barbell back squat' }).locator('text=2/' + live).count() === 1, 'list badge 2/' + live);
await page.click('.exrow >> text=Barbell back squat');
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Undo skip');
ok(await hint(n - 1) === 'last set', 'undo skip: last row is "last set" again');

// skip exercise, then undo: a set skipped by hand before stays skipped
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Skip this set');
await page.click('text=Skip exercise'); await page.locator('.sheet button').nth(0).click();
await page.click('.exrow >> text=Barbell back squat'); await page.click('text=Undo skip'); await page.click('.sheet button >> text=Undo skip');
ok(await rows.nth(n - 1).locator('text=skipped').count() + await page.locator('text=Set ' + n + ' skipped').count() >= 1, 'undo exercise skip keeps set ' + n + ' skipped');
ok(await page.locator('text=Set 3 skipped').count() === 0, 'undo exercise skip restores set 3');
// skip every set by hand: shows Skipped and counts as finished
await page.click('text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
const prog0 = await page.locator('.nextinfo').getAttribute('aria-label');
for (let k = 1; k <= n; k++) { await page.click('[aria-label="More actions for set ' + k + '"]'); await page.click('.sheet button >> text=Skip this set'); }
ok(await page.locator('text=All sets skipped').count() === 1, 'header: All sets skipped');
ok(await page.locator('.nextbar >> text=Skipped').count() === 1, 'bottom bar: Skipped');
const prog1 = await page.locator('.nextinfo').getAttribute('aria-label'); const d = s => +s.match(/(\d+) done/i)[1];
ok(d(prog1) === d(prog0) + 1, 'all sets skipped counts as finished (' + d(prog0) + ' -> ' + d(prog1) + ')');
await page.click('text=Exercises');
ok(await page.locator('.exrow', { hasText: 'Barbell back squat' }).locator('text=Skipped').count() === 1, 'list badge Skipped, not 0/0');
// PR follows the ticks
await page.click('.exrow >> text=Barbell back squat'); await page.click('text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('gym_v1')); const x = st.wk.ex[st.cur]; x.prev = { w: 5, reps: [8], best: 5 }; localStorage.setItem('gym_v1', JSON.stringify(st)); });
await page.reload(); await page.waitForSelector('.setrow');
const r2 = page.locator('.setrow:not(.warmrow)');
await r2.nth(0).locator('.tick').click(); await page.waitForTimeout(100);
const prs = () => page.evaluate(() => (JSON.parse(localStorage.getItem('gym_v1')).wk.newPrs || []).length);
ok(await prs() === 1, 'tick above best: 1 new PR');
await r2.nth(0).locator('.tick').click(); await page.waitForTimeout(100);
ok(await prs() === 0, 'untick: PR removed');
await r2.nth(0).locator('.tick').click(); await page.click('[aria-label="More actions for set 1"]'); await page.click('.sheet button >> text=Skip this set'); await page.waitForTimeout(100);
ok(await prs() === 0, 'skip the PR set: PR removed');
// warm-up weight stays once ticked
const wv0 = await page.locator('[aria-label="Warm-up weight"]').inputValue();
await page.click('[aria-label="Mark warm-up done"]');
const w1 = page.locator('[aria-label="Set 1 weight"]'); await w1.fill(String(+(await w1.inputValue()) + 20)); await w1.press('Enter'); await page.waitForTimeout(100);
ok(await page.locator('[aria-label="Warm-up weight"]').inputValue() === wv0, 'warm-up stays ' + wv0 + ' after ticking');
await page.click('[aria-label="Warm-up done. Tap to undo"]');
ok(await page.locator('[aria-label="Warm-up weight"]').inputValue() !== wv0, 'warm-up follows again after undo');
// unticking a set stops the rest timer
await page.click('text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
await r2.nth(1).locator('.tick').click(); ok(await page.locator('.ringwrap').count() === 1, 'tick starts rest');
await r2.nth(1).locator('.tick').click(); ok(await page.locator('.ringwrap').count() === 0, 'untick stops rest');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); process.exit(fails ? 1 : 0);
