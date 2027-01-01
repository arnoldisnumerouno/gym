// More plans per person, always exactly one active. The active plan lives in the top level of the saved state (as before);
// paused plans are kept whole in s.plans. History, weights (log), records and body weight are shared by all plans.
import { makePerson } from './programs.js';
import { makeWorkout } from './logic.js';
import { allKeys, addDays, buildSched, toMonday, growPlan } from './sched.js';

export const PLAN_KEYS = ['prog', 'wk', 'wn', 'day', 'done', 'drafts', 'sched', 'ss', 'ord', 'layout', 'offs', 'cur', 'pvWeek'];
export const baseTab = pid => (pid === 'arnold' ? 'Ciklus 1' : 'Program');

export function pausedCopy(s, pid, nowMs) {
  const P = makePerson(pid, s.prog, s.planTab), keys = allKeys(P), snap = {};
  PLAN_KEYS.forEach(k => { if (s[k] !== undefined) snap[k] = s[k]; });
  return { tab: s.planTab || baseTab(pid), title: P.subtitle, week: P.weekName(s.wk?.wn || 1), doneN: keys.filter(k => s.done[k] === true).length, total: keys.length, pausedAt: nowMs, snap };
}

// Open days that are already in the past move to the next Monday (today if Monday), the weeks after it stay a week apart.
export function resched(P, done, sched, today) {
  const open = allKeys(P).filter(k => !done[k]), late = open.some(k => !sched[k] || sched[k] < today);
  if (!open.length || !late) return sched;
  const base = toMonday(today), w0 = Math.min(...open.map(k => +k.split('_')[0])), out = { ...sched };
  open.forEach(k => { const [w, d] = k.split('_').map(Number); out[k] = addDays(base, (w - w0) * 7 + P.offsets[d]); });
  return out;
}

// Pause the active plan and make target.tab active: a paused plan continues where it stopped, a new one (target.prog) starts at week 1.
export function switchPlan(s, pid, target, today, nowMs) {
  if (target.tab === (s.planTab || baseTab(pid))) return {};
  const cur = pausedCopy(s, pid, nowMs), held = (s.plans || []).find(t => t.tab === target.tab);
  if (!held && !target.prog && pid !== 'arnold') return {};
  const clear = Object.fromEntries(PLAN_KEYS.map(k => [k, undefined]));
  const plans = (s.plans || []).filter(t => t.tab !== target.tab && t.tab !== cur.tab).concat(cur);
  const base = { ...clear, plans, planTab: target.tab, rest: null, work: null, view: 'plans' };
  if (held) {
    const P = makePerson(pid, held.snap.prog, target.tab), x = growPlan(held.snap, P, today), gap = nowMs - held.pausedAt;
    // the workout clock does not count the time the plan was paused
    const shift = w => (w?.startedAt ? { ...w, startedAt: w.startedAt + gap, ...(w.finishedAt ? { finishedAt: w.finishedAt + gap } : {}) } : w);
    return { ...base, ...x, wk: shift(x.wk), drafts: Object.fromEntries(Object.entries(x.drafts || {}).map(([k, w]) => [k, shift(w)])), sched: resched(P, x.done, x.sched, today) };
  }
  const P = makePerson(pid, target.prog, target.tab);
  return { ...base, prog: target.prog || undefined, wk: makeWorkout(1, 0, s.log || {}, P.weeks), wn: 1, day: 0, done: {}, drafts: {}, sched: buildSched(P, today), ss: structuredClone(P.ssDefault || {}), layout: P.layout, offs: P.offsets.join(), cur: 0, pvWeek: 1 };
}

// Undo a skipped day, also when its plan is paused now.
export function undoSkipIn(s, ts, pid) {
  const h = s.history.find(x => x.ts === ts), history = s.history.filter(x => x.ts !== ts);
  if (!h) return {};
  const free = done => { const o = { ...done }; if (o[h.key] === 'skip') delete o[h.key]; return o; };
  const tab = h.plan || baseTab(pid);
  if (tab === (s.planTab || baseTab(pid))) return { history, done: free(s.done) };
  return { history, plans: (s.plans || []).map(t => (t.tab === tab ? { ...t, snap: { ...t.snap, done: free(t.snap.done) }, doneN: t.doneN } : t)) };
}
