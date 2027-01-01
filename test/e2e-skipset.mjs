// Skipping a set: counters drop the skipped set (2/3, not 2/4) and the yellow "last set" moves to the last set still to do.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await page.goto(URL); await page.waitForSelector('text=Open workout');
await page.click('text=Open workout'); await page.click('text=Start workout');
await page.click('.exrow >> text=Barbell back squat');
const rows = page.locator('.setrow:not(.warmrow)'); const n = await rows.count();
ok(n >= 3, 'squat has ' + n + ' sets');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.locator(`[aria-label="Mark set ${2} done"], [aria-label^="Set ${2} done. Tap"]`).click();
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Skip this set');
ok(/last set/.test(await page.locator('.cur .cursub').innerText()) === (n === 4), 'after skip: set 3 is the last set'); ok(await page.locator('.skippedrow', { hasText: 'Set ' + n + ' skipped' }).count() === 1, 'row says skipped');
const live = n - 1, left = live - 2;
await page.click('.ministop');
await page.click('.backbtn');
ok(await page.locator('.exrow', { hasText: 'Barbell back squat' }).locator('text=2/' + live).count() === 1, 'list badge 2/' + live);
await page.click('.exrow >> text=Barbell back squat');
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Undo skip');
ok(await page.locator('.skippedrow').count() === 0, 'undo skip: set is back');

// skip exercise, then undo: a set skipped by hand before stays skipped
await page.click('[aria-label="More actions for set ' + n + '"]'); await page.click('.sheet button >> text=Skip this set');
await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Skip exercise'); await page.locator('.sheet button').nth(0).click();
await page.click('.exrow >> text=Barbell back squat'); await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Undo skip'); await page.click('.sheet button >> text=Undo skip');
ok(await rows.nth(n - 1).locator('text=skipped').count() + await page.locator('text=Set ' + n + ' skipped').count() >= 1, 'undo exercise skip keeps set ' + n + ' skipped');
ok(await page.locator('text=Set 3 skipped').count() === 0, 'undo exercise skip restores set 3');
// skip every set by hand: shows Skipped and counts as finished
await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
const prog0 = await page.locator('.seg').getAttribute('aria-label');
for (let k = 1; k <= n; k++) { await page.click('[aria-label="More actions for set ' + k + '"]'); await page.click('.sheet button >> text=Skip this set'); }
ok(await page.locator('.skippedrow').count() === n && await page.locator('.nextbar').count() === 1, 'all sets skipped: Next shows');
const prog1 = await page.locator('.seg').getAttribute('aria-label'); const d = s => +s.match(/^(\d+)/)[1];
ok(d(prog1) === d(prog0) + 1, 'all sets skipped counts as finished (' + d(prog0) + ' -> ' + d(prog1) + ')');
await page.click('.backbtn');
ok(await page.locator('.exrow', { hasText: 'Barbell back squat' }).locator('text=Skipped').count() === 1, 'list badge Skipped, not 0/0');
// PR follows the ticks
await page.click('.exrow >> text=Barbell back squat'); await page.click('[aria-label="Exercise menu"]'); await page.click('.menu >> text=Reset exercise'); await page.click('.sheet button >> text=Reset exercise');
await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('gym_v1')); const x = st.wk.ex[st.cur]; x.prev = { w: 5, reps: [8], best: 5 }; localStorage.setItem('gym_v1', JSON.stringify(st)); });
await page.reload(); await page.waitForSelector('.setrow');
const r2 = page.locator('.setrow:not(.warmrow)');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.waitForTimeout(100);
const prs = () => page.evaluate(() => (JSON.parse(localStorage.getItem('gym_v1')).wk.newPrs || []).length);
ok(await prs() === 1, 'tick above best: 1 new PR');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.waitForTimeout(100);
ok(await prs() === 0, 'untick: PR removed');
await page.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await page.click('[aria-label="More actions for set 1"]'); await page.click('.sheet button >> text=Skip this set'); await page.waitForTimeout(100);
ok(await prs() === 0, 'skip the PR set: PR removed');
await page.click('[aria-label="Undo skip of set 1"]');
// warm-up weight stays once ticked
const wv0 = await page.locator('[aria-label="Warm-up weight"]').inputValue();
await page.click('[aria-label="Mark warm-up done"]');
const w1 = page.locator('[aria-label="Set 1 weight"]'); await w1.fill(String(+(await w1.inputValue()) + 20)); await w1.press('Enter'); await page.waitForTimeout(100);
ok(await page.locator('[aria-label="Warm-up weight"]').inputValue() === wv0, 'warm-up stays ' + wv0 + ' after ticking');
await page.click('[aria-label="Warm-up done. Tap to undo"]');
ok(await page.locator('[aria-label="Warm-up weight"]').inputValue() !== wv0, 'warm-up follows again after undo');
// unticking a set stops the rest timer
await page.locator(`[aria-label="Mark set ${2} done"], [aria-label^="Set ${2} done. Tap"]`).click(); ok(await page.locator('.timermini').count() === 1, 'tick starts rest');
await page.locator(`[aria-label="Mark set ${2} done"], [aria-label^="Set ${2} done. Tap"]`).click(); ok(await page.locator('.timermini').count() === 0, 'untick stops rest');
ok(errs.length === 0, 'no page errors ' + errs.join('; '));
await browser.close(); process.exit(fails ? 1 : 0);
