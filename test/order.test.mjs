// Own exercise order: blocks, moving, supersets, both sides, exercises new to the program, plan switch keeps it per plan.
import { listOrder, orderBlocks, moveBlock, sheetRows, makeWorkout, baseOf } from '../src/logic.js';
import { PLAN_KEYS } from '../src/plans.js';
import { makePerson } from '../src/programs.js';
const PROGRAM2 = makePerson('arnold', null, 'Ciklus 2').weeks;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const J = JSON.stringify, x = (n, side) => ({ name: n + (side ? ' - ' + side : ''), kind: 'kg', meta: { base: n }, rows: [] });
const ex = [x('A'), x('B', 'LIJEVA'), x('B', 'DESNA'), x('C'), x('D'), x('E')], pairs = [['A', 'D']];
ok(J(listOrder(ex, [], undefined)) === '[0,1,2,3,4,5]', 'no own order: program order');
ok(J(orderBlocks(ex, pairs)) === '[[0,4],[1,2],[3],[5]]', 'blocks: superset and both sides move as one');
const o = moveBlock(ex, pairs, undefined, 0, 2);
ok(J(listOrder(ex, pairs, o)) === '[1,2,3,0,4,5]', 'superset moved down whole');
ok(J(listOrder(ex, [], o)) === '[1,2,3,0,4,5]', 'superset removed later: order stays');
ok(J(listOrder([...ex, x('F')], pairs, o)) === '[1,2,3,0,4,5,6]', 'new exercise comes after its neighbour');
ok(J(listOrder(ex.filter(q => baseOf(q) !== 'C'), pairs, o)) === '[1,2,0,3,4]', 'removed exercise is ignored');
ok(moveBlock(ex, pairs, o, 0, -1) === o && moveBlock(ex, pairs, o, 0, 9) === o, 'no move past the ends');
for (let f = 0; f < 4; f++) for (let t = 0; t < 4; t++) { const l = listOrder(ex, pairs, moveBlock(ex, pairs, o, f, t)); if (new Set(l).size !== 6) ok(false, 'lost an exercise ' + f + '>' + t); }
// every real day: nothing lost, all blocks reversed
for (const [n, W] of [['Ciklus 1', undefined], ['Ciklus 2', PROGRAM2]]) for (let d = 0; d < 4; d++) {
  const w = W ? makeWorkout(1, d, {}, W) : makeWorkout(1, d), R = () => J(W ? sheetRows(w, W) : sheetRows(w)), rows = R(); let q; const bl = orderBlocks(w.ex, []).length;
  for (let i = 0; i < bl; i++) q = moveBlock(w.ex, [], q, bl - 1, i);
  const l = listOrder(w.ex, [], q); ok(l.length === w.ex.length && new Set(l).size === l.length && l[0] !== 0, n + ' Dan ' + (d + 1) + ': reversed, all ' + l.length + ' rows kept');
  ok(R() === rows, n + ' Dan ' + (d + 1) + ': Sheet rows unchanged');
}
ok(PLAN_KEYS.includes('ord'), 'order belongs to the plan');
process.exitCode = fails ? 1 : 0; console.log(fails ? fails + ' FAILED' : 'ORDER TESTS PASS');
