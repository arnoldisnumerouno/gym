// The whole app in Croatian for all three people at 360 px: no text breaks or is cut, and no English text is left. Run: node test/e2e-hr.mjs
import fs from 'fs';
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const PROG = { Jelena: JSON.parse(fs.readFileSync('test/jelena-program.json')), Aaron: JSON.parse(fs.readFileSync('test/aaron-program.json')) };
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }); let who = 'Arnold', n = 0; const seen = new Map();
await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, program: PROG[who] }) }));
const p = await ctx.newPage(); p.setDefaultTimeout(6000);
const miss = new Set(); const scan = async s => { (await p.evaluate(() => [...window.__miss])).forEach(x => miss.add(x)); n++; await p.waitForTimeout(150); (await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('.ph *').forEach(e => {
      const c = getComputedStyle(e), R = e.getBoundingClientRect(), t = (e.textContent || '').trim(); if (!R.width || !t) return;
      const own = [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()), id = ' ' + e.tagName + '.' + e.className + ' | ' + t.slice(0, 60);
      if (c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.push('CUT ' + id);
      if (c.webkitLineClamp !== 'none' && !(e.closest('.exdesc') && e.nextElementSibling) && e.scrollHeight > e.clientHeight + 2) out.push('CUT ' + id);
      if (own && R.right > innerWidth + 1) out.push('OFF ' + id);
      if (own && e.closest('.btn,.chip,.lbl,.pill,.sidetag,.backbtn') && !e.closest('.nextname') && !e.querySelector('svg')) {
        const g = document.createRange(); g.selectNodeContents(e); const tops = [...g.getClientRects()].filter(q => q.width > 1).map(q => q.top);
        if (Math.max(...tops) - Math.min(...tops) > parseFloat(c.fontSize) * 0.9) out.push('WRAP' + id);
      }
    });
  return out; })).forEach(x => seen.has(x) || seen.set(x, who + ' ' + s)); };
const open = async (q, s, close) => { if (!await p.locator(q).count()) return; await p.locator(q).first().click(); await scan(s); if (close) await p.locator(close).last().click(); };
await p.addInitScript(() => { localStorage.setItem('gym_lang', 'hr'); window.__miss = new Set(); }); await p.goto('http://localhost:4173/gym/');
for (who of ['Arnold', 'Jelena', 'Aaron']) {
  await p.click('.navb >> text=Profil'); await scan('profile');
  if (PROG[who]) { await p.click('.chip >> text=' + who); await p.waitForTimeout(300); await p.fill('input >> nth=0', 'https://script.google.com/macros/s/J/exec'); await p.fill('input >> nth=1', 'k'); await p.click('button.btn-p >> text=Učitaj program'); await p.waitForSelector('text=Ponovno učitaj iz Sheeta'); await scan('profile'); }
  await p.click('.navb >> text=Planovi'); await scan('plans'); await open('.planon', 'plan'); await open('text=Aktivni program', 'plan preview'); await p.click('.navb >> text=Market'); await scan('market'); await p.click('.navb >> text=Vježbe'); await scan('library');
  await p.locator('.scroll button', { hasText: /lijeva|Dan/ }).last().click(); await scan('exercise detail');
  await p.click('.navb >> text=Početna'); await scan('home'); await p.click('.calmore'); await p.locator('.cald.plan').last().click(); await scan('month'); await open('.hero >> text=Premjesti', 'move', '.sheet button'); await open('.hero >> text=Preskoči', 'skip day', '.sheet button'); await open('button.stat', 'records', '.sheet button');
  await p.click('.hero .btn-p'); await scan('list'); await p.click('text=Započni trening'); await open('.reobtnmain', 'reorder', 'text=Spremi redoslijed'); await open('[aria-label="Izbornik treninga"]', 'workout menu', '[aria-label="Zatvori"]');
  const k = await p.locator('.exrow').count(); for (let i = 0; i < k; i++) { await p.locator('.exrow').nth(i).click(); await scan('exercise ' + i); await p.click('.backbtn'); }
  await p.locator('.exrow', { hasText: { Arnold: 'Čučanj sa šipkom', Jelena: 'Hip thrust', Aaron: 'Nožna preša' }[who] }).first().click();
  for (const [q, s, c] of [['.restchip', 'rest', '.sheet [aria-label="Zatvori"]'], ['.chipb >> text=Zamijeni', 'swap', '.sheet >> text=Odustani'], ['.chipb >> text=Superset', 'superset', '.sspick [aria-label="Zatvori"]'], ['[aria-label="Izbornik vježbe"]', 'menu', '.sheet [aria-label="Zatvori"]'], ['[aria-label="Više za seriju 2"]', 'set menu', '.sheet >> text=Odustani']]) await open(q, s, c);
  for (const t of ['Bilješka', 'Napor (RPE)', 'Preskoči vježbu']) { await p.click('[aria-label="Izbornik vježbe"]'); await p.click('.menu >> text=' + t); await scan(t); await p.locator('.sheet button').last().click(); }
  await p.click('.donebtn'); if (await p.locator('.donebtn').count()) await p.click('.donebtn'); await scan('resting'); if (await p.locator('.minitime').count()) { await p.click('.minitime'); await scan('full timer'); await p.click('[aria-label="Smanji štopericu"]'); await p.click('.ministop'); }
  await p.click('.backbtn'); await p.click('.finishbtn'); await scan('summary'); if (await p.locator('.sumall').count()) { await p.click('.sumall'); await scan('summary all'); } await p.click('text=Spremi i zatvori'); await p.waitForTimeout(300); await p.click('.navb >> text=Profil'); await scan('history'); await p.locator('button.histrow').first().click(); await scan('past workout'); await p.click('.backbtn');
}
const SAME = /^(Aaron|Arnold|Jelena|English|Hrvatski|Deload|Log|Set|RIR|RPE|Program.*|Coach .*|LiftWithLeo|Marko T\.|Nina Lifts|Sara Moves|Copenhagen plank.*|BLOCK.*|https.*|Rest −.*|deadlift|front lever)$/; const left = [...miss].filter(x => /\b(the|and|set|sets|rest|workout|exercise|left|right|week|day|days|your|this|no|to|of|done|skip|save|last|next|how|what)\b/i.test(x) && !SAME.test(x));
left.forEach(x => console.log('  English: ' + x)); for (const [x, s] of [...seen].slice(0, 30)) console.log('  ' + s + ': ' + x);
console.log(seen.size + left.length ? 'FAIL ' + seen.size + ' breaks, ' + left.length + ' English texts' : 'ok   Croatian: nothing breaks, nothing left in English, ' + n + ' screens'); await b.close(); process.exitCode = seen.size + left.length ? 1 : 0;
