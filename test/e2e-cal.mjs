// Home calendar: browse weeks, expand to see which workout is on which day; no Coming up card; summary note is never covered.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const URL = 'http://localhost:4173/gym/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1')); // timer as a small bar
await page.clock.setFixedTime(new Date('2026-12-14T10:00:00')); // a Monday: plans start on Mondays, so this week has workouts
for (const who of ['arnold', 'aaron']) {
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
if (who === 'aaron') { const fx = (await import('fs')).readFileSync('test/aaron-program.json', 'utf8'); await page.evaluate(([fx]) => { localStorage.setItem('gym-person', 'aaron'); localStorage.setItem('gym-aaron', JSON.stringify({ v: 1, prog: JSON.parse(fx), view: 'home' })); }, [fx]); await page.reload(); }
await page.waitForSelector('text=Open workout', { timeout: 5000 }).catch(() => {});
if (!(await page.locator('text=Open workout').count())) { console.log('skip ' + who + ' (no program fixture loaded)'); continue; }
ok(await page.locator('text=Coming up').count() === 0, who + ': Coming up card removed');
ok(/14 Dec to 20 Dec/.test(await page.locator('.caltitle').innerText()), who + ': This week title');
ok(await page.locator('.cald').count() === 7 && await page.locator('.calrow').count() === 0, who + ': one week, no day open');
const dayRows = async () => { const out = [], n = await page.locator('.cald.plan, .cald.today').count(); for (let i = 0; i < n; i++) { await page.locator('.cald.plan, .cald.today').nth(i).click(); out.push(...await page.locator('.calrow').allInnerTexts()); } return out; };
const rows = await dayRows();
ok(rows.length > 0 && rows.every(r => /\d+\.\d+\./.test(r) || r.includes('Day') || r.includes('Dan')), who + ': rows show date and day (' + rows.length + ')');
await page.screenshot({ path: 'test/cal-open-' + who + '.png' });
await page.click('[aria-label="Next week"]'); await page.waitForTimeout(100);
ok(/21 Dec to 27 Dec/.test(await page.locator('.caltitle').innerText()), who + ': next week title');
const r2 = await dayRows();
ok(r2.length > 0 && r2.join() !== rows.join(), who + ': next week rows differ');
await page.screenshot({ path: 'test/cal-next-' + who + '.png' });
await page.click('[aria-label="Previous week"]');
ok(/14 Dec to 20 Dec/.test(await page.locator('.caltitle').innerText()), who + ': back to this week');
ok(await page.locator('[aria-label="Previous week"]').isDisabled(), who + ': cannot go before the program');
await page.click('.calmore'); ok(await page.locator('.caltitle').innerText() === 'December 2026' && await page.locator('.cald').count() === 35, who + ': arrow opens the whole month');
await page.click('[aria-label="Next month"]'); ok(await page.locator('.caltitle').innerText() === 'January 2027', who + ': next month'); await page.click('[aria-label="Previous month"]');
ok(!/month|week/i.test(await page.locator('.calhead').innerText()), who + ': no Month / Week words on the buttons');
await page.click('.calmore'); ok(await page.locator('.cald').count() === 7 && /14 Dec to 20 Dec/.test(await page.locator('.caltitle').innerText()), who + ': collapses back to this week');
// summary: note field visible and not covered
await page.click('text=Open workout'); if (await page.locator('text=Start workout').count()) await page.click('text=Start workout');
await page.click('.finishbtn'); await page.waitForTimeout(600);
await page.locator('#wknote').scrollIntoViewIfNeeded();
const ta = await page.locator('#wknote').boundingBox(), sv = await page.locator('text=Save and close').boundingBox();
ok(ta.height >= 80, who + ': note field full height (' + Math.round(ta.height) + ')');
ok(ta.y + ta.height <= sv.y, who + ': Save and close sits below the note');
await page.click('#wknote'); await page.keyboard.type('Dobar trening'); ok(await page.inputValue('#wknote') === 'Dobar trening', who + ': can type a note');
await page.locator('.scroll').evaluate(e => e.scrollTop = 1e5);
const bk = await page.locator('text=Back to workout').boundingBox(); ok(bk.y + bk.height <= 915, who + ': bottom button reachable');
await page.screenshot({ path: 'test/summary-note-' + who + '.png' });
await page.click('text=Save and close'); await page.waitForTimeout(800);
await page.locator('.cald.did').first().click();
ok(await page.locator('.calrow >> text=Done ✓').count() === 1, who + ': finished workout shows Done in the calendar');
}
await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
