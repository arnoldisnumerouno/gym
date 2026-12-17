// Google Apps Script for Jelena's sheet "Jelena Ciklus 1".
// doGet  ?action=program&token=...  -> the program from tab "Program" as JSON (the app loads it from here).
// doPost {kind:'log'}               -> one finished session: appends rows to tab "Log" and fills
//                                      Weight / Done / How it felt in tab "Program" for that week and day.
// setupSheet()                      -> run once from the editor: fills the new exercise rows and updates "How to use".
const TOKEN = 'PASTE_TOKEN_HERE';
const TYPES = ['OK', 'MOD', 'REHAB', 'WARM'];
const LOG_HEAD = ['Date', 'Week', 'Day', 'Exercise', 'Sets done', 'Weight (kg)', 'Done', 'How it felt', 'Note', 'Plan'];

const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function linkOf(rich, formula) {
  const m = String(formula || '').match(/HYPERLINK\("([^"]+)"/i);
  if (m) return m[1];
  try { return (rich && rich.getLinkUrl()) || ''; } catch (e) { return ''; }
}

// Walks tab "Program" top to bottom. Returns weeks with rows per day and the sheet row of every exercise.
function readProgram(sh) {
  const n = sh.getLastRow(), vals = sh.getRange(1, 1, n, 7).getValues();
  const rich = sh.getRange(1, 7, n, 1).getRichTextValues(), forms = sh.getRange(1, 7, n, 1).getFormulas();
  const weeks = [], bands = [];
  let order = null, W = null, day = null, sec = '';
  for (let i = 0; i < n; i++) {
    const a = String(vals[i][0]).trim();
    let m = a.match(/^Week (\d+)\s+(\S+)\s*(.*)$/);
    if (m) { W = { n: +m[1], label: m[2], note: m[3].trim(), days: {}, rows: {} }; weeks.push(W); day = null; continue; }
    // Optional rows above Week 1:  DAYS: A, B, C   and   BANDS: Yellow 4.5, Green 9
    if (!W && /^DAYS:/i.test(a)) { order = a.slice(5).split(',').map(x => x.trim()).filter(Boolean); continue; }
    if (!W && /^BANDS:/i.test(a)) { a.slice(6).split(',').forEach(x => { const b = x.trim().match(/^(.+?)\s+([\d.]+)$/); if (b) bands.push({ n: b[1], kg: +b[2] }); }); continue; }
    m = a.match(/^DAY ([A-Z])\b/);
    if (m && W) { day = m[1]; W.days[day] = []; W.rows[day] = {}; continue; }
    if (/^WARM-UP/.test(a)) { sec = 'Warm-up'; continue; }
    if (/^MAIN SESSION/.test(a)) { sec = 'Main session'; continue; }
    const type = String(vals[i][4]).trim();
    if (!W || !day || !a || TYPES.indexOf(type) < 0) continue;
    W.days[day].push({ sec, name: a, sets: String(vals[i][1]), reps: String(vals[i][2]), rest: String(vals[i][3]), type, how: String(vals[i][5]), video: linkOf(rich[i][0], forms[i][0]) });
    W.rows[day][a] = i + 1;
  }
  return { title: String(vals[0][0]).trim(), weeks, order, bands };
}

// Every tab with a "Week 1" row in column A is a plan.
function listPlans(ss) {
  return ss.getSheets().map(sh => {
    const n = sh.getLastRow(); if (!n) return null;
    const A = sh.getRange(1, 1, Math.min(n, 12), 1).getValues().map(v => String(v[0]).trim());
    return A.some(x => /^Week 1\s/.test(x)) ? { tab: sh.getName(), title: A[0] } : null;
  }).filter(Boolean);
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.token !== TOKEN) return json({ ok: false, error: 'Wrong key' });
    const ss = SpreadsheetApp.getActive(), tab = p.tab || 'Program', sh = ss.getSheetByName(tab);
    if (!sh) return json({ ok: false, error: 'No tab ' + tab });
    const prog = readProgram(sh);
    prog.tab = tab; prog.plans = listPlans(ss);
    prog.weeks.forEach(W => delete W.rows);
    return json({ ok: true, program: prog });
  } catch (err) { return json({ ok: false, error: String(err) }); }
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== TOKEN) return json({ ok: false, error: 'Wrong key' });
    if (b.cell === 'PING' || b.kind === 'ping') return json({ ok: true, ping: true });
    if (b.kind !== 'log') return json({ ok: false, error: 'Unknown request' });
    const ss = SpreadsheetApp.getActive(), tab = b.tab || 'Program', sh = ss.getSheetByName(tab);
    if (!sh) return json({ ok: false, error: 'No tab ' + tab });
    const W = readProgram(sh).weeks.filter(x => x.n === b.week)[0];
    if (!W || !W.rows[b.day]) return json({ ok: false, error: 'Week ' + b.week + ' Day ' + b.day + ' not found in ' + tab });
    const rows = W.rows[b.day];
    // An exercise that was renamed or swapped after the workout was opened has no row in the plan any more:
    // it goes to the Log under the name it was done with, and never blocks the rest of the workout.
    const onlyLog = b.rows.filter(r => !rows[r.name]).map(r => r.name);
    b.rows.forEach(r => {
      const row = rows[r.name];
      if (!row) return;
      if (r.weight !== '' && r.weight != null) sh.getRange(row, 8).setValue(r.weight);
      if (r.done) sh.getRange(row, 9).setValue('✓');
      if (r.felt) sh.getRange(row, 10).setValue(r.felt);
    });
    let log = ss.getSheetByName('Log');
    if (!log) log = ss.insertSheet('Log');
    if (!log.getRange(1, 1).getValue()) log.getRange(1, 1, 1, LOG_HEAD.length).setValues([LOG_HEAD]).setFontWeight('bold');
    if (!log.getRange(1, 10).getValue()) log.getRange(1, 10).setValue('Plan');
    const out = b.rows.map((r, i) => [b.date, 'Week ' + b.week, 'Day ' + b.day, r.name, r.detail || '', r.weight === '' ? '' : r.weight, r.done ? '✓' : '', r.felt || '', i === 0 ? (b.note || '') : '', tab]);
    log.getRange(log.getLastRow() + 1, 1, out.length, LOG_HEAD.length).setValues(out);
    return json({ ok: true, written: b.rows.length, onlyLog });
  } catch (err) { return json({ ok: false, error: String(err) }); }
}

