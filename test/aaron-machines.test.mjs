// Aaron 2026-12-07: dumbbell exercises renamed to machines; old Sheet video links are dropped, history moves to new names.
import { convertExercise } from '../src/programs.js';
import { RENAMED } from '../src/logic.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const old = 'https://www.youtube.com/results?search_query=incline+dumbbell+press+exercise+form';
const a = convertExercise({ name: 'Incline Machine Chest Press', sets: '2', reps: '15', rest: '90 s', type: 'OK', how: 'x', video: old });
ok(a[0][5].video === '', 'stale dumbbell link dropped');
const b = convertExercise({ name: 'Single-Arm Machine Row', sets: '2', reps: '15 R/L', rest: '60 s', type: 'OK', how: 'x', video: 'https://www.youtube.com/results?search_query=single-arm+machine+row+exercise+form' });
ok(b.length === 2 && b[0][5].video.includes('machine+row'), 'matching link kept, sides split');
const c = convertExercise({ name: 'Cable Triceps Pushdown (rope)', sets: '2', reps: '15', rest: '60 s', type: 'OK', how: 'x', video: 'https://www.youtube.com/results?search_query=cable+triceps+pushdown+rope+exercise+form' });
ok(!!c[0][5].video, 'link with parentheses in the name kept');
ok(a[0][3][0].kind === 'kg' && b[0][3][0].kind === 'kg', 'machines log kg');
ok(RENAMED['Hammer Curl'] === 'Cable Rope Hammer Curl' && RENAMED['Single-Arm Dumbbell Row - RIGHT'] === 'Single-Arm Machine Row - RIGHT', 'history renames');
process.exit(fails ? 1 : 0);
