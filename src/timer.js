// Full-screen timer: timed sets (holds in seconds, "as many as you can in a minute") and the rest after them.
import { num } from './logic.js';

export const LEAD = 5; // seconds to get in position before the first timed set
export const LATE = 10000; // the phone was locked or the app closed: never run on through the next sets by itself

// Seconds of set k when the set is done by the clock, 0 when it is not.
export function workSec(x, k) {
  if (!x || !x.rows[k]) return 0;
  if (x.kind === 'sec') { const n = num(x.rows[k].reps); return n >= 3 && n <= 600 ? n : 0; }
  return x.meta?.restEach || x.plan.some(t => /u minuti/i.test(t)) ? 60 : 0;
}
export const countsReps = x => x.kind !== 'sec';
export const nextOpen = x => (!x || x.skipped ? -1 : x.rows.findIndex(r => !r.done && !r.skipped));
export const startWork = (ci, k, sec, at) => ({ ci, k, startAt: at, endAt: at + sec * 1000, dur: sec * 1000 });
// The timed set that comes next on the open exercise, or null.
export function timedNext(wk, cur) {
  const x = wk.ex[cur], k = nextOpen(x), sec = k < 0 ? 0 : workSec(x, k);
  return sec ? { ci: cur, k, sec } : null;
}
// Timed set over (or "Done" tapped early): tick it, then a full-screen rest. In an EMOM the next minute starts by itself,
// and an early "Done" does not move the clock: the rest gets longer instead.
export function finishWork(p, now, tick) {
  const W = p.work; if (!W) return {};
  const x = p.wk.ex[W.ci];
  if (!x || now - W.endAt > 300000) return { work: null }; // app was closed in the middle of a set
  const emom = !!x.meta?.restEach, at = emom ? W.endAt : Math.min(now, W.endAt), out = tick(p, W.ci, W.k, true, at);
  const q = { ...p, ...out }, more = timedNext(q.wk, q.cur);
  return { ...out, work: null, rest: out.rest ? { ...out.rest, dur: Math.max(1000, out.rest.endAt - Math.min(now, at)), full: true, from: { ci: W.ci, k: W.k }, auto: emom && !!more } : null };
}
// Rest over in an EMOM: the next minute starts at the exact end of the rest.
export function autoStart(p, now) {
  const R = p.rest; if (!R?.auto || p.work || now < R.endAt) return {};
  const n = now - R.endAt > LATE ? null : timedNext(p.wk, p.cur);
  return n ? { rest: null, work: startWork(n.ci, n.k, n.sec, R.endAt) } : { rest: { ...R, auto: false } };
}
