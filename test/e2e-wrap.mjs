// Nothing breaks or is cut on a narrow phone: button and label texts stay on one line, no text is cut with "…", nothing leaves the screen.
// Walks every screen and every exercise of day 1 for all three people and both of Arnold's plans. Run: node test/e2e-wrap.mjs [width]
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const W = +(process.argv[2] || 360), PROG = { Jelena: JSON.parse(fs.readFileSync('test/jelena-program.json')), Aaron: JSON.parse(fs.readFileSync('test/aaron-program.json')) };
const b = await chromium.launch(), seen = new Map(); let who = 'Arnold';
const ctx = await b.newContext({ viewport: { width: W, height: 740 }, hasTouch: true, isMobile: true });
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG[who] }) }));
const p = await ctx.newPage(); p.setDefaultTimeout(8000);
await p.addInitScript(() => localStorage.getItem('gym_timer_min') ?? localStorage.setItem('gym_timer_min', '1'));
const scan = async n => {
  await p.waitForTimeout(260);
  const r = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('.ph *').forEach(e => {
      const c = getComputedStyle(e), R = e.getBoundingClientRect(), t = (e.textContent || '').trim(); if (!R.width || !t) return;
      const own = [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()), id = ' ' + e.tagName + '.' + e.className + ' | ' + t.slice(0, 60);
      if (c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.push('CUT ' + id);
      if (c.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 2) out.push('CUT ' + id);
      if (own && R.right > innerWidth + 1) out.push('OFF ' + id);
      if (own && e.closest('.btn,.chip,.lbl,.pill,.sidetag,.backbtn') && !e.closest('.nextname') && !e.querySelector('svg')) {
        const g = document.createRange(); g.selectNodeContents(e); const tops = [...g.getClientRects()].filter(q => q.width > 1).map(q => q.top);
        if (Math.max(...tops) - Math.min(...tops) > parseFloat(c.fontSize) * 0.9) out.push('WRAP' + id);
      }
    });
    return out;
  });
  r.forEach(x => { if (!seen.has(x)) seen.set(x, n); });
};
await p.goto('http://localhost:4173/gym/');
for (who of ['Arnold', 'Kružni trening', 'Jelena', 'Aaron']) {
  if (who === 'Kružni trening') { await p.click('.navb >> text=Plans'); await p.click('.plangal >> text=Kružni trening'); await scan('plan page'); await p.click('text=Start this plan'); await p.click('text=Pause and start'); }
  await p.click('.navb >> text=Profile');
  if (PROG[who]) {
    await p.click('.chip >> text=' + who); await p.waitForTimeout(300);
    await p.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await p.fill('input >> nth=1', 'k');
    await p.click('button.btn-p >> text=Load program'); await p.waitForSelector('text=Reload program from Sheet');
  }
  await scan('Profile'); for (const t of ['Plans', 'Exercises', 'Market', 'Home']) { await p.click('.navb >> text=' + t); await scan(t); }
  const show = p.locator('text=Show days'); if (await show.count()) { await show.click(); await scan('Home days'); }
  await p.locator('.card .btn-p').first().click(); await scan('workout');
  await p.click('text=Reorder'); await scan('reorder'); await p.click('button >> text=/^Done$/'); await p.click('text=Start workout');
  const n = await p.locator('.exrow').count();
  for (let i = 0; i < n; i++) {
    await p.locator('.exrow').nth(i).click(); await scan('exercise');
    const t = p.locator('.setrow:not(.warmrow) .tick');
    if (await t.count()) { await t.first().click(); await scan('exercise + timer'); if (await p.locator('.ministop').count()) await p.click('.ministop'); else if (await p.locator('.timermini').count()) { await p.click('.timermini .feltskip'); if (await p.locator('.ministop').count()) await p.click('.ministop'); } }
    await p.locator('.backbtn').first().click();
  }
  await scan('workout started'); await p.click('text=Finish workout'); await scan('summary');
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const s = JSON.parse(localStorage[k]); if (s && s.view) { s.view = 'home'; s.rest = null; localStorage[k] = JSON.stringify(s); } } catch { /* other keys */ } } });
  await p.reload(); await p.waitForSelector('.navb');
}
const g = {}; for (const [x, w] of seen) (g[w] ||= []).push(x);
for (const w in g) { console.log('## ' + w + ' (' + g[w].length + ')'); g[w].slice(0, 16).forEach(x => console.log('  ' + x)); }
console.log(seen.size ? 'FAIL ' + seen.size + ' texts break or are cut at ' + W + ' px' : 'ok   nothing breaks or is cut at ' + W + ' px');
await b.close(); process.exitCode = seen.size ? 1 : 0;
