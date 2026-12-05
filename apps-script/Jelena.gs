// Google Apps Script for Jelena's sheet "Jelena Ciklus 1".
// doGet  ?action=program&token=...  -> the program from tab "Program" as JSON (the app loads it from here).
// doPost {kind:'log'}               -> one finished session: appends rows to tab "Log" and fills
//                                      Weight / Done / How it felt in tab "Program" for that week and day.
// setupSheet()                      -> run once from the editor: fills the new exercise rows and updates "How to use".
const TOKEN = 'PASTE_TOKEN_HERE';
const TYPES = ['OK', 'MOD', 'REHAB', 'WARM'];
const LOG_HEAD = ['Date', 'Week', 'Day', 'Exercise', 'Sets done', 'Weight (kg)', 'Done', 'How it felt', 'Note'];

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
  const weeks = [];
  let W = null, day = null, sec = '';
  for (let i = 0; i < n; i++) {
    const a = String(vals[i][0]).trim();
    let m = a.match(/^Week (\d+)\s+(\S+)\s*(.*)$/);
    if (m) { W = { n: +m[1], label: m[2], note: m[3].trim(), days: {}, rows: {} }; weeks.push(W); day = null; continue; }
    m = a.match(/^DAY ([A-Z])\b/);
    if (m && W) { day = m[1]; W.days[day] = []; W.rows[day] = {}; continue; }
    if (/^WARM-UP/.test(a)) { sec = 'Warm-up'; continue; }
    if (/^MAIN SESSION/.test(a)) { sec = 'Main session'; continue; }
    const type = String(vals[i][4]).trim();
    if (!W || !day || !a || TYPES.indexOf(type) < 0) continue;
    W.days[day].push({ sec, name: a, sets: String(vals[i][1]), reps: String(vals[i][2]), rest: String(vals[i][3]), type, how: String(vals[i][5]), video: linkOf(rich[i][0], forms[i][0]) });
    W.rows[day][a] = i + 1;
  }
  return { title: String(vals[0][0]).trim(), weeks };
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.token !== TOKEN) return json({ ok: false, error: 'Wrong key' });
    const prog = readProgram(SpreadsheetApp.getActive().getSheetByName('Program'));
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
    const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Program');
    const W = readProgram(sh).weeks.filter(x => x.n === b.week)[0];
    if (!W || !W.rows[b.day]) return json({ ok: false, error: 'Week ' + b.week + ' Day ' + b.day + ' not found in Program' });
    const rows = W.rows[b.day];
    for (let i = 0; i < b.rows.length; i++) if (!rows[b.rows[i].name]) return json({ ok: false, error: '"' + b.rows[i].name + '" is not in Week ' + b.week + ' Day ' + b.day });
    b.rows.forEach(r => {
      const row = rows[r.name];
      if (r.weight !== '' && r.weight != null) sh.getRange(row, 8).setValue(r.weight);
      if (r.done) sh.getRange(row, 9).setValue('✓');
      if (r.felt) sh.getRange(row, 10).setValue(r.felt);
    });
    let log = ss.getSheetByName('Log');
    if (!log) log = ss.insertSheet('Log');
    if (!log.getRange(1, 1).getValue()) log.getRange(1, 1, 1, LOG_HEAD.length).setValues([LOG_HEAD]).setFontWeight('bold');
    const out = b.rows.map((r, i) => [b.date, 'Week ' + b.week, 'Day ' + b.day, r.name, r.detail || '', r.weight === '' ? '' : r.weight, r.done ? '✓' : '', r.felt || '', i === 0 ? (b.note || '') : '']);
    log.getRange(log.getLastRow() + 1, 1, out.length, LOG_HEAD.length).setValues(out);
    return json({ ok: true, written: b.rows.length });
  } catch (err) { return json({ ok: false, error: String(err) }); }
}

