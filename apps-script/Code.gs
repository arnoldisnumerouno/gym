// Google Apps Script for the "Testiranje" spreadsheet: receives a finished workout from the Gym app
// and writes the set columns (G:K) and Napravio? (L) for that day in the "Ciklus 1" tab.
// Before writing, it checks that every exercise name matches column A, so nothing lands in the wrong row.
const TOKEN = 'PASTE_TOKEN_HERE';

function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== TOKEN) return out({ ok: false, error: 'Pogresan kljuc' });
    if (b.cell === 'PING') return out({ ok: true, ping: true });
    const sh = SpreadsheetApp.getActive().getSheetByName(b.tab);
    if (!sh) return out({ ok: false, error: 'Nema taba ' + b.tab });
    const row0 = parseInt(String(b.cell).replace(/^G/, ''), 10), n = b.rows.length;
    if (!row0 || !n) return out({ ok: false, error: 'Prazan zahtjev' });
    const names = sh.getRange(row0, 1, n, 1).getValues().map(r => String(r[0]));
    for (let i = 0; i < n; i++) {
      const nm = b.rows[i].name;
      if (nm && names[i] !== nm) return out({ ok: false, error: 'Red ' + (row0 + i) + ': ocekivano "' + nm + '", u tablici "' + names[i] + '"' });
    }
    let written = 0;
    b.rows.forEach((r, i) => { if (r.name) { sh.getRange(row0 + i, 7, 1, 6).setValues([r.values]); written++; } });
    return out({ ok: true, written });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}
