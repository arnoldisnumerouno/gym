// Planned dates: every program day has a date (YYYY-MM-DD).
import { dayKey, dayTpl } from './logic.js';

export const range = n => Array.from({ length: n }, (_, i) => i);
export const allKeys = P => range(P.nWeeks).flatMap(i => range(P.nDays).map(d => dayKey(i + 1, d)));
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const fromIso = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (t, n) => { const d = fromIso(t); d.setDate(d.getDate() + n); return iso(d); };
export const dayDiff = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 86400000);
export const toMonday = t => addDays(t, (8 - fromIso(t).getDay()) % 7); // same day if Monday, else the next Monday
// A plan got more weeks after it was started: each new week goes to the Monday after the week before it (never earlier than this week),
// and the new days get their default supersets. Days that already have a date stay as they are.
export function growPlan(s, P, today) {
  if (!P.ready || !s.sched) return s;
  const miss = allKeys(P).filter(k => !s.sched[k]); if (!miss.length || miss.length === allKeys(P).length) return s;
  const mon = t => addDays(t, -((fromIso(t).getDay() + 6) % 7)), sched = { ...s.sched };
  [...new Set(miss.map(k => +k.split('_')[0]))].forEach(w => {
    const before = range(P.nDays).map(d => sched[dayKey(w - 1, d)]).filter(Boolean).sort().pop();
    let base = before ? addDays(mon(before), 7) : mon(today); if (base < mon(today)) base = mon(today);
    range(P.nDays).forEach(d => { const k = dayKey(w, d); sched[k] = sched[k] || addDays(base, P.offsets[d]); });
  });
  const ss = { ...(s.ss || {}) }; miss.forEach(k => { const [w, d] = k.split('_').map(Number), t = dayTpl(P.weeks, w, d); if (!ss[t] && P.ssDefault?.[t]) ss[t] = structuredClone(P.ssDefault[t]); });
  return { ...s, sched, ss };
}
export function buildSched(P, start) { // P.nDays a week on P.offsets from Monday, next week starts 7 days later
  start = toMonday(start);
  const out = {}; allKeys(P).forEach((k, i) => { const wk = Math.floor(i / P.nDays), d = i % P.nDays; out[k] = addDays(start, wk * 7 + P.offsets[d]); }); return out;
}
