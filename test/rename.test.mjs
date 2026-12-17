// A workout saved with old exercise names must reach the Sheet, and a workout finished days later belongs to the day it was started.
import { mockSheet } from './mock-sheet.mjs';
import { fixDates } from '../src/logic.js';
import { iso } from '../src/sched.js';
let fails = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) fails++; };
const m = mockSheet(), send = b => m.post(JSON.stringify({ token: 't', kind: 'log', tab: 'Program', week: 3, day: 'A', date: '2026-12-14', ...b }));
const before = JSON.stringify(m.sheets.Program.data);
const r = send({ rows: [{ name: 'Leg Press', weight: 41, done: true, felt: 'hard', detail: '12 x 41 kg' }, { name: 'Dead Bug', weight: '', done: true, felt: 'ok', detail: 'R 8 | L 8' }] });
ok(r.ok && r.written === 2 && r.onlyLog.join() === 'Dead Bug', 'old name does not block the workout');
const log = m.sheets.Log.data; ok(log.length === 3 && log[1][3] === 'Leg Press' && log[2][3] === 'Dead Bug' && log[2][4] === 'R 8 | L 8', 'both exercises in the Log, old one under its own name');
const a = JSON.parse(before), b = m.sheets.Program.data, diff = b.map((x, i) => [i, x]).filter(([i, x]) => JSON.stringify(x) !== JSON.stringify(a[i]));
ok(diff.length === 1 && diff[0][1][0] === 'Leg Press' && diff[0][1][7] === 41, 'plan: only the Leg Press row changed');
ok(!send({ week: 99, rows: [] }).ok && !m.post(JSON.stringify({ token: 'x', kind: 'log' })).ok, 'wrong week and wrong key are still refused');
const fin = new Date(2026, 11, 17, 6, 10).getTime(), sh = d => d.getDate() + '.' + (d.getMonth() + 1) + '.';
const H = [{ ts: fin, dur: '2832:02', date: '17.12.', synced: true, body: { date: '2026-12-17' } }, { ts: fin, dur: '105:59', date: '14.12.' }, { ts: fin, skip: true }];
const f = fixDates(H, iso, sh); ok(f[0].date === '15.12.' && f[0].body.date === '2026-12-15', 'Aaron Day C moves to Tue 15.12.'); ok(f[1] === H[1] && f[2] === H[2], 'normal workouts and skipped days untouched');
ok(JSON.stringify(fixDates(f, iso, sh)) === JSON.stringify(f), 'moved only once');
console.log(fails ? fails + ' FAILS' : 'RENAME TESTS PASS'); process.exit(fails ? 1 : 0);
