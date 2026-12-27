// "-30%" sets follow the 5RM done in the same workout (27.12.2026: 115 in the program, 120 done, 130 next).
import { linkPct, makeWorkout, autoResult } from '../src/logic.js';
import fs from 'node:fs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const J = JSON.parse(fs.readFileSync(new URL('../src/program2.json', import.meta.url))), weeks = J.weeks || J;
const D = 'Mrtvo dizanje 5RM', P = 'Mrtvo dizanje -30%', g = (w, n) => w.ex.find(x => x.name === n), ws = w => g(w, P).rows.map(r => r.w).join();
let w = linkPct(makeWorkout(1, 3, {}, weeks)); ok(ws(w) === '80,80,80,80', '115 -> 80');
g(w, D).rows[0].w = '120'; w = linkPct(w); ok(ws(w) === '85,85,85,85', 'typed 120 -> 85 (84)');
g(w, D).rows[0].done = true; g(w, D).rows.push({ w: '130', reps: '5', done: false, manual: true }); w = linkPct(w); ok(ws(w) === '85,85,85,85', '130 not ticked yet: still 85');
g(w, D).rows[1].done = true; w = linkPct(w); ok(ws(w) === '90,90,90,90', '130 x 5 ticked -> 90 (91)');
g(w, D).rows[1].reps = '3'; w = linkPct(w); ok(ws(w) === '85,85,85,85', '130 x 3 is not a 5RM: back to 85');
g(w, D).rows[1].reps = '5'; g(w, P).rows[0].done = true; g(w, P).rows[1] = { ...g(w, P).rows[1], w: '82.5', manual: true }; w = linkPct(w);
ok(ws(w) === '85,82.5,90,90', 'ticked and hand-typed sets stay'); ok(linkPct(w) === w, 'nothing to change: same object');
g(w, P).rows.forEach(r => { r.done = true; r.w = '90'; }); ok(autoResult(g(w, P)) === 'DA', '90 kg = plan, so DA');
let b = makeWorkout(1, 0, {}, weeks); g(b, 'Bench press 5RM').rows[0].w = '80'; b = linkPct(b); ok(g(b, 'Bench press -30%').rows[0].w === '55', 'bench 80 -> 55 (56)');
process.exit(fails ? 1 : 0);
