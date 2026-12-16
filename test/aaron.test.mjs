// Aaron: Apps Script (setup, program read, log write) against a mock of his sheet, then the app logic on top.
import fs from 'fs';
import { makeAaron, aaronBody, letters } from '../src/programs.js';
import { makeWorkout, nextDay, dayKey } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// ---- mock sheet in the layout after the rows were inserted (home day removed, 4 empty rows per week) ----
const WARM_A = [['Easy walk (treadmill, flat)', 1, '5 min', '', 'WARM', 'Easy to moderate pace, NO incline (Achilles).'], ['Arm Circles', 1, '10 fwd + 10 back', '', 'WARM', 'Small circles.'], ['Band Pull-Apart', 1, '15', '', 'WARM', 'Light band.'], ['Cat-Cow', 1, '8', '', 'WARM', 'Slowly.'], ['Standing Hip Circles', 1, '8 each way R/L', '', 'WARM', 'Hand on a wall.'], ['Warm-up sets', 1, '10', '', 'WARM', 'Half weight.']];
const S = [2, 2, 3, 2, 3, 3, 3, 2];
function week(n) {
  const s = S[n - 1], ex = (nm, reps, rest, type, how = 'How.') => [nm, s, reps, rest, type, how];
  const hdr = ['Exercise', 'Sets', 'Reps / Time', 'Rest', 'Type', 'How to do it', 'Video', 'Weight (kg)', 'Done', 'How it felt'];
  return [['Week ' + n + '  ' + (n % 4 ? 'BUILD' : 'LIGHTER') + '    Note for week ' + n + '.'], ['DAY A  (gym)'], hdr, ['WARM-UP  (about 8 min, never skip)'], ...WARM_A, ['MAIN SESSION'],
    ex('Leg Press', '15', '90 s', 'MOD'), ex('Single-Leg Leg Extension', '15 R/L  (+1 set right)', '60 s', 'REHAB'), [], ex('Glute Bridge (bodyweight)', '15', '60 s', 'OK'), ex('Machine Chest Press', '15', '90 s', 'OK'),
    ex('Seated Cable Row', '15', '90 s', 'OK'), ex('Lying Hamstring Curl', '15', '60 s', 'OK'), [], ex('Dead Bug', '8 R/L', '45 s', 'OK'), ex('Forearm Plank', '30-45 s', '45 s', 'OK'), [],
    ['DAY B  (gym)'], hdr, ['WARM-UP  (about 8 min, never skip)'], ...WARM_A, ['MAIN SESSION'],
    ex('Single-Leg Leg Extension', '15 R/L  (+1 set right)', '60 s', 'REHAB'), [], [], ex('Hip Abduction Machine', '15', '60 s', 'OK'), ex('Seated Leg Curl', '15', '60 s', 'OK'), ex('Lat Pulldown', '15', '90 s', 'OK'),
    ex('Incline Dumbbell Press', '15', '90 s', 'OK'), ex('Single-Arm Dumbbell Row', '15 R/L', '60 s', 'OK'), ex('Seated Dumbbell Shoulder Press', '15', '90 s', 'OK'), ex('Pallof Press', '10 R/L', '45 s', 'OK'), [], []];
}
const prog = [['BLOCK 1  WEEKS 1-8'], ['legend'], []]; for (let n = 1; n <= 8; n++) prog.push(...JSON.parse(JSON.stringify(week(n))));
ok(prog.length === 3 + 8 * 44, 'mock has 44 rows per week like the real sheet');
prog[14][7] = '0kg'; prog[15][7] = '11kg'; // what is already in the real sheet
const how = [['TRAINING PROGRAM'], ['Schedule', 'old'], ['Session', 'old'], ['Not yet', 'old'], ['What to fill in', 'old']];
const sheets = {}, links = {};
function mkSheet(name, data) {
  const g = (r, c) => ((data[r - 1] || [])[c - 1] ?? '');
  const put = (r, c, v) => { while (data.length < r) data.push([]); const row = data[r - 1]; while (row.length < c) row.push(''); row[c - 1] = v; };
  return sheets[name] = { data, getName: () => name, frozen: 0, getLastRow: () => { let n = data.length; while (n && !data[n - 1].some(x => x !== '' && x != null)) n--; return n; }, setFrozenRows(n) { this.frozen = n; },
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => g(r + i, c + j))),
      getValue: () => g(r, c), setValue: v => put(r, c, v),
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => put(r + i, c + j, x))); return this; }, setFontWeight() { return this; },
      setFormula: f => { put(r, c, 'Watch'); links[name + r] = f; },
      getFormulas: () => Array.from({ length: nr }, (_, i) => [links[name + (r + i)] || '']),
      getRichTextValues: () => Array.from({ length: nr }, (_, i) => [{ getLinkUrl: () => (g(r + i, 7) === 'Watch' && !links[name + (r + i)] ? 'https://yt/' + g(r + i, 1) : null) }]),
      copyTo: () => {},
    }) };
}
prog.forEach(r => { if (r.length > 1) r[6] = 'Watch'; });
mkSheet('Program', prog); mkSheet('How to use', how);
const SpreadsheetApp = { getActive: () => ({ getSheetByName: n => sheets[n] || null, getSheets: () => Object.values(sheets), insertSheet: n => mkSheet(n, []) }), CopyPasteType: { PASTE_FORMAT: 1 } };
const ContentService = { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } };
const Logger = { log: () => {} };
const code = fs.readFileSync('apps-script/Aaron.gs', 'utf8').replace("'PASTE_TOKEN_HERE'", "'t'");
const GS = new Function('SpreadsheetApp', 'ContentService', 'Logger', code + '; return { doGet, doPost, setupSheet };')(SpreadsheetApp, ContentService, Logger);

// ---- setup ----
GS.setupSheet();
const A = r => prog[r - 1][0];
ok(A(8) === 'Easy walk (treadmill, flat)' && A(29) === 'Stationary bike' && A(17) === 'Step-Up / Step-Down' && A(22) === 'Seated Calf Raise' && A(37) === 'Wall Squat' && A(38) === 'Split Squat' && A(29) === 'Stationary bike', 'week 1 new rows in place');
const h5 = 4 + 44 * 4; ok(A(h5 + 18) === 'Standing Calf Raise (both legs)' && prog[h5 + 17][2] === '12', 'week 5 standing calf raise');
ok(prog[14][7] === '0kg' && prog[15][7] === '11kg', 'existing weights untouched');
ok(how[3][0] === 'Swimming' && !/home day/i.test(how[1][1]), 'How to use updated');
ok(sheets.Log && sheets.Log.data[0][0] === 'Date', 'Log tab has headers');
const before = JSON.stringify(prog); GS.setupSheet(); ok(JSON.stringify(prog) === before, 'setup is safe to run twice');

// ---- program read -> app ----
let r = GS.doGet({ parameter: { token: 'x' } }); ok(!r.ok, 'wrong key refused');
r = GS.doGet({ parameter: { token: 't', action: 'program' } });
ok(r.ok && r.program.weeks.length === 8, 'program has 8 weeks');
fs.writeFileSync('test/aaron-program.json', JSON.stringify(r.program));
const P = makeAaron(r.program);
ok(P.ready && P.nWeeks === 8 && P.nDays === 3, 'app program: 8 weeks, 3 sessions');
ok(P.weeks[0].map(d => d.letter).join('') === 'ABA' && P.weeks[1].map(d => d.letter).join('') === 'BAB', 'odd weeks A B A, even weeks B A B');
ok(P.weekNote(1) === 'Note for week 1.', 'week note comes from the sheet');
let diffs = 0;
r.program.weeks.forEach(W => ['A', 'B'].forEach(L => {
  const d = letters(W.n, false).indexOf(L), wk = makeWorkout(W.n, d, {}, P.weeks);
  W.days[L].forEach(e => {
    const xs = wk.ex.filter(x => x.meta.base === e.name), n = +e.sets;
    const sides = /R\/L/.test(e.reps) && e.type !== 'WARM';
    const want = e.type === 'WARM' ? [1] : sides ? [n + (/\+1 set right/.test(e.reps) ? 1 : 0), n] : [n];
    if (JSON.stringify(xs.map(x => x.rows.length)) !== JSON.stringify(want)) { diffs++; console.log('DIFF', W.n, L, e.name, xs.map(x => x.rows.length), want); }
    if (sides && !/ - RIGHT$/.test(xs[0].name)) { diffs++; console.log('RIGHT NOT FIRST', e.name); }
  });
  if (wk.ex.length !== W.days[L].reduce((a, e) => a + (/R\/L/.test(e.reps) && e.type !== 'WARM' ? 2 : 1), 0)) { diffs++; console.log('COUNT', W.n, L); }
}));
ok(diffs === 0, 'app vs sheet: ' + diffs + ' differences');
const w1 = makeWorkout(1, 0, {}, P.weeks), ext = w1.ex.find(x => x.name === 'Single-Leg Leg Extension - RIGHT');
ok(ext.kind === 'kg' && ext.rows.length === 3 && w1.ex[ext.pair].name === 'Single-Leg Leg Extension - LEFT', 'leg extension: right 3 sets, left paired');
ok(w1.ex.find(x => x.name === 'Forearm Plank').kind === 'sec' && w1.ex.find(x => x.name === 'Dead Bug - RIGHT').kind === 'reps' && w1.ex.find(x => x.name === 'Cat-Cow').kind === 'check', 'plank seconds, dead bug reps, warm-up tick');
ok(w1.ex.find(x => x.name === 'Step-Up / Step-Down - RIGHT').kind === 'reps', 'step-up bodyweight (no kg)');
ok(w1.ex.find(x => x.name === 'Leg Press').meta.video === 'https://yt/Leg Press' && /step\+up/.test(w1.ex.find(x => x.name === 'Step-Up / Step-Down - RIGHT').meta.video), 'video links from the sheet');
const nx = nextDay(1, 2, { [dayKey(1, 0)]: 1, [dayKey(1, 1)]: 1, [dayKey(1, 2)]: 1 }, 8, 3); ok(nx.wn === 2 && nx.d === 0, 'after 3 sessions -> next week');
const w2 = makeWorkout(1, 2, { 'Leg Press': { w: 20, reps: ['15'] } }, P.weeks); ok(w2.ex.find(x => x.name === 'Leg Press').rows[0].w === '20', 'weight carries over from last time');

// ---- log write ----
const lp = w1.ex.find(x => x.name === 'Leg Press'); lp.rows.forEach(q => { q.done = true; q.w = '25'; });
ext.rows.forEach(q => { q.done = true; q.w = '12'; }); w1.ex[ext.pair].rows.forEach(q => { q.done = true; q.w = '14'; });
w1.ex.find(x => x.name === 'Cat-Cow').rows[0].done = true;
w1.felt = { 'Leg Press': 'ok', 'Single-Leg Leg Extension': 'hard' };
const body = aaronBody(w1, P, '2026-12-01');
ok(body.week === 1 && body.day === 'A' && body.rows.length === r.program.weeks[0].days.A.filter(e => e.name !== 'Warm-up sets').length, 'one entry per sheet row (old Warm-up sets row left out)');
const ex1 = body.rows.find(x => x.name === 'Single-Leg Leg Extension');
ok(ex1.done && ex1.weight === 12 && /^R 15 x 12 kg/.test(ex1.detail) && /L 15 x 14 kg/.test(ex1.detail), 'leg extension: done, right weight, detail ' + ex1.detail);
ok(!body.rows.find(x => x.name === 'Machine Chest Press').done, 'untouched exercise not done');
r = GS.doPost({ postData: { contents: JSON.stringify({ token: 't', ...body }) } });
ok(r.ok && r.written === body.rows.length, 'log written ' + JSON.stringify(r));
ok(prog[14][7] === 25 && prog[14][8] === '✓' && prog[14][9] === 'ok', 'Program H:J leg press week 1 Day A');
ok(prog[15][7] === 12 && prog[15][9] === 'hard' && prog[10][8] === '✓', 'leg extension and cat-cow');
ok(prog[18][8] === '' || prog[18][8] == null, 'chest press not ticked');
const wB = 4 + 33; ok(!prog[wB][7], 'Day B leg extension untouched');
ok(sheets.Log.data.length === 1 + body.rows.length && sheets.Log.data[1][3] === 'Easy walk (treadmill, flat)', 'Log rows appended');
r = GS.doPost({ postData: { contents: JSON.stringify({ token: 't', ...body, rows: [{ name: 'Squat', weight: 1, done: true }] }) } }); ok(!r.ok && /not in Week 1/.test(r.error), 'unknown exercise refused: ' + r.error);
r = GS.doPost({ postData: { contents: JSON.stringify({ token: 'bad', ...body }) } }); ok(!r.ok, 'wrong key refused');
r = GS.doPost({ postData: { contents: JSON.stringify({ token: 't', cell: 'PING' }) } }); ok(r.ok, 'ping');
const b2 = aaronBody(makeWorkout(2, 0, {}, P.weeks), P, 'x'); ok(b2.day === 'B', 'week 2 session 1 is Day B');
console.log(fails ? fails + ' FAILS' : 'AARON TESTS PASS');
