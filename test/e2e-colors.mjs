// Colour rule: red is the accent, allowed only on the main button and the active tab; a done set is green.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })).newPage();
await p.addInitScript(() => localStorage.getItem('gym_timer_bar') ?? localStorage.setItem('gym_timer_bar', '1'));
const look = async n => { await p.waitForTimeout(500); if (process.env.SHOTS) await p.screenshot({ path: '/tmp/c-' + n.replace(/ /g, '-') + '.png' });
  const bad = await p.evaluate(() => { const r = ['rgb(255, 43, 74)', 'rgb(224, 24, 58)']; return [...document.querySelectorAll('.ph *')].filter(e => { const c = getComputedStyle(e); return !e.closest('.btn-p,.btn-w,.navb') && e.getBoundingClientRect().height && (r.includes(c.color) || r.includes(c.backgroundColor) || (r.includes(c.borderTopColor) && c.borderTopWidth !== '0px')); }).map(e => e.tagName + ' ' + e.textContent.slice(0, 20)).join('; '); }); ok(!bad, n + ': red only on the main button ' + bad); };
await p.goto('http://localhost:4173/gym/'); await p.waitForSelector('text=Open workout'); await look('home');
for (const t of ['Plans', 'Exercises', 'Market', 'Profile']) { await p.click('.navb >> text=' + t); await look(t); }
await p.click('.navb >> text=Home'); await p.click('text=Open workout'); await p.click('text=Start workout'); await look('workout');
await p.click('.exrow >> text=Barbell back squat'); await p.locator(`[aria-label="Mark set ${1} done"], [aria-label^="Set ${1} done. Tap"]`).click(); await look('exercise with timer');
ok(await p.locator('.r .tick.on i').first().evaluate(e => getComputedStyle(e).backgroundColor) === 'rgb(48, 209, 88)', 'done set is green');
await p.click('.ministop'); await look('exercise'); await p.click('[aria-label="More actions for set 2"]'); await look('set menu');
await b.close(); process.exitCode = fails ? 1 : 0;
