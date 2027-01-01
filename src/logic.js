// Pure workout logic (no React), so it can be tested with node.
import PROGRAM from './program.json' with { type: 'json' };

export const WEEKS = PROGRAM; // WEEKS[w-1][d] = { cell, rows: ['Korekcijske' | [name, how, rest, sets[], variant?]] }
export const WEEK_NAMES = ['Snaga', 'Volumen', 'Snaga', 'Volumen', 'Deload'];
export const SHEET_TAB = 'Ciklus 1';

export const dayKey = (wn, d) => wn + '_' + d;
export const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
export const fmt = n => String(Math.round(n * 100) / 100);

export function parseSet(t) {
  if (t && typeof t === 'object') return t;
  let m = t.match(/^([\d.]+) kg x (\d+)$/);
  if (m) return { kind: 'kg', w: m[1], reps: m[2], label: m[2] + ' reps' };
  m = t.match(/^(\d+) sek/);
  if (m) return { kind: 'sec', w: '', reps: m[1], label: t.replace('sek', 's') };
  m = t.match(/^(\d+)/);
  return { kind: 'reps', w: '', reps: m ? m[1] : '', label: t };
}

const SIDE_LABEL = { LIJEVA: 'Lijeva', DESNA: 'Desna', RIGHT: 'Right', LEFT: 'Left' };
export const isFollower = side => side === 'Desna' || side === 'Left';
export const isLead = side => side === 'Lijeva' || side === 'Right';
export function splitSide(name) {
  const m = String(name).match(/^(.*) - (LIJEVA|DESNA|RIGHT|LEFT)$/);
  return m ? { base: m[1], side: SIDE_LABEL[m[2]] } : { base: name, side: '' };
}

// English display names. The Croatian name stays the key for logs and the Sheet (Apps Script checks column A).
export const EN = { 'Sklekovi': 'Push-up',
  "Bench press 5RM": "Barbell bench press 5RM",
  "Bench press -30%": "Barbell bench press -30%",
  "Bench press 80%": "Barbell bench press 80%",
  "Mrtvo dizanje 80%": "Conventional deadlift 80%",
  "Sklek na koljenima (deficit)": "Knee push-up (deficit)",
  "Biceps pregib girjom": "Kettlebell biceps curl",
  "Nabacaj (2 girje)": "Double kettlebell clean",
  "Veslanje u pretklonu (2 bucice)": "Bent over dumbbell row",
  "Triceps ekstenzija (kabel)": "Cable triceps extension",
  "Lateral raise (2 bucice, max u minuti)": "Dumbbell lateral raise (max in a minute)",
  "Upright row (sipka)": "Barbell upright row",
  "Cekic pregib (2 bucice)": "Dumbbell hammer curl",
  "Kosa klupa biceps pregib (2 bucice)": "Prone incline dumbbell curl",
  "Kosa klupa biceps pregib (1 bucica, max)": "Prone incline single dumbbell curl (max)",
  "Straznji cucanj 20RM": "Barbell back squat 20RM",
  "Straznji cucanj 3x10": "Barbell back squat 3x10",
  "Obrnuto povlacenje": "Inverted row",
  "Veslo (cal)": "Rowing machine (calories)",
  "Trbusnjak": "Crunch",
  "Zgibovi s gumom": "Band assisted pull-up",
  "Lateral raise (2 bucice)": "Dumbbell lateral raise",
  "Triceps dips": "Triceps dips",
  "Reverse fly (2 bucice)": "Dumbbell reverse fly",
  "Mrtvo dizanje 5RM": "Conventional deadlift 5RM",
  "Mrtvo dizanje -30%": "Conventional deadlift -30%",
  "Bench s 2 bucice": "Dumbbell bench press",
  "Straznji iskorak (2 bucice)": "Dumbbell reverse lunge",
  "Clamshell s gumom": "Banded clamshell",
  "Copenhagen plank": "Copenhagen plank",
  "Cucanj sa sipkom": "Barbell back squat",
  "Bugarski split cucanj (bucice)": "Dumbbell Bulgarian split squat",
  "Hip thrust jednom nogom": "Single-leg hip thrust",
  "Leg extension jednom nogom": "Single-leg leg extension",
  "Podizanje na prste jednom nogom": "Single-leg calf raise",
  "Hollow body hold": "Hollow body hold",
  "Bugarska vreca - spin": "Bulgarian bag spin",
  "Scapular pull-up": "Scapular pull-up",
  "Serratus punch jednom rukom (kabel)": "Single-arm cable serratus punch",
  "FlexBar Tyler Twist": "FlexBar Tyler twist",
  "Tuck front lever hold": "Tuck front lever hold",
  "Chin-up": "Chin-up",
  "Straight-arm pulldown jednom rukom (kabel)": "Single-arm cable straight-arm pulldown",
  "Bench jednom rukom (bucica)": "Single-arm dumbbell bench press",
  "Hammer curl": "Hammer curl",
  "Spori spust na prste (lijeva)": "Eccentric single-leg calf raise",
  "Bird dog s pauzom": "Bird dog with pause",
  "Deadlift (konvencionalni)": "Conventional deadlift",
  "Hip thrust sa sipkom": "Barbell hip thrust",
  "Leg press jednom nogom": "Single-leg leg press",
  "Nordic curl (ekscentrik)": "Eccentric Nordic hamstring curl",
  "Tuck L-sit (paralele)": "Tuck L-sit on parallel bars",
  "Suitcase carry jednom rukom": "Single-arm suitcase carry",
  "Abdukcija kuka (sprava)": "Hip abduction machine",
  "Bugarska vreca - bocni zamah": "Bulgarian bag side swing",
  "Vanjska rotacija na kablu": "Cable external rotation",
  "Y podizanje u pretklonu 90 st (stojeci)": "Bent over Y raise",
  "Tuck front lever negativ": "Tuck front lever negative",
  "Pendlay row": "Pendlay row",
  "Pull-up (dlanovi od sebe)": "Pull-up (overhand grip)",
  "Kosi bench s bucicama": "Incline dumbbell bench press",
  "Landmine press": "Kneeling landmine press",
  "Lu raise": "Lu raise",
  "Dipovi na paralelama": "Parallel bar dips",
  "Dragon flag negativ": "Dragon flag negative",
  "Ekscentricna ekstenzija zgloba (bucica)": "Eccentric dumbbell wrist extension",
};
export const RENAMED = { 
  // Aaron 2026-12-07: dumbbell exercises moved to machines and cables
  'Incline Dumbbell Press': 'Incline Machine Chest Press', 'Single-Arm Dumbbell Row - RIGHT': 'Single-Arm Machine Row - RIGHT', 'Single-Arm Dumbbell Row - LEFT': 'Single-Arm Machine Row - LEFT', 'Seated Dumbbell Shoulder Press': 'Machine Shoulder Press', 'Seated Dumbbell Curl': 'Machine Biceps Curl', 'Hammer Curl': 'Cable Rope Hammer Curl', 'Seated Wrist Curl': 'Cable Wrist Curl', 'Reverse Wrist Curl': 'Cable Reverse Wrist Curl', 
  'Y podizanje potrbuske': 'Y podizanje u pretklonu 90 st (stojeci)', 'Vanjska rotacija bocno lezeci - LIJEVA': 'Vanjska rotacija na kablu - LIJEVA', 'Vanjska rotacija bocno lezeci - DESNA': 'Vanjska rotacija na kablu - DESNA' };
// A workout belongs to the day it was started, also when Finish is tapped days later. Saved ones open longer than 12 h are moved once.
export const startOf = h => { const [m, s] = String(h.dur || '').split(':').map(Number); return h.ts - ((m || 0) * 60 + (s || 0)) * 1000; };
export const fixDates = (history, isoOf, short) => (history || []).map(h => { if (h.skip || h.dated || h.ts - startOf(h) < 12 * 3600e3) return h; const ts = startOf(h), d = new Date(ts); return { ...h, dated: 1, ts, date: short(d), ...(h.body ? { body: { ...h.body, date: isoOf(d) } } : {}) }; });
export const en = b => EN[b] || b;
export const ytUrl = b => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(en(b).replace(/\((light|easy)\)|\s+light$/gi, '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim() + ' exercise form');

// Warm-up set: one light set before the working sets on weighted main exercises (not korekcijske, rehab or warm-up items).
// Same rule for every person. Its weight follows the first working set (50%, rounded to 2.5 kg) until typed by hand.
// It never counts: not in DA/NE/POVECAO, not in the Sheet, not a PR.
export const WARM_PCT = 0.5;
export const warmW = w => { const n = num(w); if (n == null || n <= 0) return ''; const v = Math.round((n * WARM_PCT) / 2.5) * 2.5; return v > 0 ? fmt(v) : ''; };
export const needsWarm = (kind, sec, meta) => kind === 'kg' && !meta?.noWarm && !/korekcij/i.test(sec || '') && !/^(REHAB|WARM)$/i.test(meta?.type || '');
export const warmShown = x => (!x.warm ? '' : x.warm.manual || x.warm.fz ? x.warm.w : warmW(x.rows[0]?.w));

export function makeWorkout(wn, d, log = {}, weeks = WEEKS) {
  const D = weeks[wn - 1][d];
  const ex = [];
  let sec = '';
  D.rows.forEach(r => {
    if (typeof r === 'string') { sec = r; return; }
    const sets = r[3].map(parseSet);
    const prev = log[r[0]] || null;
    ex.push({
      name: r[0], how: r[1], sec, kind: sets[0].kind, rest: Math.round((parseFloat(r[2]) || 1) * 60),
      plan: sets.map(s => s.label), planW: sets[0].kind === 'kg' ? sets[0].w : null, base: sets.length,
      variant: r[4] === 'lsit' ? '' : null, prev, res: null, meta: r[5] || null,
      rows: sets.map(s => ({ w: s.w || (s.kind === 'kg' && prev?.w != null ? String(prev.w) : ''), reps: s.reps, done: false, manual: false })),
    });
    const x = ex[ex.length - 1];
    x.warm = needsWarm(x.kind, sec, x.meta) ? { w: '', reps: sets[0].reps, done: false, skipped: false, manual: false } : null;
  });
  ex.forEach((x, i) => { const s = splitSide(x.name); if (s.side === 'Lijeva') x.pair = ex.findIndex(y => y.name === s.base + ' - DESNA'); if (s.side === 'Right') x.pair = ex.findIndex(y => y.name === s.base + ' - LEFT'); });
  return { wn, day: d, startedAt: null, ex, note: '' };
}

// Napravio? rule: NE if nothing done or last weight below plan; POVECAO if extra set or last weight above plan; else DA.
export function autoResult(x) {
  const done = x.rows.filter(r => r.done);
  if (!done.length) return 'NE';
  if (x.kind === 'kg') {
    const last = num(done[done.length - 1].w), plan = num(x.autoW ?? x.planW);
    if (done.length > x.base) return 'POVECAO';
    if (last != null && plan != null && last > plan) return 'POVECAO';
    if (last != null && plan != null && last < plan) return 'NE';
  }
  return done.length >= (x.meta?.minSets ?? x.base) ? 'DA' : 'NE'; // minSets: "4-5 sets", the last one is optional
}
export const result = x => x.res || autoResult(x);

// "Mrtvo dizanje -30%" follows "Mrtvo dizanje 5RM" of the same workout: 30% less than the heaviest ticked set with enough reps
// (nothing ticked yet: the weight typed in the first set), rounded to 2.5 kg. Ticked sets and weights typed by hand stay as they are.
export function linkPct(w) {
  if (!w?.ex) return w;
  let changed = false;
  const ex = w.ex.map(x => {
    const m = x.kind === 'kg' && x.name.match(/^(.*) -(\d+)%$/); if (!m) return x;
    const src = w.ex.find(y => y.name.startsWith(m[1] + ' ') && /\d+RM$/.test(y.name)); if (!src) return x;
    const need = +src.name.match(/(\d+)RM$/)[1], max = rs => Math.max(0, ...rs.map(r => num(r.w) || 0));
    const dn = src.rows.filter(r => r.done && !r.skipped);
    const from = max(dn.filter(r => num(r.reps) >= need)) || max(dn) || num(src.rows[0]?.w) || 0;
    const v = Math.round((from * (100 - m[2])) / 100 / 2.5) * 2.5;
    if (v <= 0 || (x.autoFrom === from && num(x.autoW) === v)) return x;
    const old = num(x.autoW ?? x.planW); changed = true;
    return { ...x, autoW: fmt(v), autoFrom: from, autoPct: +m[2], rows: x.rows.map(r => (!r.done && !r.skipped && !r.manual && num(r.w) === old ? { ...r, w: fmt(v) } : r)) };
  });
  return changed ? { ...w, ex } : w;
}

// Rows for the Sheet, starting at the day's KOREKCIJSKE row: 5 set columns + Napravio?, and the exercise name for a safety check.
export function sheetRows(w, weeks = WEEKS) {
  const D = weeks[w.wn - 1][w.day];
  let i = 0;
  return D.rows.map(r => {
    if (typeof r === 'string') return { name: null, values: ['', '', '', '', '', ''] };
    const x = w.ex[i++];
    const v = x.rows.slice(0, 5).map(q => (q.done ? (x.kind === 'kg' ? num(q.w) ?? q.w : num(q.reps) ?? q.reps) : ''));
    while (v.length < 5) v.push('');
    if (x.variant) v[4] = v[4] || x.variant;
    return { name: x.name, values: [...v, result(x)] };
  });
}
export const sheetText = (w, weeks = WEEKS) => sheetRows(w, weeks).map(r => r.values.join('\t')).join('\n');

export function nextDay(wn, d, done, nWeeks = 5, nDays = 4) {
  for (let k = 1; k <= nDays; k++) { const dd = (d + k) % nDays; if (!done[dayKey(wn, dd)]) return { wn, d: dd }; }
  return wn < nWeeks ? { wn: wn + 1, d: 0 } : { wn, d: (d + 1) % nDays };
}

// How it felt, remembered per weight: { '25': { f: 'easy', date } }; exercises without kg use '-'.
export const feltKey = (kind, w) => (kind === 'kg' && w != null ? String(w) : '-');
export function lastFelt(prev, kind, w) { return prev?.felt?.[feltKey(kind, num(w))] || null; }
// Main weight of an exercise: the one used for most sets (a tie goes to the heavier), so one light or heavy last set does not count as "last time".
export function mainW(ws) {
  const n = new Map(); ws.filter(w => w != null).forEach(w => n.set(w, (n.get(w) || 0) + 1));
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}
// Entries saved before 2026-12-24 kept the last set's weight. Rebuild them from the finished workout they came from (same reps, same last weight),
// move the "how it felt" answer to the main weight, and refresh open workouts where that exercise is not started yet.
export function fixLastSet(s) {
  const log = { ...(s.log || {}) }, moved = {};
  Object.entries(log).forEach(([name, o]) => {
    if (o?.w == null || o.ws) return;
    const x = (s.history || []).flatMap(h => h.ex || []).find(y => (RENAMED[y.n] || y.n) === name && y.k === 'kg' && y.r.some(r => r[2] === 1));
    const dn = x ? x.r.filter(r => r[2] === 1) : [], ws = dn.map(r => num(r[0]));
    if (!dn.length || ws[ws.length - 1] !== o.w || dn.map(r => r[1]).join() !== (o.reps || []).join()) return;
    const w = mainW(ws), felt = o.felt ? { ...o.felt } : null, a = String(o.w);
    if (felt && w !== o.w && felt[a]?.date === o.date) { felt[String(w)] = felt[a]; delete felt[a]; }
    log[name] = { ...o, w, ws, ...(felt ? { felt } : {}) }; moved[name] = o.w;
  });
  if (!Object.keys(moved).length) return s;
  const fit = wk => (!wk?.ex ? wk : { ...wk, ex: wk.ex.map(x => {
    if (!(x.name in moved) || !x.prev) return x;
    const from = moved[x.name], to = log[x.name], fresh = x.planW == null && !x.rows.some(r => r.done || r.manual);
    return { ...x, prev: to, rows: fresh ? x.rows.map(r => (num(r.w) === from ? { ...r, w: String(to.w) } : r)) : x.rows };
  }) });
  return { ...s, log, wk: fit(s.wk), drafts: Object.fromEntries(Object.entries(s.drafts || {}).map(([k, w]) => [k, fit(w)])) };
}
// Text under "Previous": every set with its own weight when they differ.
export const prevText = (p, kg = w => String(w)) => (!p ? 'First time' : p.ws && p.ws.every(w => w != null) && new Set(p.ws).size > 1 ? p.reps.map((r, i) => r + ' × ' + kg(p.ws[i])).join(', ') : 'reps ' + p.reps.join(', '));
export function updateLog(log, w, date) {
  const out = { ...log };
  w.ex.forEach(x => {
    const dn = x.rows.filter(r => r.done); if (!dn.length) return;
    const ws = dn.map(r => num(r.w)).filter(n => n != null), old = out[x.name] || {};
    const top = ws.length ? Math.max(...ws) : null;
    const all = x.kind === 'kg' ? dn.map(r => num(r.w)) : null, w0 = all ? mainW(all) : null, f = (w.felt || {})[x.meta?.base || splitSide(x.name).base];
    const felt = f ? { ...(old.felt || {}), [feltKey(x.kind, w0)]: { f, date } } : old.felt;
    out[x.name] = { w: w0, ...(all ? { ws: all } : {}), reps: dn.map(r => r.reps), best: top != null ? Math.max(top, old.best || 0) : old.best ?? null, date, ...(felt ? { felt } : {}) };
  });
  return out;
}

// Body weight log: list of { d: 'YYYY-MM-DD', kg }. One entry per day; saving again the same day replaces it.
export function saveBw(list, day, kg) {
  const v = num(kg); if (v == null || v <= 0 || v > 400) return { bw: list || [], first: false, ok: false };
  const prev = list || [], first = !prev.some(e => e.d === day);
  const bw = prev.filter(e => e.d !== day).concat([{ d: day, kg: Math.round(v * 10) / 10 }]).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-60);
  return { bw, first, ok: true };
}
export function bwBars(list, n = 7) {
  const last = (list || []).slice(-n); if (!last.length) return [];
  const vals = last.map(e => e.kg), mn = Math.min(...vals), mx = Math.max(...vals);
  return last.map(e => ({ ...e, h: mx === mn ? 24 : Math.round(8 + ((e.kg - mn) / (mx - mn)) * 32) }));
}

// ---- Supersets ----
// Pairs are saved per person per day template (Arnold: 'd0'..'d3', Sheet people: the day letter), as [baseA, baseB].
// An exercise done on both sides (R/L rows) counts as one station per side; a round is A1 (all sides), then A2, then rest.
export const baseOf = x => x.meta?.base || splitSide(x.name).base;
export const dayTpl = (weeks, wn, d) => { const D = weeks?.[wn - 1]?.[d]; return D?.letter || D?.tpl || 'd' + d; }; // tpl: a week with its own exercises has its own supersets
export const pairOf = (pairs, b) => (pairs || []).find(p => p.includes(b)) || null;
export function ssGroup(ex, pairs, ci) {
  const p = pairOf(pairs, baseOf(ex[ci])); if (!p) return null;
  const idx = p.flatMap(b => ex.map((x, i) => (baseOf(x) === b && x.kind !== 'check' ? i : -1)).filter(i => i >= 0));
  return p.every(b => idx.some(i => baseOf(ex[i]) === b)) ? idx : null;
}
const openRow = x => !x.skipped && x.rows.some(r => !r.done && !r.skipped);
// After a set of ex[ci] is ticked: where to go and whether the round is over (then rest).
export function ssAfterTick(ex, pairs, ci) {
  const g = ssGroup(ex, pairs, ci); if (!g) return null;
  const pos = g.indexOf(ci);
  for (let k = 1; k <= g.length; k++) {
    const j = g[(pos + k) % g.length];
    if (openRow(ex[j])) return { next: j, endRound: pos + k >= g.length, group: g };
  }
  return { next: null, endRound: true, group: g };
}
// Rest after a ticked set in a superset. meta.restEach (EMOM with rest minutes between the stations): every station has its own rest.
export const ssTickRest = (ex, ss, ci) => (ex[ci].meta?.restEach ? ex[ci].restSel || ex[ci].rest || 0 : ss.endRound ? ssRest(ex, ss.group) : 0);
export const ssRest = (ex, g) => Math.max(...g.map(i => ex[i].restSel || ex[i].rest || 0));
// Set a pair (removes any pair either exercise was in) or remove the pair of b (partner null).
export function setPair(pairs, b, partner) {
  const out = (pairs || []).filter(p => !p.includes(b) && (partner == null || !p.includes(partner)));
  return partner == null ? out : out.concat([[b, partner]]);
}
// Supersets of more than two (tri-set, giant set): add partner to b's group (partner leaves any other group first),
// or start a new group [b, partner]. toggleInGroup removes partner when it is already in b's group.
export function addToGroup(pairs, b, partner) {
  const clean = (pairs || []).map(p => p.filter(x => x !== partner)).filter(p => p.length > 1);
  const mine = clean.find(p => p.includes(b));
  return mine ? clean.map(p => (p === mine ? p.concat(partner) : p)) : clean.concat([[b, partner]]);
}
export function leaveGroup(pairs, b) { return (pairs || []).map(p => p.filter(x => x !== b)).filter(p => p.length > 1); }
export function toggleInGroup(pairs, b, partner) {
  const mine = (pairs || []).find(p => p.includes(b));
  return mine && mine.includes(partner) ? leaveGroup(pairs, partner) : addToGroup(pairs, b, partner);
}
// Own order of the exercises: saved per day template as a list of base names (state ord[tpl]). An exercise that is not
// in the list (new in the program) stays right after the one it follows in the program.
function baseOrder(ex, order) {
  const all = [...new Set(ex.map(baseOf))]; if (!order?.length) return null;
  const out = order.filter((b, k) => all.includes(b) && order.indexOf(b) === k);
  all.forEach((b, k) => { if (!out.includes(b)) out.splice(k ? out.indexOf(all[k - 1]) + 1 : 0, 0, b); });
  return out;
}
// Display order for the exercise list: a superset is shown together where its first exercise is.
export function listOrder(ex, pairs, order) {
  const seen = new Set(), out = [], own = baseOrder(ex, order);
  const idx = own ? own.flatMap(b => ex.map((x, i) => (baseOf(x) === b ? i : -1)).filter(i => i >= 0)) : ex.map((_, i) => i);
  idx.forEach(i => {
    if (seen.has(i)) return;
    const g = ssGroup(ex, pairs, i);
    (g || [i]).forEach(j => { if (!seen.has(j)) { seen.add(j); out.push(j); } });
  });
  return out;
}
// What moves as one: a whole superset, or one exercise with both its sides. Returns lists of indexes into ex.
export function orderBlocks(ex, pairs, order) {
  const out = [];
  listOrder(ex, pairs, order).forEach(i => {
    const last = out[out.length - 1], g = ssGroup(ex, pairs, i);
    if (last && (g ? g.includes(last[0]) : !ssGroup(ex, pairs, last[0]) && baseOf(ex[last[0]]) === baseOf(ex[i]))) last.push(i); else out.push([i]);
  });
  return out;
}
export function moveBlock(ex, pairs, order, from, to) {
  const bl = orderBlocks(ex, pairs, order); if (!bl[from] || to < 0 || to >= bl.length) return order || null;
  bl.splice(to, 0, bl.splice(from, 1)[0]);
  return [...new Set(bl.flat().map(i => baseOf(ex[i])))];
}
