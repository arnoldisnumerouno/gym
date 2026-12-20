// Supersets of 3+ exercises (tri-sets, giant sets) and Arnold's Ciklus 2 (friend's one-week program).
import { makeWorkout, ssAfterTick, ssGroup, listOrder, addToGroup, leaveGroup, toggleInGroup, sheetRows } from '../src/logic.js';
import { ARNOLD_C2, SS_C2, makePerson } from '../src/programs.js';
import { EN } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
let p = addToGroup([], 'A', 'B'); p = addToGroup(p, 'A', 'C');
ok(JSON.stringify(p) === '[["A","B","C"]]', 'adding to a group makes a tri-set');
p = addToGroup(p, 'B', 'D'); ok(JSON.stringify(p) === '[["A","B","C","D"]]', 'add from any member: giant set');
ok(JSON.stringify(addToGroup([['A', 'B'], ['C', 'D']], 'A', 'C')) === '[["A","B","C"]]', 'partner leaves its old pair (pair of one is dropped)');
ok(JSON.stringify(toggleInGroup([['A', 'B', 'C']], 'A', 'C')) === '[["A","B"]]', 'tap again takes one out');
ok(JSON.stringify(leaveGroup([['A', 'B']], 'A')) === '[]', 'leaving a pair ends it');
// Ciklus 2 data
ok(makePerson('arnold', undefined, 'Ciklus 2') === ARNOLD_C2 && ARNOLD_C2.nWeeks === 1 && ARNOLD_C2.weeks[0].length === 4, 'Ciklus 2: 1 week, 4 days');
const names = ARNOLD_C2.weeks[0].flatMap(D => D.rows.filter(r => typeof r !== 'string').map(r => r[0]));
ok(names.every(n => EN[n]), 'every Ciklus 2 exercise has an English name');
Object.entries(SS_C2).forEach(([k, gs]) => gs.forEach(g => ok(g.every(n => ARNOLD_C2.weeks[0][+k.slice(1)].rows.some(r => r[0] === n)), k + ' default group exists in the day: ' + g.join(' + '))));
// EMOM tri-set flow on Dan 3: lateral -> dips -> fly -> rest (60 s) -> lateral
const w = makeWorkout(1, 2, {}, ARNOLD_C2.weeks), ex = w.ex, g = ssGroup(ex, SS_C2.d2, 1);
ok(g && g.length === 3, 'EMOM is one group of 3');
ex[g[0]].rows[0].done = true; let r = ssAfterTick(ex, SS_C2.d2, g[0]); ok(r.next === g[1] && !r.endRound, 'lateral -> dips, no rest');
ex[g[1]].rows[0].done = true; r = ssAfterTick(ex, SS_C2.d2, g[1]); ok(r.next === g[2] && !r.endRound, 'dips -> reverse fly, no rest');
ex[g[2]].rows[0].done = true; r = ssAfterTick(ex, SS_C2.d2, g[2]); ok(r.next === g[0] && r.endRound, 'fly -> rest, then lateral');
ok(ex[g[0]].rest === 60, 'round rest is the EMOM rest minute');
ok(JSON.stringify(listOrder(ex, SS_C2.d2)) === JSON.stringify([0, ...g]), 'list order keeps the 3 together');
// 5RM: kg with empty weight, warm-up on 5RM only
const w1 = makeWorkout(1, 0, {}, ARNOLD_C2.weeks);
ok(w1.ex[0].kind === 'kg' && w1.ex[0].rows[0].w === '' && w1.ex[0].warm, '5RM: kg row, weight to fill, warm-up set');
ok(!w1.ex[1].warm, '-30% sets: no warm-up');
// Sheet rows go to the Ciklus 2 layout
const sr = sheetRows(w1, ARNOLD_C2.weeks); ok(sr.length === 9 && sr[1].name === 'Bench press 5RM' && sr[0].name === null, 'sheet rows follow Ciklus 2 Dan 1 (from ' + ARNOLD_C2.weeks[0][0].cell + ')');
process.exit(fails ? 1 : 0);
