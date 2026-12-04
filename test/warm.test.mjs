// Warm-up sets: who gets one, how heavy, and that it never counts.
import { makeWorkout, warmW, warmShown, needsWarm, autoResult, sheetRows } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(warmW('85') === '42.5' && warmW('6') === '2.5' && warmW('110') === '55' && warmW('') === '' && warmW('2') === '', '50% rounded to 2.5 kg');
ok(!needsWarm('kg', 'Korekcijske', null) && !needsWarm('kg', '', { type: 'REHAB' }) && !needsWarm('kg', '', { type: 'WARM' }) && !needsWarm('reps', '', null) && needsWarm('kg', 'Glavni trening', { type: 'OK' }), 'only weighted main exercises');
const w = makeWorkout(1, 0), sq = w.ex.find(x => x.name === 'Cucanj sa sipkom');
ok(sq.warm && warmShown(sq) === '42.5', 'squat 85 kg gets a 42.5 kg warm-up');
ok(w.ex.filter(x => x.sec === 'Korekcijske').every(x => !x.warm), 'korekcijske have no warm-up');
const d4 = makeWorkout(1, 3); ok(d4.ex.filter(x => /kablu|Y podizanje/.test(x.name)).every(x => !x.warm), 'Dan 4 cable rotation and Y raise (korekcijske) no warm-up');
sq.rows[0].w = '100'; ok(warmShown(sq) === '50', 'follows the working weight');
sq.warm.w = '40'; sq.warm.manual = true; ok(warmShown(sq) === '40', 'typed by hand stays');
sq.rows[0].w = '85'; sq.warm.done = true; sq.rows.forEach(r => { r.done = true; });
const before = sheetRows(w); sq.warm.done = false; ok(JSON.stringify(sheetRows(w)) === JSON.stringify(before), 'warm-up not in Sheet rows');
ok(autoResult(sq) === 'DA', 'warm-up not counted in DA/NE/POVECAO');
process.exit(fails ? 1 : 0);
