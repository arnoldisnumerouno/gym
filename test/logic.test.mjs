import fs from 'fs';
import { WEEKS, makeWorkout, sheetRows, autoResult, nextDay, dayKey } from '../src/logic.js';
const sheet = JSON.parse(fs.readFileSync('test/sheet.json')).rows;
let fails = 0, diffs = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
for (let wn = 1; wn <= 5; wn++) for (let d = 0; d < 4; d++) {
  const D = WEEKS[wn - 1][d], w = makeWorkout(wn, d); let r = parseInt(D.cell.slice(1)) - 1, i = 0;
  ok(/KOREKCIJSKE/.test(sheet[r][0]), 'anchor ' + D.cell);
  D.rows.forEach(row => { const sr = sheet[r++]; if (typeof row === 'string') return; const x = w.ex[i++];
    const sets = parseInt(String(sr[1]).replace("'", '')), mk = String(sr[2]).match(/([\d.]+) kg/);
    if (sr[0] !== x.name || x.rows.length !== sets) { diffs++; console.log('DIFF', sr[0], x.name); }
    if (x.kind === 'kg' && (!mk || x.rows[0].w !== mk[1])) { diffs++; console.log('KG', x.name); } });
  ok(!sheet[r][0], 'day end ' + wn + d);
  w.ex.forEach(x => x.rows.forEach(q => q.done = true));
  const rows = sheetRows(w); ok(rows.length === D.rows.length && rows.every(z => z.values.length === 6), 'export shape');
  rows.forEach((z, k) => { const sr = sheet[parseInt(D.cell.slice(1)) - 1 + k]; if (z.name && z.name !== sr[0]) { diffs++; console.log('EXPORT NAME', z.name, sr[0]); } });
}
// result rule
const w = makeWorkout(1, 0); const sq = w.ex.find(x => x.name === 'Cucanj sa sipkom');
sq.rows.forEach(r => r.done = true); ok(autoResult(sq) === 'DA', 'DA at plan');
sq.rows[3].w = '90'; ok(autoResult(sq) === 'POVECAO', 'POVECAO above plan');
sq.rows[3].w = '80'; ok(autoResult(sq) === 'NE', 'NE below plan');
sq.rows[3].w = '85'; sq.rows.push({ w: '90', reps: '5', done: true }); ok(autoResult(sq) === 'POVECAO', 'extra set');
const done = { [dayKey(1, 0)]: 1, [dayKey(1, 1)]: 1, [dayKey(1, 2)]: 1, [dayKey(1, 3)]: 1 };
ok(JSON.stringify(nextDay(1, 3, done)) === '{"wn":2,"d":0}', 'week advance');
console.log('data differences:', diffs); console.log(fails ? fails + ' FAILS' : 'LOGIC TESTS PASS');
