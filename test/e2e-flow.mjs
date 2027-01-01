// Workout flow after the 2027 redesign, for all three people at 360 px: one red button per screen, other buttons filled and at least 44 px,
// and every feature the old screens had is still reachable. Run: node test/e2e-flow.mjs
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const PROG = { Jelena: JSON.parse(fs.readFileSync('test/jelena-program.json')), Aaron: JSON.parse(fs.readFileSync('test/aaron-program.json')) };
let fails = 0, who = 'Arnold'; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG[who] }) }));
await ctx.route('https://www.youtube-nocookie.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'player' }));
const p = await ctx.newPage(), errs = []; p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message));
const bad = new Map();
const rules = async n => { await p.waitForTimeout(330);
  (await p.evaluate(() => { const out = [], box = document.querySelector('.fullpage,.sheet,.timer') || document.querySelector('.ph'), vis = e => e.getBoundingClientRect().width > 0;
    const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const red = [...box.querySelectorAll('button')].filter(e => vis(e) && getComputedStyle(e).backgroundColor === 'rgb(255, 43, 74)'); if (red.length > 1) out.push('red buttons: ' + red.map(e => e.textContent).join(' / '));
    box.querySelectorAll('button,a,input').forEach(e => { if (!vis(e) || e.closest('.navbar')) return; const r = e.getBoundingClientRect(), id = (e.getAttribute('aria-label') || e.textContent).slice(0, 40);
      if (r.height < 43.5 || r.width < 40) out.push('small ' + id + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); if (r.right > 361 || r.left < -1) out.push('off screen ' + id);
      if (e.matches('.btn') && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(e).backgroundColor) && !e.closest('.timer')) out.push('looks like text: ' + id); });
    box.querySelectorAll('*').forEach(e => { if (!vis(e) || e.closest('[disabled],.cald.out') || ![...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) return; const c = getComputedStyle(e); let g = e; while (g && getComputedStyle(g).backgroundColor === 'rgba(0, 0, 0, 0)') g = g.parentElement;
      const a = lum(c.color), q = lum(g ? getComputedStyle(g).backgroundColor : 'rgb(15,15,16)'), k = (Math.max(a, q) + 0.05) / (Math.min(a, q) + 0.05); if (k < (parseFloat(c.fontSize) >= 24 ? 3 : 4.5)) out.push('contrast ' + k.toFixed(1) + ' ' + e.textContent.slice(0, 30)); if (parseFloat(c.fontSize) < 13) out.push('tiny ' + e.textContent.slice(0, 30)); });
    return out; })).forEach(x => bad.has(x) || bad.set(x, who + ' ' + n)); };
const has = async (q, m) => ok(await p.locator(q).count() > 0, who + ': ' + m);
await p.goto('http://localhost:4173/gym/');
for (who of ['Arnold', 'Jelena', 'Aaron']) {
  if (PROG[who]) { await p.click('.navb >> text=Profile'); await p.click('.chip >> text=' + who); await p.waitForTimeout(300); await p.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await p.fill('input >> nth=1', 'k'); await p.click('button.btn-p >> text=Load program'); await p.waitForSelector('text=Reload program from Sheet'); await has('.lbl >> text=/Level/', 'level is in Profile'); await p.click('.navb >> text=Home'); }
  await rules('home'); await p.click('.calmore'); await rules('month'); await has('.cald.plan', 'planned days in the month');
  await p.locator('.cald.plan').last().click(); await rules('day panel'); for (const t of ['Open', 'Move', 'Skip']) await has('.calpanel .btn >> text=' + t, 'a day has ' + t);
  await p.click('.calpanel .btn >> text=Move'); await rules('move sheet'); await p.click('.sheet >> text=Cancel'); await p.click('button.stat'); await rules('records'); await p.click('.sheet >> text=Close');
  await p.fill('#bwin', '80.5'); await p.click('.bwbox >> text=Save'); await p.click('.hero .btn-p'); await rules('list before start'); await p.click('text=Start workout'); await rules('list');
  await p.click('[aria-label="Workout menu"]'); await rules('workout menu'); for (const t of ['Workout note', 'Reorder', 'Restart workout']) await has('.menu >> text=' + t, 'workout menu has ' + t); await p.click('[aria-label="Close"]');
  await p.click('.reobtnmain'); await rules('reorder'); await p.click('text=Save order');
  const n = await p.locator('.exrow').count(); let warm = 0, sides = 0, vids = 0, kinds = new Set();
  for (let i = 0; i < n; i++) { await p.locator('.exrow').nth(i).click(); await rules('exercise');
    if (await p.locator('.warmrow').count()) warm++; if (await p.locator('.sidetabs').count()) sides++; kinds.add(await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); return s.wk.ex[s.cur].kind; }, { Arnold: 'gym_v1', Jelena: 'gym_jelena_v1', Aaron: 'gym_aaron_v1' }[who]));
    if (await p.locator('.media >> text=Exercise video').count()) vids++; ok(/^https:/.test(await p.locator('.media').getAttribute('href')), who + ': exercise ' + (i + 1) + ' has a video link');
    await p.click('.backbtn'); }
  console.log('     ' + who + ': ' + n + ' exercises, ' + warm + ' with warm-up, ' + sides + ' left/right, ' + vids + ' videos from the Sheet, kinds ' + [...kinds]);
  const i = await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); return s.wk.ex.findIndex(x => x.kind === 'kg'); }, { Arnold: 'gym_v1', Jelena: 'gym_jelena_v1', Aaron: 'gym_aaron_v1' }[who]);
  await p.evaluate(([k, i]) => { const s = JSON.parse(localStorage.getItem(k)); s.cur = i; s.view = 'exercise'; localStorage.setItem(k, JSON.stringify(s)); }, [{ Arnold: 'gym_v1', Jelena: 'gym_jelena_v1', Aaron: 'gym_aaron_v1' }[who], i]); await p.reload(); await p.waitForSelector('.exscr');
  await p.click('.vhide'); await p.reload(); await has('.vrow', 'closed video stays closed'); await p.click('.vrow .btn'); await has('.vbox', 'and opens again');
  await p.click('.restchip'); await rules('rest sheet'); await has('.restcard .chip', 'rest time presets'); await p.click('.restcard .chip >> text=Other'); await has('.custombox', 'own rest time'); await rules('own rest'); await p.click('.restcard [aria-label="Close"]');
  await p.click('.chipb >> text=Swap'); await rules('swap'); await has('.sheet input', 'swap with search'); await p.click('.sheet >> text=Cancel');
  await p.click('.chipb >> text=Superset'); await rules('superset'); await p.click('.sspick [aria-label="Close"]');
  await p.click('[aria-label="Exercise menu"]'); await rules('exercise menu'); for (const t of ['Note', 'Effort (RPE)', 'Skip exercise']) await has('.menu >> text=' + t, 'menu has ' + t);
  await p.click('.menu >> text=Note'); await p.fill('#exnote', 'Uski hvat'); await rules('note'); await p.click('text=Save note'); await has('.notebox >> text=Uski hvat', 'note shows on the exercise');
  await p.click('[aria-label="Exercise menu"]'); await p.click('.menu >> text=Skip exercise'); await rules('skip'); await p.click('.sheet >> text=Cancel');
  if (await p.locator('[aria-label="Skip warm-up"]').count()) await p.click('[aria-label="Skip warm-up"]');
  const w0 = +(await p.inputValue('[aria-label="Set 1 weight"]') || 0); await p.click('[aria-label="Weight up"]'); await p.click('[aria-label="Reps up"]'); ok(+(await p.inputValue('[aria-label="Set 1 weight"]')) === w0 + 2.5, who + ': + adds 2.5 kg');
  ok(+(await p.inputValue('[aria-label="Set 2 weight"]')) === w0 + 2.5, who + ': the next sets follow');
  await p.locator('[aria-label="More actions for set 1"]').click(); await rules('set menu'); for (const t of ['Skip this set', 'Copy to remaining sets', 'Remove set']) await has('.sheet >> text=' + t, 'set menu has ' + t); await p.click('.sheet >> text=Cancel');
  await has('text=Add set', 'Add set'); await has('text=+5 kg set', '+5 kg set');
  await p.click('.donebtn'); await rules('resting'); if (await p.locator('.timermini').count()) { ok(await p.locator('.botbar').count() === 0, who + ': one bar at the bottom while resting'); await p.click('.ministop'); }
  await p.click('.backbtn'); await rules('list with progress'); await p.click('.finishbtn'); await rules('summary'); await has('#wknote', 'workout note'); await has('text=Google Sheet', 'Sheet info'); if (who === 'Arnold') { await has('text=Copy results', 'Copy results'); const r = p.locator('.resbtn').first(), t0 = await r.innerText(); await r.click(); ok(await r.innerText() !== t0, 'Arnold: result changes on tap'); } else await has('.feltline', 'felt question for each exercise');
  await p.click('text=Back to workout'); await p.click('.backbtn');
}
for (const [x, w] of bad) console.log('  ' + w + ': ' + x); ok(!bad.size, 'rules: one red button, 44 px targets, contrast, nothing off screen');
ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); console.log(fails ? fails + ' FAILS' : 'FLOW E2E PASS'); process.exitCode = fails ? 1 : 0;
