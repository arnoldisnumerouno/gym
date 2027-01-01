// One app, more people. Each person has a program (P) with its own data, labels and Sheet sync.
import { WEEKS, WEEK_NAMES, SHEET_TAB, splitSide, num } from './logic.js';
import PROGRAM2 from './program2.json' with { type: 'json' };

export const PEOPLE = [['arnold', 'Arnold'], ['aaron', 'Aaron'], ['jelena', 'Jelena']];

export const ARNOLD = {
  id: 'arnold', name: 'Arnold', key: 'gym_v1', ready: true, results: true, tab: SHEET_TAB,
  weeks: WEEKS, weekNames: WEEK_NAMES, nWeeks: 5, nDays: 4, offsets: [0, 1, 3, 5], // Mon, Tue, Thu, Sat (together with Aaron)
  title: 'Back to gym', subtitle: 'Plan 1 · Back to gym', focus: 'Snaga · deadlift · front lever', minutes: '~75',
  weekName: n => 'Tjedan ' + n, dayName: (n, d) => 'Dan ' + (d + 1), dayTag: (n, d) => 'Dan ' + (d + 1),
  dayTags: ['Dan 1', 'Dan 2', 'Dan 3', 'Dan 4'], sides: 'lijeva i desna', lead: 'LIJEVA', follow: 'DESNA', weekNote: () => '',
};

// Aaron: 8 weeks. With Day C in the Sheet: 4 sessions a week (Mon, Tue, Thu, Sat), odd weeks A, C, B, A, even weeks B, C, A, B.
// Old Sheet without Day C: 3 sessions, odd weeks A, B, A, even weeks B, A, B.
export const letters = (n, withC = true) => (withC ? (n % 2 ? ['A', 'C', 'B', 'A'] : ['B', 'C', 'A', 'B']) : (n % 2 ? ['A', 'B', 'A'] : ['B', 'A', 'B']));
export const hasDayC = prog => !!prog?.weeks?.length && prog.weeks.every(W => (W.days.C || []).length > 0);
const BODYWEIGHT = /bodyweight|dead bug|bird dog|plank|wall squat|stretch/i;

// A Sheet link fits when its YouTube search has every word of the exercise name outside brackets (any order, plural or -ing ignored; 'light'/'easy' are not part of the movement).
// A renamed exercise (dumbbell -> machine) keeps an old link that misses the new words, so it falls back to the app's own search.
const STEM = w => w.replace(/(ing|es|s)$/, '');
export function videoFits(url, name) {
  if (!url) return false;
  let q = String(url).toLowerCase().replace(/\+/g, ' '); try { q = decodeURIComponent(q); } catch { /* keep raw */ }
  const words = t => t.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1).map(STEM);
  const have = new Set(words(q.split('search_query=')[1] || q));
  const need = words(String(name).replace(/\([^)]*\)/g, ' ').replace(/\s+light$/i, '')).filter(w => !['light', 'easy'].includes(w));
  return need.length > 0 && need.every(w => have.has(w));
}
// Resistance bands: a set stores the kg on the band's label (two bands = the sum), the app and the Sheet show the colour.
const BAND_COLOR = { yellow: '#FFD600', green: '#30A14E', blue: '#4C7BD9', black: '#6B6B70', red: '#FF2B4A' };
const r1 = n => Math.round(n * 10) / 10;
export function bandOptions(bands) {
  const one = (bands || []).map(b => ({ ...b, c: BAND_COLOR[b.n.toLowerCase()] || '#A6A6AB' })), two = [];
  one.forEach((a, i) => one.slice(i + 1).forEach(b => two.push([a, b])));
  return [...one.map(b => [b]), ...two].map(parts => ({ w: r1(parts.reduce((t, b) => t + b.kg, 0)), parts, label: parts.map(b => b.n).join(' + ') })).sort((a, b) => a.w - b.w);
}
const bandOf = (w, bands) => bandOptions(bands).find(o => o.w === r1(num(w) ?? -1));
export const bandParts = (w, bands) => bandOf(w, bands)?.parts || [];
export const wTxt = (w, bands) => (bands && bandOf(w, bands)?.label) || w + ' kg';
// One exercise row from the Sheet -> one or two app entries (right side first, it is the weaker side).
export function convertExercise(e, follow = 'Same weight and reps as the right side.', bands = null) {
  // Use the Sheet's video link only when it searches for this exercise; a renamed row can keep an old link.
  const video = videoFits(e.video, e.name) ? e.video : '';
  if (e.type === 'WARM') return [[e.name, e.how, '0', [{ kind: 'check', w: '', reps: '', label: e.reps }], null, { base: e.name, type: e.type, video }]];
  const reps = String(e.reps), sides = /R\/L/.test(reps), extra = /\+1 set right/i.test(reps);
  const clean = reps.replace(/\(\s*\+1 set right\s*\)/i, '').replace(/R\/L/, '').replace(/\s+/g, ' ').trim();
  const time = /\d\s*(s|sec|min)$/.test(clean), low = (clean.match(/^(\d+)/) || [])[1] || '';
  const kg = !time && !BODYWEIGHT.test(e.name) && !BODYWEIGHT.test(e.how);
  const set = { kind: kg ? 'kg' : time ? 'sec' : 'reps', w: '', reps: low, label: kg ? clean + ' reps' : clean };
  const n = parseInt(e.sets, 10) || 1, rest = String((num(String(e.rest).replace(/\s*s$/, '')) || 60) / 60);
  const meta = { base: e.name, type: e.type, video, ...(bands ? { noWarm: 1 } : {}) };
  const mk = (k, name, how) => [name, how, rest, Array.from({ length: k }, () => ({ ...set })), null, meta];
  if (!sides) return [mk(n, e.name, e.how)];
  return [mk(n + (extra ? 1 : 0), e.name + ' - RIGHT', e.how), mk(n, e.name + ' - LEFT', follow)];
}

// Suggested supersets (2026-12-12): never two leg exercises together; Wall Squat stays alone and first on Day B (warms up the knees).
export const SS_AARON = {
  A: [['Leg Press', 'Machine Chest Press'], ['Single-Leg Leg Extension', 'Seated Cable Row'], ['Step-Up / Step-Down', 'Back Extension'], ['Lying Hamstring Curl', 'Forearm Plank']],
  B: [['Single-Leg Leg Extension', 'Lat Pulldown'], ['Split Squat', 'Incline Machine Chest Press'], ['Seated Leg Curl', 'Single-Arm Machine Row'], ['Hip Abduction Machine', 'Machine Shoulder Press']],
  C: [['Machine Biceps Curl', 'Cable Triceps Pushdown (rope)'], ['Cable Rope Hammer Curl', 'Overhead Cable Triceps Extension'], ['Cable Wrist Curl', 'Cable Reverse Wrist Curl'], ['EZ Bar Reverse Curl', 'Bird Dog'], ["Farmer's Hold", 'Side Plank (from knees)']],
};
// Jelena: heavy main lifts (Hip Thrust Day A pairs only with light Face Pull, RDL alone) keep full rest.
export const SS_JELENA = {
  A: [['Hip Thrust (machine)', 'Face Pull'], ['Leg Press', 'Lat Pulldown'], ['Machine Chest Press', 'Hip Abduction Machine']],
  B: [['Bulgarian Split Squat', 'Seated Cable Row'], ['Cable Kickback', 'Machine Shoulder Press'], ['Hip Adduction Machine', 'Sit-Up']],
  C: [['Smith Machine Squat', 'Close-Grip Lat Pulldown'], ['Seated Leg Curl', 'Dumbbell Biceps Curl'], ['Hip Abduction Machine', 'Triceps Pushdown']],
  D: [['Standing Calf Raise', 'Y Raise (bent over)'], ['Cable Kickback', 'Hammer Curl'], ['Cable Hip Abduction', 'Overhead Cable Triceps Extension']],
};

// Exercises swapped in a Sheet: saved superset pairs on the phone follow the new name (Jelena 2026-12-13, weeks 2-6; 2027-01-01 Low Row, weeks 4-6).
export const SS_RENAMED = { aaron: { 'Dead Bug': 'Back Extension' }, jelena: { 'Low Row': 'Close-Grip Lat Pulldown', 'Hip Thrust (machine) light': 'Smith Machine Squat', 'Glute Bridge (pause)': 'Standing Calf Raise' } };
export const renamePairs = (ss, map) => Object.fromEntries(Object.entries(ss || {}).map(([k, list]) => [k, (list || []).map(p => p.map(b => (map || {})[b] || b))]));

// A Sheet tab can name its own days per week (row "DAYS: A, B, C"); 3 days = Mon, Wed, Fri.
const OFFS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5] };
export function makeAaron(prog, tab = 'Program') {
  const own = prog?.order?.length && OFFS[prog.order.length] ? prog.order : null, bands = prog?.bands?.length ? prog.bands : null;
  const c = hasDayC(prog), L4 = n => own || letters(n, c), nd = own ? own.length : c ? 4 : 3;
  const weeks = (prog?.weeks || []).map(W => L4(W.n).map(L => {
    const rows = [];
    let sec = '';
    (W.days[L] || []).forEach(e => { if (e.sec !== sec) { sec = e.sec; rows.push(sec); } rows.push(...convertExercise(e, bands ? 'Same band and reps as the right side.' : undefined, bands)); });
    return { letter: L, rows };
  }));
  const label = (n, d) => { const L = L4(n), k = L.slice(0, d).filter(x => x === L[d]).length; return 'Day ' + L[d] + (k ? ' · 2nd' : ''); };
  return {
    id: 'aaron', name: 'Aaron', key: 'gym_aaron_v1', ssDefault: tab === 'Program' ? SS_AARON : {}, ready: weeks.length > 0, results: false, tab, bands,
    weeks, weekNames: (prog?.weeks || []).map(W => W.label), nWeeks: weeks.length, nDays: nd, offsets: OFFS[nd], layout: nd,
    title: tab === 'Program' ? 'Block 1' : tab, subtitle: prog?.title || 'Block 1', minutes: own ? '45-60' : c ? '55-75' : '~55',
    weekName: n => 'Week ' + n, dayName: label, dayTag: (n, d) => 'Day ' + L4(n)[d],
    dayTags: own ? [...new Set(own)].sort().map(x => 'Day ' + x) : c ? ['Day A', 'Day B', 'Day C'] : ['Day A', 'Day B'], sides: 'right and left', lead: 'RIGHT', follow: 'LEFT',
    weekNote: n => prog?.weeks?.[n - 1]?.note || '',
  };
}

// What Aaron's Sheet gets: one entry per Sheet row (sides merged). Weight = last weight done, right side first.
export function aaronBody(w, P, date) {
  const groups = new Map();
  // "Warm-up sets" was removed from the Sheet (each exercise has its own warm-up row now); a workout opened before that must not send it.
  w.ex.filter(x => (x.meta?.base || splitSide(x.name).base) !== 'Warm-up sets').forEach(x => { const b = x.meta?.base || splitSide(x.name).base; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(x); });
  const rows = [...groups].map(([name, xs]) => {
    const done = xs.every(x => !x.skipped && x.rows.filter(r => r.done).length >= x.base);
    let weight = '';
    xs.forEach(x => { const d = x.rows.filter(r => r.done && num(r.w) != null); if (weight === '' && d.length) weight = P.bands ? wTxt(d[d.length - 1].w, P.bands) : num(d[d.length - 1].w); });
    const detail = xs.map(x => { const sd = splitSide(x.name).side, d = x.rows.filter(r => r.done);
      if (x.kind === 'check') return d.length ? 'done' : x.skipped ? 'skipped' : '';
      return (sd ? sd[0] + ' ' : '') + (d.length ? d.map(r => (r.reps || '') + (x.kind === 'sec' ? ' s' : '') + (x.kind === 'kg' && r.w !== '' ? ' x ' + wTxt(r.w, P.bands) : '')).join(', ') : x.skipped ? 'skipped' : 'not done'); }).filter(Boolean).join(' | ');
    return { name, weight, done, felt: (w.felt || {})[name] || '', detail };
  });
  return { kind: 'log', tab: P.tab, week: w.wn, day: P.weeks[w.wn - 1][w.day].letter, date, note: w.note || '', rows };
}

// Aaron's saved state from the 3-day layout -> 4-day layout. Old day 0, 1, 2 become 0, 2, 3 (letters stay the same),
// the new day 1 is Day C. Dates are rebuilt from the first planned day with the new weekdays.
export const MAP3TO4 = [0, 2, 3];
export function migrateAaron(s, P, buildSched) {
  if (P.id !== 'aaron' || P.layout !== 4 || s.layout === 4) return s;
  const re = obj => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => { const [w, d] = k.split('_').map(Number); return [w + '_' + (MAP3TO4[d] ?? d), v]; }));
  const drafts = Object.fromEntries(Object.entries(re(s.drafts)).map(([k, v]) => [k, { ...v, day: +k.split('_')[1] }]));
  const start = (s.sched || {})['1_0'];
  const wk = s.wk && s.wk.ex && s.wk.ex.length ? { ...s.wk, day: MAP3TO4[s.wk.day] ?? s.wk.day } : s.wk;
  return { ...s, layout: 4, offs: P.offsets.join(), done: re(s.done), drafts, day: MAP3TO4[s.day] ?? s.day, wk, ...(start ? { sched: buildSched(P, start) } : {}) };
}

// Jelena: 6 weeks, 4 days with Arnold and Aaron: Mon A, Tue D (light), Thu B, Sat C. Program and log live in her own Sheet, same Apps Script as Aaron.
export function makeJelena(prog, tab = 'Program') {
  const L3 = prog?.order?.length && OFFS[prog.order.length] ? prog.order : ['A', 'D', 'B', 'C'], bands = prog?.bands?.length ? prog.bands : null;
  const weeks = (prog?.weeks || []).map(W => L3.map(L => {
    const rows = [];
    let sec = '';
    (W.days[L] || []).forEach(e => { if (e.sec !== sec) { sec = e.sec; rows.push(sec); } rows.push(...convertExercise(e, bands ? 'Ista guma i ponavljanja kao desna.' : 'Ista kilaža i ponavljanja kao desna.', bands)); });
    return { letter: L, rows };
  }));
  return {
    id: 'jelena', name: 'Jelena', key: 'gym_jelena_v1', ssDefault: tab === 'Program' ? SS_JELENA : {}, ready: weeks.length > 0, results: false, tab, bands,
    weeks, weekNames: (prog?.weeks || []).map(W => W.label), nWeeks: weeks.length, nDays: L3.length, offsets: OFFS[L3.length],
    title: tab === 'Program' ? 'Ciklus 1' : tab, subtitle: prog?.title || 'Ciklus 1', minutes: '60-75',
    weekName: n => 'Week ' + n, dayName: (n, d) => 'Day ' + L3[d], dayTag: (n, d) => 'Day ' + L3[d],
    dayTags: [...new Set(L3)].sort().map(x => 'Day ' + x), sides: 'right and left', lead: 'RIGHT', follow: 'LEFT',
    weekNote: n => prog?.weeks?.[n - 1]?.note || '',
  };
}
// Ciklus 2: a friend's program (4 days a week, he sends it week by week). Rounds and circuits are supersets by default (tri-sets for the 20 min circuit and the EMOM).
export const SS_C2 = {"d0": [["Upright row (sipka)", "Cekic pregib (2 bucice)"], ["Kosa klupa biceps pregib (2 bucice)", "Kosa klupa biceps pregib (1 bucica, max)"]], "d1": [["Obrnuto povlacenje", "Veslo (cal)", "Trbusnjak"]], "d2": [["Lateral raise (2 bucice)", "Triceps dips", "Reverse fly (2 bucice)"]], "d3": [["Bench s 2 bucice", "Straznji iskorak (2 bucice)"]],
  // week 2 (his friend sent it on 2026-12-27) has other exercises, so it has its own groups
  "w2d0": [["Sklek na koljenima (deficit)", "Upright row (sipka)", "Biceps pregib girjom"]], "w2d1": [["Nabacaj (2 girje)", "Obrnuto povlacenje", "Veslo (cal)"]], "w2d2": [["Zgibovi s gumom", "Veslanje u pretklonu (2 bucice)"], ["Triceps ekstenzija (kabel)", "Lateral raise (2 bucice, max u minuti)"]], "w2d3": [["Bench s 2 bucice", "Straznji iskorak (2 bucice)", "Trbusnjak"]]};
export const ARNOLD_C2 = {
  ...ARNOLD, tab: 'Ciklus 2', weeks: PROGRAM2, weekNames: ['5RM', '80%'], nWeeks: PROGRAM2.length, ssDefault: SS_C2,
  title: 'Kružni trening', subtitle: 'Plan 2 · Kružni trening', focus: '5RM bench i deadlift · krugovi · gluteus · front lever', minutes: '~75',
};
// Arnold's plans are built into the app; a new cycle is added here under its Sheet tab name.
export const ARNOLD_PLANS = { [SHEET_TAB]: ARNOLD, 'Ciklus 2': ARNOLD_C2 };
export const makePerson = (pid, prog, tab) => (pid === 'aaron' ? makeAaron(prog, tab) : pid === 'jelena' ? makeJelena(prog, tab) : ARNOLD_PLANS[tab] || ARNOLD);
export const KEYS = { arnold: 'gym_v1', aaron: 'gym_aaron_v1', jelena: 'gym_jelena_v1' };
