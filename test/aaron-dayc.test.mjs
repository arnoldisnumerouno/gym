// Aaron Day C: the real Sheet read back (test/aaron-real-dayc.json) -> 4-day app program, logs and old-state migration.
import fs from 'fs';
import { makeAaron, aaronBody, letters, hasDayC, migrateAaron } from '../src/programs.js';
import { makeWorkout, nextDay, dayKey } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const prog = JSON.parse(fs.readFileSync('test/aaron-real-dayc.json', 'utf8'));
const P = makeAaron(prog);
ok(hasDayC(prog) && P.nDays === 4 && P.nWeeks === 8 && P.layout === 4, 'real sheet: 8 weeks, Day C everywhere, 4 sessions a week');
ok(P.weeks.every((d, i) => d.map(x => x.letter).join('') === (i % 2 ? 'BCAB' : 'ACBA')), 'odd weeks A C B A, even weeks B C A B');
ok(JSON.stringify(P.offsets) === '[0,1,3,5]', 'Mon, Tue, Thu, Sat');
ok(P.dayName(1, 3) === 'Day A · 2nd' && P.dayName(1, 1) === 'Day C', 'day labels');
let diffs = 0;
prog.weeks.forEach(W => ['A', 'B', 'C'].forEach(L => {
  const d = letters(W.n).indexOf(L), wk = makeWorkout(W.n, d, {}, P.weeks);
  W.days[L].forEach(e => {
    const xs = wk.ex.filter(x => x.meta.base === e.name), n = +e.sets, sides = /R\/L/.test(e.reps) && e.type !== 'WARM';
    const want = e.type === 'WARM' ? [1] : sides ? [n + (/\+1 set right/.test(e.reps) ? 1 : 0), n] : [n];
    if (JSON.stringify(xs.map(x => x.rows.length)) !== JSON.stringify(want)) { diffs++; console.log('DIFF', W.n, L, e.name, xs.map(x => x.rows.length), want); }
  });
}));
ok(diffs === 0, 'app vs sheet, all 8 weeks A B C: ' + diffs + ' differences');
const c1 = makeWorkout(1, 1, {}, P.weeks), k = nm => c1.ex.find(x => x.name === nm)?.kind;
ok(c1.ex.length === 16, 'Day C week 1: 5 warm/cool rows + 9 exercises + side plank right and left');
ok(k('Seated Dumbbell Curl') === 'kg' && k('EZ Bar Reverse Curl') === 'kg' && k('Seated Wrist Curl') === 'kg', 'curls log kg');
ok(k("Farmer's Hold") === 'sec' && k('Bird Dog') === 'reps' && k('Side Plank (from knees) - RIGHT') === 'sec' && k('Stretching') === 'check', "farmer's hold and plank in seconds, bird dog reps, stretching tick");
ok(c1.ex.findIndex(x => x.name === 'Side Plank (from knees) - RIGHT') < c1.ex.findIndex(x => x.name === 'Side Plank (from knees) - LEFT'), 'side plank right first');
const w3 = makeWorkout(3, 1, {}, P.weeks).ex.find(x => x.name === 'Hammer Curl');
ok(w3.rows.length === 3 && w3.rows[0].reps === '12', 'week 3 hammer curl: 3 sets, 12-15');
// log a Day C session: rows must carry the Sheet names and day letter C
c1.ex.forEach(x => x.rows.forEach(r => { r.done = true; if (x.kind === 'kg') r.w = '8'; }));
const body = aaronBody({ ...c1, wn: 1 }, P, '2026-12-01');
const names = prog.weeks[0].days.C.map(e => e.name);
ok(body.day === 'C' && body.rows.length === names.length && body.rows.every(r => names.includes(r.name)), 'Day C log goes to Week 1 Day C with Sheet names');
ok(body.rows.find(r => r.name === 'Seated Dumbbell Curl').weight === 8 && body.rows.find(r => r.name === 'Side Plank (from knees)').done, 'weight and sides merged');
// order: after A comes C
ok(JSON.stringify(nextDay(1, 0, { [dayKey(1, 0)]: true }, 8, 4)) === JSON.stringify({ wn: 1, d: 1 }), 'after Monday A the app offers Day C');
// old 3-day phone state -> 4-day layout
const addDays = (t, n) => { const d = new Date(t + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const buildSched = (Q, start) => { const out = {}; for (let w = 0; w < Q.nWeeks; w++) for (let d = 0; d < Q.nDays; d++) out[dayKey(w + 1, d)] = addDays(start, w * 7 + Q.offsets[d]); return out; };
const old = { v: 1, done: { '1_0': true, '1_1': true }, drafts: { '1_2': { wn: 1, day: 2, ex: [] } }, day: 2, wn: 1, wk: { wn: 1, day: 2, ex: [{}] }, sched: { '1_0': '2026-11-30', '1_1': '2026-12-02' } };
const m = migrateAaron(old, P, buildSched);
ok(m.done['1_0'] && m.done['1_2'] && !m.done['1_1'], 'done A and B stay A and B (B moves to slot 2)');
ok(m.day === 3 && m.wk.day === 3 && m.drafts['1_3'].day === 3, 'current workout (2nd A) moves to slot 3');
ok(m.sched['1_1'] === '2026-12-01' && m.sched['1_3'] === '2026-12-05' && m.sched['2_0'] === '2026-12-07', 'dates: Mon A, Tue C, Sat A, next Monday');
ok(migrateAaron(m, P, buildSched) === m, 'migration runs once');
ok(makeAaron({ weeks: prog.weeks.map(W => ({ ...W, days: { A: W.days.A, B: W.days.B } })) }).nDays === 3, 'old sheet without Day C keeps 3 days');
if (fails) { console.log(fails + ' failed'); process.exit(1); } else console.log('all passed');
