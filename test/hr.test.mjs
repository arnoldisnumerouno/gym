// Croatian: every exercise of every program has a Croatian name, and texts with numbers, dates and plurals come out right.
import fs from 'node:fs';
import { HR_EX, plural } from '../src/hr.js';
import { toHr } from '../src/i18n.js';
import { en, splitSide } from '../src/logic.js';
import { ARNOLD_PLANS, makePerson, SS_RENAMED } from '../src/programs.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
const names = new Set(), add = w => w.forEach(W => W.forEach(D => D.rows.forEach(r => typeof r !== 'string' && names.add(en(splitSide(r[0]).base)))));
Object.values(ARNOLD_PLANS).forEach(p => add(p.weeks)); for (const f of ['jelena', 'aaron']) add(makePerson(f, JSON.parse(fs.readFileSync(new URL(`./${f}-program.json`, import.meta.url)))).weeks);
Object.values(SS_RENAMED).forEach(m => Object.values(m).forEach(n => names.add(en(n))));
const base = n => n.replace(/ (5RM|20RM|-30%|80%|3x10)$/, ''); [...names].forEach(n => ok(HR_EX[base(n)], 'no Croatian name: ' + n));
const eq = (a, b) => ok(toHr(a) === b, a + ' -> ' + toHr(a) + ', expected ' + b);
eq('1 exercise', '1 vježba'); eq('2 exercises', '2 vježbe'); eq('5 exercises', '5 vježbi'); eq('11 weeks', '11 tjedana'); eq('22 sets', '22 serije'); ok(plural(21, 'a', 'b', 'c') === '21 a', 'plural 21');
eq('Friday 1 January', 'petak 1. siječnja'); eq('28 Dec to 3 Jan', '28. pro do 3. sij'); eq('January 2027', 'Siječanj 2027.'); eq('Next · Mon 4.1.', 'Sljedeći · Pon 4.1.'); eq(' done', ' gotovo');
eq('Barbell back squat, left', 'Čučanj sa šipkom, lijeva'); eq('Barbell bench press -30%', 'Bench press -30%'); eq('3 left, 2 right × 15', '3 lijevo, 2 desno × 15'); eq('Easy walk (treadmill, flat) · Cat-Cow', 'Lagana šetnja na traci · Mačka krava'); eq('Goal 8-12 reps', 'Cilj 8-12 pon.');
eq('Barbell back squat skipped. Saved in your history.', 'Čučanj sa šipkom, preskočeno. Ostaje u povijesti.'); eq('85 kg × 5', '85 kg × 5');
console.log(fails ? fails + ' FAIL' : 'ok   ' + names.size + ' exercise names and the text rules'); process.exit(fails ? 1 : 0);
