// Supersets of 3+ exercises (tri-sets, giant sets) and Arnold's Ciklus 2 (friend's one-week program).
import { makeWorkout, ssAfterTick, ssGroup, listOrder, addToGroup, leaveGroup, toggleInGroup, sheetRows, splitSide } from '../src/logic.js';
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
ok(makePerson('arnold', undefined, 'Ciklus 2') === ARNOLD_C2 && ARNOLD_C2.nWeeks === 2 && ARNOLD_C2.weeks[0].length === 4, 'Ciklus 2: 2 weeks, 4 days');
const names = ARNOLD_C2.weeks.flat().flatMap(D => D.rows.filter(r => typeof r !== 'string').map(r => r[0]));
ok(names.every(n => EN[splitSide(n).base]), 'every Ciklus 2 exercise has an English name ' + names.filter(n => !EN[splitSide(n).base]));
Object.entries(SS_C2).forEach(([k, gs]) => gs.forEach(g => ok(g.every(n => (k.startsWith('w2') ? ARNOLD_C2.weeks[1][+k.slice(3)] : ARNOLD_C2.weeks[0][+k.slice(1)]).rows.some(r => r[0] === n)), k + ' default group exists in the day: ' + g.join(' + '))));
// EMOM tri-set flow on Dan 3: lateral -> dips -> fly -> rest (60 s) -> lateral
const w = makeWorkout(1, 2, {}, ARNOLD_C2.weeks), ex = w.ex, g = ssGroup(ex, SS_C2.d2, ex.findIndex(x => x.name === 'Lateral raise (2 bucice)'));
ok(g && g.length === 3, 'EMOM is one group of 3');
ex[g[0]].rows[0].done = true; let r = ssAfterTick(ex, SS_C2.d2, g[0]); ok(r.next === g[1] && !r.endRound, 'lateral -> dips, no rest');
ex[g[1]].rows[0].done = true; r = ssAfterTick(ex, SS_C2.d2, g[1]); ok(r.next === g[2] && !r.endRound, 'dips -> reverse fly, no rest');
ex[g[2]].rows[0].done = true; r = ssAfterTick(ex, SS_C2.d2, g[2]); ok(r.next === g[0] && r.endRound, 'fly -> rest, then lateral');
ok(ex[g[0]].rest === 60, 'round rest is the EMOM rest minute');
{ const o = listOrder(ex, SS_C2.d2), i0 = o.indexOf(g[0]); ok(JSON.stringify(o.slice(i0, i0 + 3)) === JSON.stringify(g), 'list order keeps the 3 together'); }
// 5RM: kg with empty weight, warm-up on 5RM only
const w1 = makeWorkout(1, 0, {}, ARNOLD_C2.weeks), rm = w1.ex.find(x => x.name === 'Bench press 5RM'), m30 = w1.ex.find(x => x.name === 'Bench press -30%');
ok(rm.kind === 'kg' && rm.rows[0].w === '70' && rm.warm, '5RM: starts at 70 kg, with a warm-up set');
ok(!m30.warm && m30.rows[0].w === '50', '-30% sets: 50 kg, no warm-up');
ok(!w1.ex.find(x => x.name === 'Scapular pull-up').warm, 'korekcijske: no warm-up set');
// every added exercise keeps its Ciklus 1 name, so the last weights and the Sheet names match
['Scapular pull-up', 'Tuck front lever hold', 'Hip thrust sa sipkom', 'Abdukcija kuka (sprava)', 'Straight-arm pulldown jednom rukom (kabel) - LIJEVA', 'Hip thrust jednom nogom - DESNA'].forEach(n => ok(ARNOLD_C2.weeks[0].some(D => D.rows.some(r => r[0] === n)), 'added: ' + n));
// Sheet rows go to the Ciklus 2 layout
const sr = sheetRows(w1, ARNOLD_C2.weeks); ok(sr.length === ARNOLD_C2.weeks[0][0].rows.length && sr[1].name === 'Scapular pull-up' && sr[0].name === null, 'sheet rows follow Ciklus 2 Dan 1 (from ' + ARNOLD_C2.weeks[0][0].cell + ')');
process.exit(fails ? 1 : 0);
