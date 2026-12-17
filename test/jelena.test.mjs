// Jelena: her Apps Script (program read, log write) against a copy of her sheet layout, then the app logic on top.
import fs from 'fs';
import { makeJelena, makePerson, aaronBody, PEOPLE } from '../src/programs.js';
import { makeWorkout } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

const rows = JSON.parse(fs.readFileSync('test/jelena-sheet.json', 'utf8'));
const links = {}, sheets = {};
function mkSheet(name, data) {
  const g = (r, c) => ((data[r - 1] || [])[c - 1] ?? '');
  const put = (r, c, v) => { while (data.length < r) data.push([]); const row = data[r - 1]; while (row.length < c) row.push(''); row[c - 1] = v; };
  return sheets[name] = { data, getName: () => name, getLastRow: () => { let n = data.length; while (n && !data[n - 1].some(x => x !== '' && x != null)) n--; return n; },
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => g(r + i, c + j))),
      getValue: () => g(r, c), setValue: v => put(r, c, v),
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => put(r + i, c + j, x))); return this; }, setFontWeight() { return this; },
      getFormulas: () => Array.from({ length: nr }, (_, i) => [links[name + (r + i)] || '']),
      getRichTextValues: () => Array.from({ length: nr }, () => [{ getLinkUrl: () => null }]),
    }) };
}
rows.forEach((r, i) => { if (String(r[6] || '').startsWith('=HYPERLINK')) { links['Program' + (i + 1)] = r[6]; r[6] = 'Watch'; } });
mkSheet('Program', rows);
const SpreadsheetApp = { getActive: () => ({ getSheetByName: n => sheets[n] || null, getSheets: () => Object.values(sheets), insertSheet: n => mkSheet(n, []) }) };
const ContentService = { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } };
const code = fs.readFileSync('apps-script/Jelena.gs', 'utf8').replace("'PASTE_TOKEN_HERE'", "'t'");
const GS = new Function('SpreadsheetApp', 'ContentService', 'Logger', code + '; return { doGet, doPost };')(SpreadsheetApp, ContentService, console);

ok(PEOPLE.some(([id]) => id === 'jelena'), 'Jelena is in the person switch');
ok(!GS.doGet({ parameter: { token: 'x' } }).ok, 'wrong key refused');
const r = GS.doGet({ parameter: { token: 't', action: 'program' } }), prog = r.program;
ok(r.ok && prog.weeks.length === 6, '6 weeks read from the sheet');
ok(prog.weeks.every(W => ['A', 'B', 'C', 'D'].every(L => W.days[L].filter(e => e.type !== 'WARM').length === 8)), '8 main exercises per day, every week');
ok(prog.weeks.every(W => Object.values(W.days).flat().every(e => /^https:\/\/www\.youtube\.com\/results\?search_query=/.test(e.video))), 'every exercise has a video link');
const P = makeJelena(prog);
ok(P.ready && P.nDays === 4 && P.nWeeks === 6 && P.offsets.join() === '0,1,3,5' && makePerson('jelena', prog).id === 'jelena', 'person: 6 weeks x 4 days (Mon A, Tue D, Thu B, Sat C)');
const wd = makeWorkout(1, 1, {}, P.weeks);
ok(P.weeks[0][1].letter === 'D' && !wd.ex.some(x => /Romanian|Bulgarian|Leg Press|Hip Thrust/.test(x.name)), 'Tuesday is light Day D, no heavy legs');
ok(makePerson('aaron', null).id === 'aaron' && makePerson('arnold', null).id === 'arnold', 'other people unchanged');
for (let n = 1; n <= 6; n++) for (let d = 0; d < 4; d++) {
  const w = makeWorkout(n, d, {}, P.weeks), L = 'ADBC'[d];
  const want = prog.weeks[n - 1].days[L].reduce((a, e) => a + (/R\/L/.test(e.reps) && e.type !== 'WARM' ? 2 : 1), 0);
  if (w.ex.length !== want) ok(false, `week ${n} day ${L}: ${w.ex.length} app entries, sheet wants ${want}`);
}
ok(true, 'app has every sheet exercise for all 24 sessions (sides split)');
const w = makeWorkout(1, 2, {}, P.weeks), bss = w.ex.findIndex(x => x.name === 'Bulgarian Split Squat - RIGHT');
ok(bss >= 0 && w.ex[bss + 1].name === 'Bulgarian Split Squat - LEFT' && w.ex[bss + 1].rows.length === w.ex[bss].rows.length, 'Bulgarian: right then left, same sets');
const rdl = w.ex.find(x => x.name === 'Romanian Deadlift (dumbbells)');
ok(rdl && rdl.kind === 'kg' && rdl.rows.length === 3, 'RDL week 1: 3 sets with kg');
w.ex.forEach(x => x.rows.forEach(rw => { rw.done = true; if (x.kind === 'kg') rw.w = '10'; }));
const body = aaronBody(w, P, '2026-12-10');
ok(body.day === 'B' && body.week === 1, 'session goes to Week 1 Day B');
const res = GS.doPost({ postData: { contents: JSON.stringify({ token: 't', ...body }) } });
ok(res.ok && res.written === body.rows.length, 'sheet accepted ' + res.written + ' rows');
const prow = rows.findIndex((x, i) => x[0] === 'Romanian Deadlift (dumbbells)' && i > rows.findIndex(y => y[0] === 'DAY B  noge jednonožno + RDL')) + 1;
ok(sheets.Program.getRange(prow, 8).getValue() === 10 && sheets.Program.getRange(prow, 9).getValue() === '✓', 'RDL row in Week 1 Day B got weight and tick');
ok(sheets.Log.getLastRow() === 1 + body.rows.length, 'Log tab got the session');
ok(GS.doPost({ postData: { contents: JSON.stringify({ token: 't', ...body, rows: [{ name: 'Squat', weight: 1, done: true }] }) } }).onlyLog.length === 1, 'unknown exercise goes to the Log only');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
