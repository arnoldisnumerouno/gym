// Supersets: round flow (no rest inside a round, rest after), sides, pairs editing, list order, default pairs exist in the real Sheets.
import { makeWorkout, ssAfterTick, ssGroup, ssRest, setPair, listOrder, baseOf, WEEKS } from '../src/logic.js';
import { SS_AARON, SS_JELENA, SS_RENAMED, renamePairs } from '../src/programs.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const x = (name, n, rest = 60, side) => ({ name: side ? name + ' - ' + side : name, kind: 'kg', rest, rows: Array.from({ length: n }, () => ({ done: false })), meta: { base: name } });
// A1 = Leg Press 2 sets, A2 = Chest Press 3 sets, other exercise between them
const ex = [x('Leg Press', 2, 90), x('Glute Bridge', 2), x('Machine Chest Press', 3, 60)];
const pairs = [['Leg Press', 'Machine Chest Press']];
ok(JSON.stringify(ssGroup(ex, pairs, 2)) === '[0,2]', 'group is A1 then A2 from either exercise');
ok(ssGroup(ex, pairs, 1) === null, 'unpaired exercise has no group');
ex[0].rows[0].done = true; let r = ssAfterTick(ex, pairs, 0);
ok(r.next === 2 && !r.endRound, 'A1 set 1 -> A2, no rest');
ex[2].rows[0].done = true; r = ssAfterTick(ex, pairs, 2);
ok(r.next === 0 && r.endRound, 'A2 set 1 -> rest, back to A1');
ok(ssRest(ex, r.group) === 90, 'rest after round is the longer rest (90 s)');
ex[0].rows[1].done = true; ex[2].rows[1].done = true; r = ssAfterTick(ex, pairs, 2);
ok(r.next === 2 && r.endRound, 'A1 finished: extra A2 set comes after a rest');
ex[2].rows[2].done = true; r = ssAfterTick(ex, pairs, 2);
ok(r.next === null, 'pair finished: no jump');
// skipped partner: no jump to it
const ex2 = [x('A', 2), x('B', 2)]; ex2[1].skipped = true; ex2[0].rows[0].done = true;
ok(ssAfterTick(ex2, [['A', 'B']], 0).next === 0 && ssAfterTick(ex2, [['A', 'B']], 0).endRound, 'skipped partner: stay on A1 with rest');
// sides: Leg Extension R + L with Lat Pulldown
const ex3 = [x('Leg Ext', 3, 60, 'RIGHT'), x('Leg Ext', 2, 60, 'LEFT'), x('Lat Pulldown', 2, 90)], p3 = [['Leg Ext', 'Lat Pulldown']];
ok(JSON.stringify(ssGroup(ex3, p3, 2)) === '[0,1,2]', 'sides are both stations of A1');
ex3[0].rows[0].done = true; ok(ssAfterTick(ex3, p3, 0).next === 1 && !ssAfterTick(ex3, p3, 0).endRound, 'right -> left, no rest');
ex3[1].rows[0].done = true; ok(ssAfterTick(ex3, p3, 1).next === 2 && !ssAfterTick(ex3, p3, 1).endRound, 'left -> partner, no rest');
ex3[2].rows[0].done = true; ok(ssAfterTick(ex3, p3, 2).next === 0 && ssAfterTick(ex3, p3, 2).endRound, 'partner -> rest, back to right');
// warm-up (check) rows never join a group
const ex4 = [{ name: 'Walk', kind: 'check', rows: [{ done: false }], meta: { base: 'Walk' } }, x('B', 2)];
ok(ssGroup(ex4, [['Walk', 'B']], 1) === null, 'check items are not supersets');
// editing pairs
let ps = setPair([], 'A', 'B'); ok(JSON.stringify(ps) === '[["A","B"]]', 'add pair');
ps = setPair(ps, 'C', 'B'); ok(JSON.stringify(ps) === '[["C","B"]]', 'new partner takes B out of its old pair');
ps = setPair(ps, 'B', null); ok(ps.length === 0, 'remove pair');
// list order: partner shown right after the first exercise
ok(JSON.stringify(listOrder(ex, pairs)) === '[0,2,1]', 'list shows the pair together');
ok(JSON.stringify(listOrder(ex3, p3)) === '[0,1,2]', 'sides stay together');
// Arnold: a pair on Dan 2 works with the real program
const w = makeWorkout(1, 1); const bs = [...new Set(w.ex.filter(q => q.kind !== 'check').map(baseOf))];
ok(ssGroup(w.ex, [[bs[0], bs[1]]], w.ex.findIndex(q => baseOf(q) === bs[1])) !== null, 'Arnold Dan 2 pair builds a group (' + bs[0] + ' + ' + bs[1] + ')');
ok(WEEKS.length === 5, 'Arnold program loaded');
// default pairs: every name is in that day of the real Sheets (Aaron week 1, read 2026-12-12; Jelena week 2, read 2026-12-13, Day C 2027-01-01)
const REAL = {
  aaron: { A: ['Leg Press', 'Single-Leg Leg Extension', 'Step-Up / Step-Down', 'Glute Bridge (bodyweight)', 'Machine Chest Press', 'Seated Cable Row', 'Lying Hamstring Curl', 'Seated Calf Raise', 'Back Extension', 'Forearm Plank'],
    B: ['Wall Squat', 'Single-Leg Leg Extension', 'Split Squat', 'Hip Abduction Machine', 'Seated Leg Curl', 'Lat Pulldown', 'Incline Machine Chest Press', 'Single-Arm Machine Row', 'Machine Shoulder Press', 'Pallof Press'],
    C: ['Machine Biceps Curl', 'Cable Triceps Pushdown (rope)', 'Cable Rope Hammer Curl', 'Overhead Cable Triceps Extension', 'Cable Wrist Curl', 'Cable Reverse Wrist Curl', 'EZ Bar Reverse Curl', "Farmer's Hold", 'Bird Dog', 'Side Plank (from knees)'] },
  jelena: { A: ['Hip Thrust (machine)', 'Leg Press', 'Lat Pulldown', 'Machine Chest Press', 'Hip Abduction Machine', 'Face Pull', 'Dead Bug', 'Forearm Plank'],
    B: ['Bulgarian Split Squat', 'Romanian Deadlift (dumbbells)', 'Cable Kickback', 'Seated Cable Row', 'Machine Shoulder Press', 'Hip Adduction Machine', 'Sit-Up', 'Russian Twist'],
    C: ['Smith Machine Squat', 'Seated Leg Curl', 'Hip Abduction Machine', 'Close-Grip Lat Pulldown', 'Dumbbell Biceps Curl', 'Triceps Pushdown', 'Leg Raise (machine)', 'Forearm Plank'],
    D: ['Standing Calf Raise', 'Cable Kickback', 'Cable Hip Abduction', 'Y Raise (bent over)', 'Hammer Curl', 'Overhead Cable Triceps Extension', 'Side Plank', 'Pallof Press'] } };
for (const [who, SS] of [['aaron', SS_AARON], ['jelena', SS_JELENA]]) for (const [L, list] of Object.entries(SS)) {
  const all = list.flat(); ok(all.every(n => REAL[who][L].includes(n)), who + ' Day ' + L + ': every paired exercise is in the Sheet');
  ok(new Set(all).size === all.length, who + ' Day ' + L + ': no exercise in two pairs');
}
// Aaron: never two leg exercises in one pair (glutes + legs allowed)
const LEGS = /leg press|leg extension|step-up|split squat|wall squat|hamstring|leg curl|calf/i;
ok(Object.values(SS_AARON).flat().every(p => !(LEGS.test(p[0]) && LEGS.test(p[1]))), 'Aaron: no pair with two leg exercises');
ok(!Object.values(SS_AARON.B).flat().includes('Wall Squat'), 'Aaron: Wall Squat stays alone');
// saved Jelena pairs follow the swapped exercises
const moved = renamePairs({ C: [['Hip Thrust (machine) light', 'Low Row']], D: [['Glute Bridge (pause)', 'Y Raise (bent over)'], ['Cable Kickback', 'Hammer Curl']] }, SS_RENAMED.jelena);
ok(JSON.stringify(moved.C) === JSON.stringify(SS_JELENA.C.slice(0, 1)) && JSON.stringify(moved.D) === JSON.stringify(SS_JELENA.D.slice(0, 2)), 'Jelena saved pairs renamed to Smith squat and calf raise');
process.exitCode = fails ? 1 : 0; console.log(fails ? fails + ' FAILED' : 'all ok');
