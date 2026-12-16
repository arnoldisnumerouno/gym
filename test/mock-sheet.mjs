// A Google Sheet in memory that runs the real apps-script/Aaron.gs. Tabs: Program (8 weeks, days A B C) and Bands (2 weeks, 3 days, band colours).
import fs from 'fs';
const HDR = ['Exercise', 'Sets', 'Reps / Time', 'Rest', 'Type', 'How to do it', 'Video', 'Weight (kg)', 'Done', 'How it felt'];
const ex = (n, s, reps, type = 'OK') => [n, s, reps, type === 'WARM' ? '' : '60 s', type, 'How.'];
const day = (L, rows) => [['DAY ' + L + '  (x)'], HDR, ['WARM-UP'], ex('Arm Circles', 1, '10', 'WARM'), ['MAIN SESSION'], ...rows, []];
const gym = n => [['Week ' + n + '  BUILD    Note.'], ...day('A', [ex('Leg Press', 2, '15'), ex('Single-Leg Leg Extension', 2, '15 R/L  (+1 set right)', 'REHAB')]), ...day('B', [ex('Lat Pulldown', 2, '15')]), ...day('C', [ex('Machine Biceps Curl', 2, '15')])];
const band = n => [['Week ' + n + '  LEARN    Note.'], ...day('A', [ex('Band Chest Press', 2, '12-15'), ex('Band Leg Extension', 2, '12 R/L  (+1 set right)', 'REHAB')]), ...day('B', [ex('Band Row', 2, '12')]), ...day('C', [ex('Band Biceps Curl', 2, '12')])];
export function mockSheet() {
  const sheets = {}, posts = [];
  const mk = (name, data) => {
    const g = (r, c) => ((data[r - 1] || [])[c - 1] ?? ''), put = (r, c, v) => { while (data.length < r) data.push([]); const row = data[r - 1]; while (row.length < c) row.push(''); row[c - 1] = v; };
    return sheets[name] = { data, getName: () => name, getLastRow: () => data.length, getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => g(r + i, c + j))), getValue: () => g(r, c), setValue: v => put(r, c, v),
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => put(r + i, c + j, x))); return this; }, setFontWeight() { return this; },
      getFormulas: () => Array.from({ length: nr }, () => ['']), getRichTextValues: () => Array.from({ length: nr }, () => [null]) }) };
  };
  mk('Program', [['BLOCK 1  WEEKS 1-8'], ['legend'], [], ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap(gym)]);
  mk('How to use', [['Week plan'], ['text']]);
  mk('Bands', [['BANDS 1  WEEKS 1-2'], ['legend'], ['DAYS: A, B, C'], ['BANDS: Yellow 4.5, Green 9, Blue 18.1, Black 22.5'], ...[1, 2].flatMap(band)]);
  const app = { getActive: () => ({ getSheetByName: n => sheets[n] || null, getSheets: () => Object.values(sheets), insertSheet: n => mk(n, []) }) };
  const cs = { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } };
  const code = fs.readFileSync('apps-script/Aaron.gs', 'utf8').replace("'PASTE_TOKEN_HERE'", "'t'");
  const gs = new Function('SpreadsheetApp', 'ContentService', 'Logger', code + '; return { doGet, doPost };')(app, cs, { log() {} });
  return { sheets, posts, get: q => gs.doGet({ parameter: q }), post: txt => { posts.push(JSON.parse(txt)); return gs.doPost({ postData: { contents: txt } }); } };
}
