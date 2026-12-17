// Google Apps Script for Aaron's sheet "Training_Program_Block1".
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

// ---------- one-time setup (run from the editor: select setupSheet, press Run) ----------
const SETS = [2, 2, 3, 2, 3, 3, 3, 2];
const YT = 'https://www.youtube.com/results?search_query=';
function newRows(w) {
  const low = w < 4;
  return {
    step: ['Step-Up / Step-Down', SETS[w], ['8 R/L', '8-10 R/L', '10 R/L', '10 R/L', '10-12 R/L', '10-12 R/L', '8-10 R/L', '10 R/L'][w], '60 s', 'MOD',
      low ? 'Low step (about 15 cm), hold a rail. RIGHT LEG FIRST, left does the same reps as right. Step up slowly, lower down in 3 sec. Bodyweight only.'
        : 'Step about 20 cm only if heel and knee feel fine, otherwise stay low. Hold a rail. RIGHT LEG FIRST, left matches right. Lower down in 3 sec. Bodyweight only.', YT + 'step+up+step+down+exercise+form'],
    calf: low ? ['Seated Calf Raise', SETS[w], ['15', '12-15', '12', '12'][w], '60 s', 'MOD', 'Machine, or a dumbbell on the knees. Very light. Up slowly, 3 sec down. Pain over 3/10: stop.', YT + 'seated+calf+raise+exercise+form']
      : ['Standing Calf Raise (both legs)', SETS[w], ['12', '12-15', '10-12', '10'][w - 4], '60 s', 'MOD', 'Both legs, hands on a wall or rail, bodyweight only. Up in 1 sec, down in 3 sec. Pain over 3/10: go back to seated.', YT + 'standing+calf+raise+exercise+form'],
    wall: ['Wall Squat', SETS[w], ['20 s', '20-30 s', '30 s', '30 s', '30-40 s', '40 s', '40-45 s', '30 s'][w], '60 s', 'REHAB',
      low ? 'Back flat on the wall, feet a step forward. Slide down to a shallow bend (about 45 degrees), weight on the heels, hold.'
        : 'Back flat on the wall. Slide a little deeper (up to about 70 degrees) only if the knee feels fine, hold.', YT + 'wall+squat+wall+sit+exercise+form'],
    split: ['Split Squat', SETS[w], ['6 R/L', '8 R/L', '8 R/L', '8 R/L', '10 R/L', '10-12 R/L', '8-10 R/L', '8 R/L'][w], '60 s', 'MOD',
      low ? 'Bodyweight, one hand on a rail or rack. Short stance, back knee only halfway down. RIGHT LEG IN FRONT FIRST, left matches right. No bouncing.'
        : 'Bodyweight, hand on support. Go a little deeper if the back heel and knee feel fine. RIGHT LEG IN FRONT FIRST, left matches right.', YT + 'split+squat+beginner+exercise+form'],
    bike: ['Stationary bike', 1, '5 min', '', 'WARM', 'Light resistance, easy pace. Seat high enough that the knee is only slightly bent at the bottom.', YT + 'stationary+bike+seat+height+setup'],
  };
}
function putRow(sh, row, v, fmtFrom) {
  if (fmtFrom) sh.getRange(fmtFrom, 1, 1, 10).copyTo(sh.getRange(row, 1, 1, 10), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(row, 1, 1, 6).setValues([v.slice(0, 6)]);
  sh.getRange(row, 7).setFormula('=HYPERLINK("' + v[6] + '","Watch")');
}
function setupSheet() {
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Program'), A = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
  const at = r => A[r - 1], log = [];
  for (let w = 0; w < 8; w++) {
    const h = A.findIndex(x => x.indexOf('Week ' + (w + 1) + ' ') === 0) + 1;
    if (!h) throw new Error('Week ' + (w + 1) + ' not found');
    const exp = [[h + 11, 'Leg Press'], [h + 12, 'Single-Leg Leg Extension'], [h + 17, 'Lying Hamstring Curl'], [h + 25, 'Easy walk (treadmill, flat)'], [h + 32, 'Single-Leg Leg Extension'], [h + 35, 'Hip Abduction Machine']];
    const done = at(h + 13) === 'Step-Up / Step-Down';
    if (done) { log.push('Week ' + (w + 1) + ' already set up'); continue; }
    exp.forEach(([r, nm]) => { if (at(r) !== nm) throw new Error('Week ' + (w + 1) + ' row ' + r + ': expected "' + nm + '", found "' + at(r) + '". Nothing changed in this week.'); });
    [h + 13, h + 18, h + 33, h + 34].forEach(r => { if (at(r)) throw new Error('Row ' + r + ' is not empty. Nothing changed in this week.'); });
    const N = newRows(w);
    putRow(sh, h + 13, N.step, h + 11); putRow(sh, h + 18, N.calf, h + 11);
    putRow(sh, h + 33, N.wall, h + 32); putRow(sh, h + 34, N.split, h + 11);
    putRow(sh, h + 25, N.bike, null);
    log.push('Week ' + (w + 1) + ' done');
  }
  const how = ss.getSheetByName('How to use'), H = how.getRange(1, 1, how.getLastRow(), 2).getValues();
  const setB = (label, text) => { const i = H.findIndex(r => r[0] === label); if (i >= 0) how.getRange(i + 1, 2).setValue(text); };
  setB('Schedule', '3 gym days a week with at least one rest day in between. Odd weeks: A, B, A. Even weeks: B, A, B. Daily dog walks stay as they are.');
  setB('Session', 'About 55 minutes including an 8 minute warm-up at the start of every session. The warm-up is listed in each day, green rows. Never skip it.');
  const i = H.findIndex(r => r[0] === 'Not yet');
  if (i >= 0) how.getRange(i + 1, 1, 1, 2).setValues([['Swimming', 'Optional on a rest day: easy swimming, leg kick included. Stop if the heel hurts more than 3 out of 10. No running or jumping in this block.']]);
  setB('What to fill in', 'The app fills the cream cells for you: Weight (kg), Done (tick), How it felt (easy / ok / hard). Every session is also saved in the Log tab. One weight per exercise is enough.');
  let lg = ss.getSheetByName('Log');
  if (!lg) lg = ss.insertSheet('Log');
  lg.getRange(1, 1, 1, LOG_HEAD.length).setValues([LOG_HEAD]).setFontWeight('bold');
  lg.setFrozenRows(1);
  Logger.log(log.join('\n'));
}
