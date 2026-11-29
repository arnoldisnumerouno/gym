// One app, more people. Each person has a program (P) with its own data, labels and Sheet sync.
import { WEEKS, WEEK_NAMES, SHEET_TAB, splitSide, num } from './logic.js';

export const PEOPLE = [['arnold', 'Arnold'], ['aaron', 'Aaron']];

export const ARNOLD = {
  id: 'arnold', name: 'Arnold', key: 'gym_v1', ready: true, results: true, tab: SHEET_TAB,
  weeks: WEEKS, weekNames: WEEK_NAMES, nWeeks: 5, nDays: 4, offsets: [0, 2, 4, 6],
  title: 'Ciklus 1', subtitle: 'Ciklus 1 · Snaga, deadlift i front lever', minutes: '~75',
  weekName: n => 'Tjedan ' + n, dayName: (n, d) => 'Dan ' + (d + 1), dayTag: (n, d) => 'Dan ' + (d + 1),
  dayTags: ['Dan 1', 'Dan 2', 'Dan 3', 'Dan 4'], sides: 'lijeva i desna', lead: 'LIJEVA', follow: 'DESNA', weekNote: () => '',
};

// Aaron: 8 weeks, Day A and Day B, 3 sessions a week. Odd weeks A, B, A. Even weeks B, A, B.
export const letters = n => (n % 2 ? ['A', 'B', 'A'] : ['B', 'A', 'B']);
const BODYWEIGHT = /bodyweight|dead bug|plank|wall squat/i;

// One exercise row from the Sheet -> one or two app entries (right side first, it is the weaker side).
export function convertExercise(e) {
  const video = e.video || '';
  if (e.type === 'WARM') return [[e.name, e.how, '0', [{ kind: 'check', w: '', reps: '', label: e.reps }], null, { base: e.name, type: e.type, video }]];
  const reps = String(e.reps), sides = /R\/L/.test(reps), extra = /\+1 set right/i.test(reps);
  const clean = reps.replace(/\(\s*\+1 set right\s*\)/i, '').replace(/R\/L/, '').replace(/\s+/g, ' ').trim();
  const time = /\d\s*(s|sec|min)$/.test(clean), low = (clean.match(/^(\d+)/) || [])[1] || '';
  const kg = !time && !BODYWEIGHT.test(e.name) && !BODYWEIGHT.test(e.how);
  const set = { kind: kg ? 'kg' : time ? 'sec' : 'reps', w: '', reps: low, label: kg ? clean + ' reps' : clean };
  const n = parseInt(e.sets, 10) || 1, rest = String((num(String(e.rest).replace(/\s*s$/, '')) || 60) / 60);
  const meta = { base: e.name, type: e.type, video };
  const mk = (k, name, how) => [name, how, rest, Array.from({ length: k }, () => ({ ...set })), null, meta];
  if (!sides) return [mk(n, e.name, e.how)];
  return [mk(n + (extra ? 1 : 0), e.name + ' - RIGHT', e.how), mk(n, e.name + ' - LEFT', 'Same weight and reps as the right side.')];
}

export function makeAaron(prog) {
  const weeks = (prog?.weeks || []).map(W => letters(W.n).map(L => {
    const rows = [];
    let sec = '';
    (W.days[L] || []).forEach(e => { if (e.sec !== sec) { sec = e.sec; rows.push(sec); } rows.push(...convertExercise(e)); });
    return { letter: L, rows };
  }));
  const label = (n, d) => { const L = letters(n), k = L.slice(0, d).filter(x => x === L[d]).length; return 'Day ' + L[d] + (k ? ' · 2nd' : ''); };
  return {
    id: 'aaron', name: 'Aaron', key: 'gym_aaron_v1', ready: weeks.length > 0, results: false, tab: 'Program',
    weeks, weekNames: (prog?.weeks || []).map(W => W.label), nWeeks: weeks.length, nDays: 3, offsets: [0, 2, 4],
    title: 'Block 1', subtitle: prog?.title || 'Block 1', minutes: '~55',
    weekName: n => 'Week ' + n, dayName: label, dayTag: (n, d) => 'Day ' + letters(n)[d],
    dayTags: ['Day A', 'Day B'], sides: 'right and left', lead: 'RIGHT', follow: 'LEFT',
    weekNote: n => prog?.weeks?.[n - 1]?.note || '',
  };
}

// What Aaron's Sheet gets: one entry per Sheet row (sides merged). Weight = last weight done, right side first.
export function aaronBody(w, P, date) {
  const groups = new Map();
  w.ex.forEach(x => { const b = x.meta?.base || splitSide(x.name).base; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(x); });
  const rows = [...groups].map(([name, xs]) => {
    const done = xs.every(x => !x.skipped && x.rows.filter(r => r.done).length >= x.base);
    let weight = '';
    xs.forEach(x => { const d = x.rows.filter(r => r.done && num(r.w) != null); if (weight === '' && d.length) weight = num(d[d.length - 1].w); });
    const detail = xs.map(x => { const sd = splitSide(x.name).side, d = x.rows.filter(r => r.done);
      if (x.kind === 'check') return d.length ? 'done' : x.skipped ? 'skipped' : '';
      return (sd ? sd[0] + ' ' : '') + (d.length ? d.map(r => (r.reps || '') + (x.kind === 'sec' ? ' s' : '') + (x.kind === 'kg' && r.w !== '' ? ' x ' + r.w + ' kg' : '')).join(', ') : x.skipped ? 'skipped' : 'not done'); }).filter(Boolean).join(' | ');
    return { name, weight, done, felt: (w.felt || {})[name] || '', detail };
  });
  return { kind: 'log', week: w.wn, day: P.weeks[w.wn - 1][w.day].letter, date, note: w.note || '', rows };
}
