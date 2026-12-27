// Kruzni trening week 2: data, 80% of the 5RM, EMOM rest minutes, and a phone that already finished week 1.
import { makeWorkout, autoResult, ssAfterTick, ssTickRest, ssGroup, sheetRows, splitSide, dayTpl, baseOf } from '../src/logic.js';
import { ARNOLD_C2 as P, SS_C2 } from '../src/programs.js';
import { growPlan, buildSched } from '../src/sched.js';
import { switchPlan } from '../src/plans.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const W = P.weeks[1], wo = d => makeWorkout(2, d, {}, P.weeks), f = (w, n) => w.ex.find(x => x.name.startsWith(n));
W.forEach((D, i) => { const b = new Set(D.rows.filter(r => typeof r !== 'string').map(r => splitSide(r[0]).base)); ok(b.size <= 10, 'Dan ' + (i + 1) + ': ' + b.size + ' exercises, max 10'); ok(D.tpl === 'w2d' + i && SS_C2[D.tpl], 'own superset groups');
  const w = wo(i); SS_C2[D.tpl].forEach(g => { const idx = ssGroup(w.ex, SS_C2[D.tpl], w.ex.findIndex(x => baseOf(x) === g[0])); ok(idx?.length === g.length && new Set(idx.map(j => w.ex[j].rows.length)).size === 1, 'group works, equal rounds: ' + g.join(' + ')); });
  ok(sheetRows(w, P.weeks).length === D.rows.length, 'sheet rows'); });
const near = (w, rm) => Math.abs(w - rm * 0.8) <= 1.25;
ok(near(+f(wo(0), 'Bench press 80%').rows[0].w, 80) && f(wo(0), 'Bench press 80%').rows.length === 5, 'bench 65 = 80% of 80, 5 sets');
ok(near(+f(wo(3), 'Mrtvo').rows[0].w, 130) && f(wo(3), 'Mrtvo').rows.length === 6, 'deadlift 105 = 80% of 130, 6 sets');
const flow = (d, first) => { const w = wo(d), pr = SS_C2[W[d].tpl]; let c = w.ex.findIndex(x => baseOf(x) === first); const out = []; for (let i = 0; i < 4; i++) { w.ex[c].rows.find(r => !r.done).done = true; const s = ssAfterTick(w.ex, pr, c); out.push(ssTickRest(w.ex, s, c)); c = s.next; } return out.join(); };
ok(flow(0, 'Sklek na koljenima (deficit)') === '60,60,60,60', 'Dan 1 EMOM: a rest minute after every station');
ok(flow(2, 'Triceps ekstenzija (kabel)') === '60,120,60,120', 'Dan 3 EMOM: 1 min, then 2 min');
ok(flow(1, 'Nabacaj (2 girje)') === '0,0,120,0', 'Dan 2: 2 min only after the round');
ok(flow(2, 'Zgibovi s gumom') === '0,210,0,210', 'Dan 3 A: 3-4 min after the round');
ok(flow(3, 'Bench s 2 bucice') === '0,0,180,0', 'Dan 4 circuit');
{ const x = f(wo(0), 'Bench press 80%'), n = k => { x.rows.forEach((r, i) => { r.done = i < k; }); return autoResult(x); }; ok(n(3) === 'NE' && n(4) === 'DA' && n(5) === 'DA' && x.warm, 'bench 4-5 sets: 4 is DA, 3 is NE, has a warm-up set'); }
// his phone on 27.12.2026
const s1 = { sched: { '1_0': '2026-12-21', '1_1': '2026-12-22', '1_2': '2026-12-24', '1_3': '2026-12-27' }, ss: { d0: [['A', 'B']] }, done: { '1_0': true, '1_1': true, '1_2': true, '1_3': true } };
const g = growPlan(s1, P, '2026-12-27');
ok(['2_0', '2_1', '2_2', '2_3'].map(k => g.sched[k]).join() === '2026-12-28,2026-12-29,2026-12-31,2027-01-02', 'week 2: Mon 28.12, Tue 29.12, Thu 31.12, Sat 2.1.');
ok(g.sched['1_3'] === '2026-12-27' && g.ss.d0[0][0] === 'A' && g.ss.w2d3[0].length === 3, 'week 1 and his own groups untouched, week 2 groups added');
ok(growPlan(g, P, '2027-01-05') === g, 'runs once'); ok(growPlan(s1, P, '2027-01-12').sched['2_0'] === '2027-01-11', 'opened late: starts this week');
ok(dayTpl(P.weeks, 1, 0) === 'd0' && dayTpl(P.weeks, 2, 0) === 'w2d0', 'template keys');
const held = switchPlan({ planTab: 'Ciklus 1', wk: { wn: 1 }, done: {}, log: {}, plans: [{ tab: 'Ciklus 2', pausedAt: 0, snap: { ...s1, wk: null, drafts: {} } }] }, 'arnold', { tab: 'Ciklus 2' }, '2026-12-27', 1);
ok(held.sched['2_0'] === '2026-12-28' && held.ss.w2d0, 'paused plan also gets week 2');
process.exit(fails ? 1 : 0);
