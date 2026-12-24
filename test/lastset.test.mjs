// "Previous" = the weight of most sets, not of the last set (Jelena, Cable Kickback, Tue 22.12.2026).
import { mainW, updateLog, fixLastSet, prevText, lastFelt } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(mainW([6.8, 6.8, 6.8, 4.5]) === 6.8, 'light last set ignored');
ok(mainW([25, 30, 30]) === 30 && mainW([20, 20, 20, 25]) === 20, 'light first / heavy last set ignored');
ok(mainW([6.8, 9, 6.8, 9]) === 9 && mainW([10]) === 10 && mainW([]) === null, 'tie goes to the heavier, one set, none');
const R = 'Cable Kickback - RIGHT', L = 'Cable Kickback - LEFT';
const rows = (reps, ws) => ws.map((w, i) => ({ w: String(w), reps: String(reps[i]), done: true }));
const wk = { ex: [{ name: R, kind: 'kg', meta: { base: 'Cable Kickback' }, rows: rows([12, 12, 12, 12], [6.8, 6.8, 6.8, 4.5]) }, { name: L, kind: 'kg', meta: { base: 'Cable Kickback' }, rows: rows([15, 15, 15, 12], [6.8, 6.8, 6.8, 4.5]) }, { name: 'Plank', kind: 'sec', meta: {}, rows: rows([60], ['']) }], felt: { 'Cable Kickback': 'ok' } };
const lg = updateLog({}, wk, 'Tue 22.12.');
ok(lg[R].w === 6.8 && lg[L].w === 6.8 && lg.Plank.w === null, 'new log: 6.8 kg on both sides');
ok(lastFelt(lg[R], 'kg', '6.8')?.f === 'ok' && !lastFelt(lg[R], 'kg', '4.5'), 'felt ok belongs to 6.8 kg');
ok(prevText(lg[L]) === '15 × 6.8, 15 × 6.8, 15 × 6.8, 12 × 4.5' && prevText({ w: 5, ws: [5, 5], reps: ['10', '8'] }) === 'reps 10, 8' && prevText(null) === 'First time', 'Previous text');
// the phone as in the photo: old entry with 4.5 kg, open Day B not started for this exercise
const hist = (n, reps, ws) => ({ n, k: 'kg', s: 0, f: 'ok', r: ws.map((w, i) => [String(w), String(reps[i]), 1]) });
const old = { w: 4.5, reps: ['12', '12', '12', '12'], best: 9, date: 'Tue 22.12.', felt: { 6.8: { f: 'hard', date: 'Thu 17.12.' }, 4.5: { f: 'ok', date: 'Tue 22.12.' } } };
const open = { name: R, kind: 'kg', planW: null, prev: old, rows: [0, 1, 2].map(() => ({ w: '4.5', reps: '12', done: false, manual: false })) };
const phone = { log: { [R]: old, Lonely: { w: 9, reps: ['8'], date: 'x' } }, history: [{ ex: [hist(R, [12, 12, 12, 12], [6.8, 6.8, 6.8, 4.5])] }, { ex: [hist(R, [12, 12, 12, 12], [6.8, 6.8, 6.8, 6.8])] }], wk: { ex: [open] }, drafts: { '3_3': { ex: [{ ...open, rows: [{ w: '4.5', reps: '12', done: true, manual: false }, { w: '4.5', reps: '12', done: false, manual: false }] }] } } };
const f = fixLastSet(JSON.parse(JSON.stringify(phone)));
ok(f.log[R].w === 6.8 && f.log[R].best === 9 && f.log[R].felt['6.8'].f === 'ok' && !f.log[R].felt['4.5'], 'saved phone data repaired');
ok(f.wk.ex[0].prev.w === 6.8 && f.wk.ex[0].rows.every(r => r.w === '6.8'), 'open workout offers 6.8 kg');
ok(f.drafts['3_3'].ex[0].rows.every(r => r.w === '4.5') && f.drafts['3_3'].ex[0].rows[0].done, 'started exercise keeps its sets');
ok(f.log.Lonely.w === 9 && fixLastSet(f) === f, 'no history: untouched; second run changes nothing');
process.exitCode = fails ? 1 : 0;
