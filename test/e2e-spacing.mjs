// Spacing scale: every margin, padding and gap in the app is 0, 4, 8, 12 or 24 px, and so is the real distance between neighbours in a column.
// Walks every screen and sheet for all three people. Run: node test/e2e-spacing.mjs
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const PROG = { Jelena: JSON.parse(fs.readFileSync('test/jelena-program.json')), Aaron: JSON.parse(fs.readFileSync('test/aaron-program.json')) };
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }); let who = 'Arnold', n = 0; const seen = new Map();
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG[who] }) }));
const p = await ctx.newPage(); p.setDefaultTimeout(6000);
const scan = async s => { n++; await p.waitForTimeout(150); (await p.evaluate(() => {
  const out = [], on = v => [0, 4, 8, 12, 24].some(k => Math.abs(k - Math.abs(v)) < 0.6), box = e => e.getBoundingClientRect(), id = e => (e.className || e.tagName) + ' "' + e.textContent.slice(0, 18) + '"', rules = [...document.styleSheets].flatMap(q => [...q.cssRules]).filter(q => q.selectorText);
  document.querySelectorAll('.ph *').forEach(e => { if (!box(e).width || e.closest('svg,.confetti')) return; const c = getComputedStyle(e);
    for (const k of ['marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']) { const v = parseFloat(c[k]); if (Number.isNaN(v) || on(v)) continue;
      if (k.startsWith('margin') && /auto/.test(e.style.margin + rules.filter(q => e.matches(q.selectorText)).map(q => q.style.margin + q.style[k]).join())) continue; out.push(k + ' ' + v + ' ' + id(e)); }
    if (!(c.display === 'block' || (c.display === 'flex' && c.flexDirection === 'column')) || /center|between|around/.test(c.justifyContent) || e.closest('.timer')) return;
    const ch = [...e.children].filter(x => box(x).height && !['absolute', 'fixed'].includes(getComputedStyle(x).position) && getComputedStyle(x).display !== 'inline');
    for (let i = 1; i < ch.length; i++) { const d = box(ch[i]).top - box(ch[i - 1]).bottom; if (d > 0.6 && !on(d)) out.push('distance ' + d.toFixed(1) + ' ' + id(ch[i - 1]) + ' > ' + id(ch[i])); } });
  return out; })).forEach(x => seen.has(x) || seen.set(x, who + ' ' + s)); };
const open = async (q, s, close) => { if (!await p.locator(q).count()) return; await p.locator(q).first().click(); await scan(s); if (close) await p.locator(close).last().click(); };
await p.goto('http://localhost:4173/gym/');
for (who of ['Arnold', 'Jelena', 'Aaron']) {
  await p.click('.navb >> text=Profile'); await scan('profile');
  if (PROG[who]) { await p.click('.chip >> text=' + who); await p.waitForTimeout(300); await p.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await p.fill('input >> nth=1', 'k'); await p.click('button.btn-p >> text=Load program'); await p.waitForSelector('text=Reload program from Sheet'); await scan('profile'); }
  await p.click('.navb >> text=Plans'); await scan('plans'); await open('.planon', 'plan'); await open('text=Active program', 'plan preview'); await p.click('.navb >> text=Market'); await scan('market'); await p.click('.navb >> text=Exercises'); await scan('library');
  await p.locator('.scroll button', { hasText: /lijeva|Day|Dan/ }).last().click(); await scan('exercise detail');
  await p.click('.navb >> text=Home'); await scan('home'); await p.click('.calmore'); await p.locator('.cald.plan').last().click(); await scan('month'); await open('.hero >> text=Move', 'move', '.sheet button'); await open('.hero >> text=Skip', 'skip day', '.sheet button'); await open('button.stat', 'records', '.sheet button');
  await p.click('.hero .btn-p'); await scan('list'); await p.click('text=Start workout'); await open('.reobtnmain', 'reorder', 'text=Save order'); await open('[aria-label="Workout menu"]', 'workout menu', '[aria-label="Close"]');
  const k = await p.locator('.exrow').count(); for (let i = 0; i < k; i++) { await p.locator('.exrow').nth(i).click(); await scan('exercise ' + i); await p.click('.backbtn'); }
  await p.locator('.exrow', { hasText: { Arnold: 'Barbell back squat', Jelena: 'Hip Thrust', Aaron: 'Leg Press' }[who] }).first().click();
  for (const [q, s, c] of [['.restchip', 'rest', '.sheet [aria-label="Close"]'], ['.chipb >> text=Swap', 'swap', '.sheet >> text=Cancel'], ['.chipb >> text=Superset', 'superset', '.sspick [aria-label="Close"]'], ['[aria-label="Exercise menu"]', 'menu', '.sheet [aria-label="Close"]'], ['[aria-label="More actions for set 2"]', 'set menu', '.sheet >> text=Cancel']]) await open(q, s, c);
  for (const t of ['Note', 'Effort (RPE)', 'Skip exercise']) { await p.click('[aria-label="Exercise menu"]'); await p.click('.menu >> text=' + t); await scan(t); await p.locator('.sheet button').last().click(); }
  await p.click('.donebtn'); if (await p.locator('.donebtn').count()) await p.click('.donebtn'); await scan('resting'); if (await p.locator('.minitime').count()) { await p.click('.minitime'); await scan('full timer'); await p.click('[aria-label="Minimise timer"]'); await p.click('.ministop'); }
  await p.click('.backbtn'); await p.click('.finishbtn'); await scan('summary'); if (await p.locator('.sumall').count()) { await p.click('.sumall'); await scan('summary all'); } await p.click('text=Save and close'); await p.waitForTimeout(300); await p.click('.navb >> text=Profile'); await scan('history'); await p.locator('button.histrow').first().click(); await scan('past workout'); await p.click('.backbtn');
}
for (const [x, s] of [...seen].slice(0, 40)) console.log('  ' + s + ': ' + x); console.log(seen.size ? 'FAIL ' + seen.size + ' spacings off the 4/8/12/24 scale' : 'ok   all spacing on the 4/8/12/24 scale, ' + n + ' screens'); await b.close(); process.exitCode = seen.size ? 1 : 0;
