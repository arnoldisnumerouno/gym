import { useEffect, useMemo, useRef, useState } from 'react';
import { ARNOLD, ARNOLD_PLANS, PEOPLE, makePerson, KEYS, aaronBody, migrateAaron, SS_RENAMED, renamePairs, wTxt, bandOptions, bandParts } from './programs.js';
import { range, allKeys, iso, fromIso, addDays, dayDiff, toMonday, buildSched, growPlan } from './sched.js';
import { switchPlan, baseTab, undoSkipIn } from './plans.js';
import Reorder from './Reorder.jsx';
import { tr, getLang, setLang } from './i18n.js';
import { LEAD, countsReps, startWork, timedNext, nextOpen, finishWork, autoStart } from './timer.js';
import { linkPct, isFollower, isLead, dayKey, makeWorkout, result, sheetRows, sheetText, nextDay, updateLog, fixLastSet, prevText, lastFelt, splitSide, num, fmt, en, ytUrl, saveBw, bwBars, RENAMED, warmShown, baseOf, dayTpl, ssGroup, ssAfterTick, ssRest, ssTickRest, toggleInGroup, leaveGroup, listOrder, orderBlocks, moveBlock, fixDates } from './logic.js';

const RES_NEXT = { DA: 'NE', NE: 'POVECAO', POVECAO: 'DA' };
const RES_LABEL = { DA: 'DA', NE: 'NE', POVECAO: 'POVEĆAO' };
const RES_BADGE = { DA: { background: '#262628', color: '#30D158' }, NE: { background: '#262628', color: '#C7C7CC' }, POVECAO: { background: '#262628', color: '#FF9F0A' } };
const LEVELS = ['Rookie', 'Regular', 'Committed', 'Strong', 'Athlete', 'Beast'];
const RPE_TEXT = { 6: '4 or more reps left. Felt easy.', 7: '3 reps left.', 8: '2 reps left. Hard, solid form.', 9: '1 rep left.', 10: 'Nothing left. Max effort.' };
const FELT_COLOR = { easy: '#30D158', ok: '#F2F2F2', hard: '#FF9F0A' };
const SKIP_REASONS = ['Equipment busy', 'Pain or discomfort', 'No time', "Didn't feel like it", 'Skip without a reason'];
const DAY_SKIP_REASONS = ["Couldn't get to the gym", 'Ill or tired', 'Pain or discomfort', 'No time', 'Skip without a reason'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const EMPTY_WK = { wn: 1, day: 0, ex: [], startedAt: null, note: '' };
const blank = P => ({ v: 1, layout: P.layout, offs: P.offsets.join(), sched: buildSched(P, iso(new Date())), wn: 1, day: 0, wk: P.ready ? makeWorkout(1, 0, {}, P.weeks) : EMPTY_WK, done: {}, drafts: {}, log: {}, history: [], prs: [], bw: [], xp: 0, ss: structuredClone(P.ssDefault || {}), view: 'home', cur: 0, rest: null, settings: { url: '', token: '', sound: 'Beep' } });
// Training weekdays changed (P.offsets): planned dates are rebuilt from the first planned day, done days stay done.
function fixDays(s, P) {
  const offs = P.offsets.join();
  if (s.offs === offs) return s;
  const start = (s.sched || {})[dayKey(1, 0)];
  return { ...s, offs, ...(start ? { sched: buildSched(P, start) } : {}) };
}
// Open days that are off the Mon/Tue/Thu/Sat grid (Jelena's plan started on a Sunday and Day A was moved to Sunday 13.12):
// open days are planned again from the next Monday (today if Monday), first open week there, the rest a week apart. Done days keep their dates. Runs once.
function anchorMonday(s, P) {
  if (s.monday) return s;
  const sched = { ...(s.sched || {}) }, open = allKeys(P).filter(k => !s.done?.[k] && sched[k]);
  const want = d => (1 + P.offsets[d]) % 7, parse = k => k.split('_').map(Number);
  if (!open.some(k => fromIso(sched[k]).getDay() !== want(parse(k)[1]))) return { ...s, monday: 1 };
  const base = toMonday(iso(new Date())), w0 = Math.min(...open.map(k => parse(k)[0]));
  open.forEach(k => { const [w, d] = parse(k); sched[k] = addDays(base, (w - w0) * 7 + P.offsets[d]); });
  return { ...s, sched, monday: 1 };
}
// Jelena 2026-12-13: the first fix put week 2 on Mon 21.12. Her open days go back to week 2 starting Mon 14.12. Runs once.
function jelenaWeek2(s, P) {
  if (P.id !== 'jelena' || s.w2fix) return s;
  const sched = { ...(s.sched || {}) }, open = allKeys(P).filter(k => !s.done?.[k]);
  if (!s.history?.length || !open.length) return { ...s, w2fix: 1 };
  const w0 = Math.min(...open.map(k => +k.split('_')[0]));
  open.forEach(k => { const [w, d] = k.split('_').map(Number); sched[k] = addDays('2026-12-14', (w - w0) * 7 + P.offsets[d]); });
  return { ...s, sched, w2fix: 1 };
}
// Jelena 2026-12-13: week 1 is closed (every day done or skipped), she starts week 2 Day A. Runs once.
function closeWeek1(s, P) {
  if (P.id !== 'jelena' || s.w1closed) return s;
  if (!s.history?.length) return { ...s, w1closed: 1 }; // a new phone starts at week 1 as usual
  const done = { ...s.done }, drafts = { ...s.drafts };
  for (let d = 0; d < P.nDays; d++) { const k = dayKey(1, d); if (!done[k]) done[k] = 'skip'; delete drafts[k]; }
  const move = P.ready && P.weeks?.[1] && s.wk?.wn === 1 && !s.wk.startedAt;
  return { ...s, done, drafts, w1closed: 1, ...(move ? { wk: makeWorkout(2, 0, s.log || {}, P.weeks), wn: 2, day: 0 } : {}) };
}
// Renamed exercises: move saved history and an open workout to the new names, so "last time" stays.
function renameOld(s) {
  Object.entries(RENAMED).forEach(([o, n]) => {
    if (s.log && s.log[o] && !s.log[n]) { s.log[n] = s.log[o]; delete s.log[o]; }
    (s.wk?.ex || []).forEach(x => { if (x.name === o) x.name = n; });
  });
}
// Program changed (exercise added or removed): an open workout or draft gets the new exercise list; exercises already there keep their sets.
function fitProgram(s, P) {
  if (!P.ready || !P.weeks?.length) return s;
  const fit = w => {
    if (!w?.ex?.length || !P.weeks[w.wn - 1]?.[w.day]) return w;
    const want = makeWorkout(w.wn, w.day, s.log || {}, P.weeks);
    // Sheet people: the exercise list comes from the Sheet; only refresh video links (the rule for which Sheet link fits can change).
    if (!P.results) { const vid = new Map(want.ex.map(x => [x.name, x.meta?.video || ''])); return { ...w, ex: w.ex.map(x => (x.meta && vid.has(x.name) && vid.get(x.name) !== (x.meta.video || '') ? { ...x, meta: { ...x.meta, video: vid.get(x.name) } } : x)) }; }
    if (want.ex.map(x => x.name).join('|') === w.ex.map(x => x.name).join('|')) return w;
    const old = new Map(w.ex.map(x => [x.name, x]));
    return { ...w, ex: want.ex.map(x => old.get(x.name) || x), cur: 0 };
  };
  const drafts = {}; Object.entries(s.drafts || {}).forEach(([k, w]) => { drafts[k] = fit(w); });
  return { ...s, wk: fit(s.wk), drafts };
}
function load(P) {
  try {
    const s = JSON.parse(localStorage.getItem(P.key));
    if (s && s.v === 1) { renameOld(s); s.history = fixDates(s.history, iso, shortDate); if (SS_RENAMED[P.id]) { const m = SS_RENAMED[P.id]; s.ss = renamePairs(s.ss, m); if (s.ord) s.ord = Object.fromEntries(Object.entries(s.ord).map(([k, l]) => [k, l.map(b => m[b] || b)])); } const b = blank(P); return growPlan(fixLastSet(fitProgram(jelenaWeek2(anchorMonday(closeWeek1(fixDays(migrateAaron({ ...b, ...s, settings: { ...b.settings, ...s.settings }, prs: s.prs || [], bw: s.bw || [], xp: s.xp || 0, sched: s.sched || b.sched, layout: s.layout, offs: s.offs }, P, buildSched), P), P), P), P), P)), P, iso(new Date())); }
  } catch { /* fresh start */ }
  return blank(P);
}
const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const shortDate = d => DOW[d.getDay()].slice(0, 3) + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.';
const clock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const fmtRest = sec => (sec < 60 ? sec + ' s' : sec % 60 === 0 ? sec / 60 + ' min' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
const mondayOf = d => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };

// ---- schedule: every program day has a date; Move changes dates, not the workout ----
const niceDate = t => { const d = fromIso(t); return DOW[d.getDay()].slice(0, 3) + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.'; };

async function postToSheet(settings, item) {
  if (!settings.url || !settings.token) throw new Error('Sheet sync is not set up (Settings).');
  const body = item.body || { tab: item.plan || ARNOLD.tab, cell: item.cell, rows: item.rows };
  const res = await fetch(settings.url, { method: 'POST', body: JSON.stringify({ token: settings.token, ...body }) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Sheet error');
  return j;
}

const Chev = ({ dir = 'l', size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d={{ l: 'M15 6l-6 6 6 6', r: 'M9 6l6 6-6 6', u: 'M6 15l6-6 6 6', d: 'M6 9l6 6 6-6' }[dir]} /></svg>;
const Tick = ({ size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

const Ic = ({ d, size = 22 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d={d} /></svg>;
const Back = () => <Ic d="M19 12H5M11 6l-6 6 6 6" size={24} />;
const More = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>;
const Play = ({ size = 26 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M8 4l12 8-12 8z" /></svg>;

const sideEn = t => (!t ? '' : /^lijev/i.test(t) ? 'Left' : /^desn/i.test(t) ? 'Right' : t);

// "Pull-up" and the like stay in one piece when a title breaks into two lines.
const Name = ({ children }) => String(tr(children)).split(/(\S+-\S+)/).map((x, i) => (i % 2 ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{x}</span> : x));

// A workout with nothing ticked can be rebuilt from a reloaded program without losing anything.
const touched = w => !!w?.ex?.some(x => (x.rows || []).some(r => r.done) || x.warm?.done || x.skipped);
const loadSaved = pid => { try { return JSON.parse(localStorage.getItem(KEYS[pid])) || {}; } catch { return {}; } };
// Everything of one person, without the Sheet key, packed into the address of the Kilov transfer page. Only the phone and Kilov see what is after #.
async function kilovLink(pid, s) {
  const { url, token, ...settings } = s.settings, lean = t => { const { prog, ...x } = t; return x; }; // eslint-disable-line no-unused-vars
  const data = JSON.stringify({ pid, s: { ...lean(s), planTab: s.planTab || baseTab(pid), settings, sheetPlans: undefined, plans: (s.plans || []).map(t => ({ ...t, snap: lean(t.snap) })), history: s.history.map(({ body, ...h }) => (h.ex || !body?.rows ? h : { ...h, body: { rows: body.rows } })) } }); // workouts before 9.12.2026 only have the text that went to the Sheet
  const bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return 'https://gym.arnoldpismarovic.com/prijenos#' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function fetchProgram(settings, tab) {
  if (!settings.url || !settings.token) throw new Error('Fill in the URL and key first.');
  const res = await fetch(settings.url + (settings.url.includes('?') ? '&' : '?') + 'action=program&token=' + encodeURIComponent(settings.token) + (tab ? '&tab=' + encodeURIComponent(tab) : ''));
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Sheet error');
  // The script from before plans ignores "tab" and always sends tab Program: never save that under another plan's name.
  if (tab && tab !== 'Program' && j.program.tab !== tab) throw new Error('The script in the Sheet is the old one. Update it first.');
  const { plans, ...prog } = j.program;
  return { prog, plans: plans || null };
}

export default function Root() {
  const [pid, setPid] = useState(() => { try { return localStorage.getItem('gym_person') || 'arnold'; } catch { return 'arnold'; } });
  const onSwitch = id => { try { localStorage.setItem('gym_person', id); } catch { /* none */ } setPid(id); };
  return <App key={pid} pid={pid} onSwitch={onSwitch} />;
}

function App({ pid, onSwitch }) {
  const [s, setS] = useState(() => { const v = loadSaved(pid), o = load(makePerson(pid, v.prog || null, v.planTab)); return { ...o, wk: linkPct(o.wk) }; });
  const P = useMemo(() => makePerson(pid, s.prog, s.planTab), [pid, s.prog, s.planTab]);
  const inPlan = h => (h.plan || baseTab(pid)) === P.tab, kgT = (v, bands = P.bands) => wTxt(v, bands);
  const WEEKS = P.weeks, WEEK_NAMES = P.weekNames, SHEET_TAB = P.tab, ALL_KEYS = allKeys(P), DAYS = range(P.nDays), WKS = range(P.nWeeks).map(i => i + 1);
  const keyLabel = k => { const [n, d] = k.split('_').map(Number); return { n, d, name: P.dayName(n, d), week: P.weekName(n) }; };
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState(null);
  const blurOnEnter = ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur(); } };
  const [ui, setUi] = useState({ sheet: null, setMore: 0, effOpen: false, effMode: 'RPE', noteOpen: false, noteDraft: '', copied: null, navN: 0 });
  const beeped = useRef(null), blipped = useRef(null), begun = useRef(null), ac = useRef(null), focusW = useRef(null), syncing = useRef(false);
  const set = patch => setS(p => { const n = { ...p, ...(typeof patch === 'function' ? patch(p) : patch) }; return n.wk === p.wk ? n : { ...n, wk: linkPct(n.wk) }; });
  const say = (text, warm) => setToast({ text, warm, id: Date.now() });
  // A skipped day is done[k] = 'skip': the plan moves on, but it is not a workout (no Sheet, no weights, no streak).
  const isDone = k => s.done[k] === true, isSkip = k => s.done[k] === 'skip';
  const real = s.history.filter(h => !h.skip);
  const skipDay = (k, reason) => {
    if (isDone(k)) { setUi(u => ({ ...u, sheet: null })); return; } // a done workout never turns into a skipped one
    const l = keyLabel(k);
    set(p => {
      const done = { ...p.done, [k]: 'skip' }, drafts = { ...p.drafts }; delete drafts[k];
      const item = { ts: Date.now(), skip: true, plan: P.tab, key: k, name: P.weekName(l.n) + ' · ' + l.name, date: shortDate(new Date()), reason, synced: true, err: '' };
      let extra = {};
      if (p.wk.wn === l.n && p.wk.day === l.d && !p.wk.startedAt) {
        const nx = nextDay(l.n, l.d, done, P.nWeeks, P.nDays), nk = dayKey(nx.wn, nx.d), wk = drafts[nk] || makeWorkout(nx.wn, nx.d, p.log, WEEKS); delete drafts[nk];
        extra = { wk, wn: nx.wn, day: nx.d };
      }
      return { done, drafts, history: [item, ...p.history].slice(0, 300), ...extra };
    });
    setUi(u => ({ ...u, sheet: null })); say(l.name + ' skipped. Undo it in Profile > History.');
  };
  const undoSkip = ts => { const h = s.history.find(x => x.ts === ts); set(p => undoSkipIn(p, ts, pid)); say((!h ? 'Day' : inPlan(h) ? keyLabel(h.key).name : h.name) + ' is back in the plan'); };
  const pastOf = (n, d) => s.history.find(h => !h.skip && inPlan(h) && (h.key === dayKey(n, d) || (!h.key && h.name === P.weekName(n) + ' · ' + P.dayName(n, d))));
  // Reload: save, ask the service worker for a new version and wait until it is active (max 8 s), then reload the page.
  const reloadApp = async () => {
    try { localStorage.setItem(P.key, JSON.stringify(s)); } catch { /* storage full */ }
    setUi(u => ({ ...u, busy: 'app' })); say('Loading the newest version…');
    try { sessionStorage.setItem('gym_reloaded', '1'); } catch { /* private mode */ }
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) { await reg.update(); const sw = reg.installing || reg.waiting; if (sw) await new Promise(r => { sw.addEventListener('statechange', () => { if (sw.state === 'activated') r(); }); setTimeout(r, 8000); }); }
    } catch { /* offline: just reload */ }
    window.location.reload();
  };

  useEffect(() => { try { localStorage.setItem(P.key, JSON.stringify(s)); } catch { /* storage full */ } }, [s]); // eslint-disable-line
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => { try { if (sessionStorage.getItem('gym_reloaded')) { sessionStorage.removeItem('gym_reloaded'); say('App reloaded ✓', true); } } catch { /* private mode */ } }, []); // eslint-disable-line
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2800); return () => clearTimeout(t); }, [toast]);

  const beep = () => {
    try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch { /* none */ }
    if (s.settings.sound === 'Off' || !ac.current) return;
    try { const c = ac.current, t = c.currentTime; [0, 0.25, 0.5].forEach(d => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.25, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.18); o.connect(g).connect(c.destination); o.start(t + d); o.stop(t + d + 0.2); }); } catch { /* audio blocked */ }
  };
  useEffect(() => { if (s.rest && s.rest.endAt && now >= s.rest.endAt && beeped.current !== s.rest.endAt) { beeped.current = s.rest.endAt; beep(); } }); // eslint-disable-line
  const unlockAudio = () => { try { const C = window.AudioContext || window.webkitAudioContext; ac.current = ac.current || new C(); ac.current.resume && ac.current.resume(); } catch { /* none */ } };

  // Full-screen timer: the last 3 seconds tick, then the set is ticked / the next EMOM minute starts.
  const blip = () => { if (s.settings.sound === 'Off' || !ac.current) return; try { const c = ac.current, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.value = 600; g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.14); } catch { /* audio blocked */ } };
  const W = s.work, lead = !!W && now < W.startAt;
  // Full screen or small bar at the bottom: this phone remembers the last choice.
  const [tMin, setTMin] = useState(() => { try { return localStorage.getItem('gym_timer_bar') !== '0'; } catch { return true; } });
  const minimise = v => { setTMin(v); try { localStorage.setItem('gym_timer_bar', v ? '1' : '0'); } catch { /* none */ } };
  const [vidOn, setVidOn] = useState(() => { try { return localStorage.getItem('gym_video') !== '0'; } catch { return true; } });
  const showVid = v => { setVidOn(v); setUi(u => ({ ...u, vidPlay: null })); try { localStorage.setItem('gym_video', v ? '1' : '0'); } catch { /* none */ } };
  // After a ticked set the screen goes to the next set (or to "How did it feel?").
  const follow = useRef(false);
  useEffect(() => { if (!follow.current) return; follow.current = false; const t = setTimeout(() => (document.querySelector('.cur') || document.querySelector('.askfelt'))?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 90); return () => clearTimeout(t); }, [s.wk]); // eslint-disable-line
  const drag = useRef(null), swipe = useRef(null);
  // dir 1: pull the full-screen timer down to the bar; dir -1: pull the bar up (or tap it) to full screen.
  const dragOn = dir => ({
    onPointerDown: ev => { if (ev.target.closest('button,input')) return; drag.current = { y: ev.clientY, d: 0, el: ev.currentTarget.closest('.timer,.timermini') }; try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch { /* none */ } },
    onPointerMove: ev => { const D = drag.current; if (!D) return; D.d = Math.max(0, (ev.clientY - D.y) * dir); D.el.style.animation = 'none'; D.el.style.transform = `translateY(${dir * (dir > 0 ? D.d : Math.min(D.d, 60))}px)`; },
    onPointerUp: () => { const D = drag.current; drag.current = null; if (!D) return; D.el.style.transform = ''; if (dir > 0 ? D.d > 90 : D.d > 25 || D.d < 6) minimise(dir > 0); },
    onPointerCancel: () => { if (drag.current) drag.current.el.style.transform = ''; drag.current = null; },
  });
  useEffect(() => {
    const end = W ? (lead ? W.startAt : W.endAt) : s.rest ? s.rest.endAt : 0, n = Math.ceil((end - now) / 1000), id = end + '_' + n;
    if (end && n >= 1 && n <= 3 && blipped.current !== id) { blipped.current = id; blip(); }
    if (W && !lead && begun.current !== W.startAt) { begun.current = W.startAt; if (now - W.startAt < 1500 && beeped.current !== W.startAt) beep(); }
    if (W && now >= W.endAt) { beep(); follow.current = true; set(p => (p.work?.endAt === W.endAt ? finishWork(p, Date.now(), pickTick) : {})); setUi(u => ({ ...u, sheet: null, effOpen: false, noteOpen: false, navN: u.navN + 1 })); }
    else if (!W && s.rest?.auto && now >= s.rest.endAt) set(p => autoStart(p, Date.now()));
  }); // eslint-disable-line
  const pickTick = (...a) => { const { info, ...out } = tickSet(...a); return out; }; // eslint-disable-line no-unused-vars
  const beginSet = (n, wait) => { unlockAudio(); beeped.current = null; set({ rest: null, work: startWork(n.ci, n.k, n.sec, Date.now() + wait * 1000) }); };
  // The screen stays on while a timer runs. The phone drops the lock when the app is hidden, so ask again when it is back.
  const awake = !!W || (!!s.rest && now < s.rest.endAt + (tMin ? 0 : 300000));
  const [lockOk, setLockOk] = useState(null);
  useEffect(() => {
    if (!awake) return;
    if (!navigator.wakeLock) { setLockOk(false); return; }
    let lock = null, off = false;
    const ask = async () => {
      if (off || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try { const l = await navigator.wakeLock.request('screen'); if (off) { l.release(); return; } lock = l; setLockOk(true); } catch { if (!off) setLockOk(false); }
    };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { off = true; document.removeEventListener('visibilitychange', ask); if (lock) lock.release().catch(() => {}); };
  }, [awake]);

  const syncPending = async () => {
    if (syncing.current) return;
    const st = sRef.current; if (!st.settings.url) return;
    const pending = st.history.filter(h => !h.synced && !h.skip); if (!pending.length) return;
    syncing.current = true;
    for (const h of pending) {
      try { await postToSheet(st.settings, h); set(p => ({ history: p.history.map(x => (x.ts === h.ts ? { ...x, synced: true, err: '' } : x)) })); }
      catch (e) { set(p => ({ history: p.history.map(x => (x.ts === h.ts ? { ...x, err: e.message } : x)) })); }
    }
    syncing.current = false;
  };
  const sRef = useRef(s); sRef.current = s;
  useEffect(() => { syncPending(); const f = () => syncPending(); window.addEventListener('online', f); return () => window.removeEventListener('online', f); }, [s.settings.url]); // eslint-disable-line

  const w = s.wk;
  // Supersets of the open day (same pairs every week for that day).
  const tpl = dayTpl(WEEKS, w.wn, w.day), pairs = (s.ss || {})[tpl] || [];
  // Own order of the exercises, also per day template.
  const order = (s.ord || {})[tpl];
  const setOrder = fn => set(p => { const ord = { ...(p.ord || {}) }, v = fn(ord[tpl], p); if (v) ord[tpl] = v; else delete ord[tpl]; return { ord }; });
  const setPairs = fn => set(p => ({ ss: { ...(p.ss || {}), [tpl]: fn(((p.ss || {})[tpl]) || []) } }));
  // New PRs follow the ticked sets: untick, skip, remove or reset a PR set and the PR goes away (or drops to the next best done set).
  const fixPr = (wk, i) => {
    const x = wk.ex[i]; if (!x || x.kind !== 'kg' || P.bands) return wk; // bands: no kg records, the pull depends on the stretch
    const sd = splitSide(x.name), b = x.prev?.best, label = en(sd.base) + (sd.side ? ' (' + sideEn(sd.side)[0] + ')' : '');
    const m = Math.max(0, ...x.rows.filter(r => r.done).map(r => num(r.w) || 0));
    x.prBest = b != null && m > b ? m : 0;
    const prs = (wk.newPrs || []).filter(q => q.ex !== label).concat(x.prBest ? [{ ex: label, val: x.prBest + ' kg' }] : []);
    return { ...wk, newPrs: prs };
  };
  // One set ticked (or unticked): the new workout, where to go next and the rest that starts at `at`.
  const tickSet = (p, ci, k, will, at) => {
    const ex = p.wk.ex.map(y => structuredClone(y)), x = ex[ci]; x.rows[k].done = will;
    const { newPrs } = fixPr({ ...p.wk, ex }, ci);
    const wk = { ...p.wk, ex, newPrs, startedAt: p.wk.startedAt || (will ? Date.now() : null) };
    const restFor = sec => (sec > 0 ? { endAt: at + sec * 1000, dur: sec * 1000 } : null);
    // Superset: no rest inside a round, go straight to the partner; rest after the round, back to the first open exercise.
    const ss = will && x.kind !== 'check' ? ssAfterTick(ex, (p.ss || {})[dayTpl(WEEKS, p.wk.wn, p.wk.day)] || [], ci) : null;
    if (ss && ss.next != null) { const sec = ssTickRest(ex, ss, ci); return { wk, cur: ss.next, rest: restFor(sec), info: { to: ss.next, sec, end: ss.endRound } }; }
    const restSec = x.restSel || x.rest;
    return { wk, cur: p.cur, rest: will && x.kind !== 'check' && restSec > 0 ? restFor(restSec) : will ? p.rest : null, info: null };
  };
  const setEx = (i, fn) => set(p => ({ wk: fixPr({ ...p.wk, ex: p.wk.ex.map((x, j) => (j === i ? fn(structuredClone(x)) : x)) }, i) }));
  const go = (view, extra = {}) => { set({ view, ...extra }); setUi(u => ({ ...u, sheet: null, effOpen: false, noteOpen: false, reorder: false, navN: u.navN + 1 })); };
  const openDay = (wn, d) => set(p => {
    if (wn === p.wk.wn && d === p.wk.day) return {};
    const drafts = { ...p.drafts, [dayKey(p.wk.wn, p.wk.day)]: p.wk };
    const k = dayKey(wn, d), wk = drafts[k] || makeWorkout(wn, d, p.log, WEEKS); delete drafts[k];
    return { wk, wn, day: d, drafts, cur: 0, rest: null, work: null };
  });

  const exState = e => {
    const dn = e.rows.filter(r => r.done).length, sk = e.rows.filter(r => r.skipped).length;
    if (e.skipped || (sk === e.rows.length && dn === 0)) return ['Skipped', { background: '#262628', color: '#C7C7CC' }];
    if (dn + sk === e.rows.length && dn > 0) return ['Done', { background: '#262628', color: '#30D158' }];
    if (dn + sk > 0) return [dn + '/' + (e.rows.length - sk), { background: '#262628', color: '#FF9F0A' }];
    return ['Not started', { background: '#262628', color: '#A6A6AB' }];
  };
  const askEach = s.settings.askEach ?? !P.results;
  const setFelt = (nm, f) => set(p => ({ wk: { ...p.wk, felt: { ...(p.wk.felt || {}), [nm]: f } } }));
  const pickFelt = (nm, f) => { setFelt(nm, f); setUi(u => ({ ...u, feltEdit: null })); };
  // Answered = locked and marked; only Change opens the choices again.
  const feltBox = (nm, cur) => cur && ui.feltEdit !== nm
    ? <div className="row between feltlocked" style={{ minHeight: 44 }}><span style={{ fontWeight: 700, fontSize: 17, color: FELT_COLOR[cur] }}>✓ {cur}</span><button className="btn btn-g" aria-label={'Change how ' + en(nm) + ' felt'} onClick={() => setUi(u => ({ ...u, feltEdit: nm }))}>Change</button></div>
    : <div className="row" style={{ gap: 8 }}>{['easy', 'ok', 'hard'].map(f => <button key={f} className="chip grow" aria-pressed={cur === f} style={cur === f ? { borderColor: FELT_COLOR[f], background: FELT_COLOR[f], color: '#121212', fontWeight: 700 } : {}} onClick={() => pickFelt(nm, f)}>{cur === f ? '✓ ' : ''}{f}</button>)}</div>;
  // Exercise to ask "How did it feel?" about, or null. In a superset the partner finished earlier without being asked
  // (the app moved on), so it is asked when the whole group is done.
  const feltAsk = ci => {
    const need = x => askEach && x.kind !== 'check' && !x.skipped && x.rows.some(r => r.done) && x.rows.every(r => r.done || r.skipped) && !(w.felt || {})[baseOf(x)] && !x.feltSkip;
    if (!w.ex[ci]) return null;
    const g = ssGroup(w.ex, pairs, ci);
    return need(w.ex[ci]) ? ci : g && g.every(i => finishedEx(w.ex[i])) ? (g.find(i => need(w.ex[i])) ?? null) : null;
  };
  const finishedEx = x => x.skipped || x.rows.every(r => r.done || r.skipped);
  const elapsed = w.startedAt ? (w.finishedAt || now) - w.startedAt : 0;
  const doneEx = w.ex.filter(x => finishedEx(x)).length;
  const progress = doneEx + ' of ' + w.ex.length + ' exercises done';
  const level = Math.floor(s.xp / 500) + 1, xpNext = level * 500;

  // weekly streak: consecutive weeks (Mon-Sun) with at least one saved workout, counting back from this week (or last)
  const streak = (() => {
    const weeks = new Set(real.map(h => mondayOf(new Date(h.ts)).getTime()));
    let m = mondayOf(new Date()), n = 0;
    if (!weeks.has(m.getTime())) m.setDate(m.getDate() - 7);
    while (weeks.has(m.getTime())) { n++; m.setDate(m.getDate() - 7); }
    return n;
  })();

  const TopBar = ({ left, center, right }) => (
    <div className="topbar"><div style={{ justifySelf: 'start' }}>{left}</div><div style={{ textAlign: 'center', minWidth: 0 }}>{center}</div><div style={{ justifySelf: 'end' }}>{right}</div></div>
  );
  const BackBtn = ({ label, onClick }) => <button className="backbtn" onClick={onClick}><Chev />{label}</button>;
  const TABS = [
    ['home', 'Home', <path key="p" d="M3 11l9-7 9 7v9H3z" />],
    ['plans', 'Plans', <g key="p"><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></g>],
    ['library', 'Exercises', <path key="p" d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />],
    ['market', 'Market', <path key="p" d="M4 9l1.5-5h13L20 9M4 9h16v11H4zM4 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3" />],
    ['profile', 'Profile', <g key="p"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></g>],
  ];
  const TAB_OF = { preview: 'plans', planday: 'plans', exDetail: 'library', past: 'profile' };
  const Nav = () => (
    <div className="navbar">
      {TABS.map(([v, label, icon]) => (
        <button key={v} className="navb" style={{ color: (TAB_OF[s.view] || s.view) === v ? '#FFFFFF' : '#A6A6AB' }} onClick={() => { if (v === 'plans') setUi(u => ({ ...u, planOpen: null })); go(v); }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{icon}</svg>{label}
        </button>
      ))}
    </div>
  );
  // program exercise library: one entry per exercise (sides merged)
  const LIB = (() => {
    const m = new Map();
    WEEKS.forEach((W, wi) => W.forEach((D, d) => D.rows.forEach(r => { if (typeof r === 'string') return; const b = splitSide(r[0]).base; if (!m.has(b)) m.set(b, { name: b, how: r[1], days: new Set(), sides: !!splitSide(r[0]).side, plan: [] }); const e = m.get(b), tag = P.dayTag(wi + 1, d); e.days.add(tag); if (!splitSide(r[0]).side || isLead(splitSide(r[0]).side)) e.plan.push({ wk: wi + 1, d: tag, sets: r[3].length, set: typeof r[3][0] === 'object' ? r[3][0].label : r[3][0] }); })));
    return [...m.values()].map(e => ({ ...e, days: [...e.days].sort() }));
  })();
  const planLbl = (n, t) => { const m = String(t).match(/^([\d.]+) kg x (\d+)$/); return m ? n + ' × ' + m[2] + ' @ ' + m[1] + ' kg' : n + ' × ' + t; };

  let screen;
  let merged = null; // bottom bar of the exercise screen, drawn inside the small timer
  const view = P.ready ? s.view : 'profile';
  // Exercises of the open workout as shown: left and right together, a superset as one block.
  const showWk = (view === 'workout' || view === 'exercise') && w.ex.length > 0;
  const blocks = showWk ? orderBlocks(w.ex, pairs, order).map(ix => ({ ix, ss: !!ssGroup(w.ex, pairs, ix[0]), names: [...new Set(ix.map(i => baseOf(w.ex[i])))], sec: w.ex[ix[0]].sec })) : [];
  const units = blocks.flatMap(b => b.names.map(n => ({ n, b, ix: b.ix.filter(i => baseOf(w.ex[i]) === n) })));
  const unitFin = u => u.ix.every(i => finishedEx(w.ex[i]));
  const unitLine = u => { const e0 = w.ex[u.ix[0]]; if (e0.kind === 'check') return e0.plan[0];
    const n = i => w.ex[i].rows.filter(r => !r.skipped).length || w.ex[i].rows.length, what = String(e0.plan[0]).replace(/^[\d.]+ kg x /, '').replace(' reps', ''), kg = e0.kind === 'kg' && e0.rows[0].w !== '' ? ', ' + kgT(e0.rows[0].w) : '';
    return (u.ix.length > 1 ? u.ix.map(i => n(i) + ' ' + sideEn(splitSide(w.ex[i].name).side).toLowerCase()).join(', ') : n(u.ix[0])) + ' × ' + what + kg; };
  const Seg = ({ at }) => <div className="seg" role="img" aria-label={units.filter(unitFin).length + ' of ' + units.length + ' exercises done'}>{units.map((u, i) => <i key={i} className={unitFin(u) ? 'g' : u === at ? 'y' : ''} />)}</div>;
  // ---------------- HOME ----------------
  if (view === 'home') {
    const d0 = new Date(), todayIso = iso(d0), monday = mondayOf(d0), logged = real.map(h => iso(new Date(h.ts)));
    const open = ALL_KEYS.filter(k => !s.done[k]).sort((a, b) => (s.sched[a] < s.sched[b] ? -1 : s.sched[a] > s.sched[b] ? 1 : ALL_KEYS.indexOf(a) - ALL_KEYS.indexOf(b)));
    const curKey = dayKey(w.wn, w.day), nextKey = w.startedAt ? curKey : open[0] || curKey, nk = keyLabel(nextKey), nDate = s.sched[nextKey];
    const isToday = nDate === todayIso, late = nDate < todayIso;
    const planOver = !open.length && !w.startedAt, nDone = ALL_KEYS.filter(isDone).length, nSkip = ALL_KEYS.length - nDone; // no open day left: there is no next workout to show
    // calendar: one week, or the whole month under the arrow; side arrows or a swipe go to the next week / month, a tap on a day shows its workout
    const off = ui.wkOff || 0, mOff = ui.moOff || 0, mon = !!ui.calOpen;
    const first = new Date(d0.getFullYear(), d0.getMonth() + mOff, 1), start = mon ? mondayOf(first) : new Date(monday);
    if (!mon) start.setDate(monday.getDate() + off * 7);
    const nCells = mon ? Math.ceil((((first.getDay() + 6) % 7) + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7) * 7 : 7;
    const allDates = Object.values(s.sched).concat(s.history.map(h => iso(new Date(h.ts)))).concat(todayIso).sort(), lo = allDates[0], hi = allDates[allDates.length - 1];
    const cells = Array.from({ length: nCells }, (_, i) => { const dt = new Date(start); dt.setDate(start.getDate() + i); const t = iso(dt);
      const items = s.history.filter(h => iso(new Date(h.ts)) === t).map(h => ({ hist: h })).concat(open.filter(k => s.sched[k] === t).map(k => ({ key: k })));
      return { t, num: dt.getDate(), out: mon && dt.getMonth() !== first.getMonth(), today: t === todayIso, did: logged.includes(t), planned: items.some(x => x.key), items }; });
    const firstT = mon ? iso(first) : cells[0].t, lastT = mon ? iso(new Date(first.getFullYear(), first.getMonth() + 1, 0)) : cells[6].t, canPrev = firstT > lo, canNext = lastT < hi;
    const short = t => { const d = fromIso(t); return d.getDate() + ' ' + MON[d.getMonth()].slice(0, 3); };
    const step = n => { if (n < 0 ? !canPrev : !canNext) return; setUi(u => ({ ...u, calDay: null, ...(mon ? { moOff: mOff + n } : { wkOff: off + n }) })); };
    const toggleMonth = () => setUi(u => { const th = fromIso(cells[3].t); return { ...u, calDay: null, calOpen: !u.calOpen, ...(mon ? { wkOff: mOff === 0 ? 0 : Math.round(dayDiff(iso(monday), iso(mondayOf(first))) / 7) } : { moOff: off === 0 ? 0 : (th.getFullYear() - d0.getFullYear()) * 12 + th.getMonth() - d0.getMonth() }) }; });
    const picked = cells.find(c => c.t === ui.calDay);
    const openKey = k => { const { n, d } = keyLabel(k); openDay(n, d); go('workout'); };
    const nEx = new Set(WEEKS[nk.n - 1][nk.d].rows.filter(r => typeof r !== 'string').map(r => r[5]?.base || splitSide(r[0]).base)).size;
    const mTag = '.' + (d0.getMonth() + 1) + '.', prsNow = s.prs.filter(r => String(r.when).endsWith(mTag));
    screen = (<>
      <div className="scroll home">
        <div className="muted hello">Hi, {P.name} · {DOW[d0.getDay()] + ' ' + d0.getDate() + ' ' + MON[d0.getMonth()]}</div>
        {planOver ? <div className="hero planover">
          <div className="disp huge">{P.title}</div>
          <div className="herosub" style={{ color: '#30D158', fontWeight: 600 }}>Plan finished ✓</div>
          <div className="herosub">{nDone} of {ALL_KEYS.length} days done{nSkip ? ' · ' + nSkip + ' skipped' : ''}</div>
          <button className="btn btn-p main" onClick={() => { setUi(u => ({ ...u, planOpen: null })); go('plans'); }}>Choose next plan</button>
        </div> : <div className="hero">
          <div className="disp huge">{nk.name}</div>
          <div className="herosub when" style={late && !w.startedAt ? { color: '#FFD600' } : {}}>{w.startedAt ? 'In progress' : isToday ? 'Today' : late ? 'Missed · ' + niceDate(nDate) : 'Next · ' + niceDate(nDate)} · {nk.week} · {WEEK_NAMES[nk.n - 1]}</div>
          <div className="herosub">{nEx} exercises{P.minutes ? ', about ' + String(P.minutes).replace('~', '') + ' min' : ''}</div>
          <button className="btn btn-p main" onClick={() => openKey(nextKey)}>{w.startedAt ? 'Resume workout' : 'Open workout'}</button>
          {!w.startedAt && <div className="pairbtn"><button className="btn" onClick={() => setUi(u => ({ ...u, sheet: 'move', mvKey: nextKey, mvTo: null }))}>Move</button><button className="btn" onClick={() => setUi(u => ({ ...u, sheet: 'skipday', skKey: nextKey }))}>Skip</button></div>}
        </div>}
        <div className="calcard" onPointerDown={ev => { swipe.current = { x: ev.clientX, y: ev.clientY, moved: false }; }}
          onPointerUp={ev => { const S = swipe.current; if (!S) return; const dx = ev.clientX - S.x, dy = ev.clientY - S.y; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) { S.moved = true; step(dx < 0 ? 1 : -1); } }}
          onClickCapture={ev => { if (swipe.current?.moved) { ev.stopPropagation(); ev.preventDefault(); swipe.current = null; } }}>
          <div className="calhead">
            <button className="sqbtn" aria-label={mon ? 'Previous month' : 'Previous week'} disabled={!canPrev} onClick={() => step(-1)}><Chev size={20} /></button>
            <b className="caltitle">{mon ? MON[first.getMonth()] + ' ' + first.getFullYear() : short(cells[0].t) + ' to ' + short(cells[6].t)}</b>
            <button className="sqbtn" aria-label={mon ? 'Next month' : 'Next week'} disabled={!canNext} onClick={() => step(1)}><Chev dir="r" size={20} /></button>
            <button className="sqbtn calmore" aria-label={mon ? 'Show one week' : 'Show the whole month'} aria-expanded={mon} onClick={toggleMonth}><Chev dir={mon ? 'u' : 'd'} size={22} /></button>
          </div>
          <div className="cal7 caldow">{(getLang() === 'hr' ? 'PUSČPSN' : 'MTWTFSS').split('').map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className="cal7">{cells.map(c => <button key={c.t} data-day={c.t} className={'cald' + (c.did ? ' did' : c.today ? ' today' : c.planned ? ' plan' : '') + (c.out ? ' out' : '') + (ui.calDay === c.t ? ' sel' : '')}
            aria-label={niceDate(c.t) + (c.did ? ', done' : c.planned ? ', planned' : '') + (c.today ? ', today' : '')} onClick={() => setUi(u => ({ ...u, calDay: u.calDay === c.t ? null : c.t }))}><i>{c.did ? <Tick /> : c.num}</i></button>)}</div>
          {picked && <div className="calpanel">
            {picked.items.map((it, j) => {
              if (it.hist) return <div key={j} className="calrow"><div className="grow" style={{ minWidth: 0 }}><b>{it.hist.name}</b><div className="muted" style={{ fontSize: 15 }}>{niceDate(picked.t)} · {it.hist.skip ? 'Skipped' : 'Done ✓'}</div></div>
                {!it.hist.skip && <button className="btn" onClick={() => go('past', { pastTs: it.hist.ts, pastBack: 'home' })}>View</button>}</div>;
              const l = keyLabel(it.key);
              return <div key={it.key} className="calrow planrow"><div className="grow" style={{ minWidth: 0 }}><b>{l.name} · {l.week}</b><div className="muted" style={{ fontSize: 15 }}>{niceDate(picked.t)}{picked.t < todayIso ? ' · missed' : ''}</div></div>
                <div className="tribtn"><button className="btn" onClick={() => openKey(it.key)}>Open</button><button className="btn" onClick={() => setUi(u => ({ ...u, sheet: 'move', mvKey: it.key, mvTo: null }))}>Move</button><button className="btn" onClick={() => setUi(u => ({ ...u, sheet: 'skipday', skKey: it.key }))}>Skip</button></div></div>; })}
            {!picked.items.length && <div className="muted" style={{ fontSize: 15 }}>{niceDate(picked.t)} · nothing planned</div>}
          </div>}
        </div>
        {(() => {
          const today = s.bw.find(e => e.d === todayIso), bars = bwBars(s.bw), lastKg = s.bw.length ? s.bw[s.bw.length - 1].kg : null;
          const val = ui.bwIn ?? (today ? String(today.kg) : lastKg != null ? String(lastKg) : '');
          const save = () => { const r = saveBw(s.bw, todayIso, val); if (!r.ok) { say('Enter your weight in kg'); return; } set(p => ({ bw: r.bw, xp: p.xp + (r.first ? 5 : 0) })); setUi(u => ({ ...u, bwIn: null })); say(r.first ? 'Body weight saved · +5 XP' : 'Body weight updated'); };
          return (<div className="bwbox">
            <label htmlFor="bwin" className="flabel">Body weight, kg{today ? <span className="muted"> · logged today</span> : ''}</label>
            <div className="pairbtn"><input id="bwin" className="field left" type="number" inputMode="decimal" step="0.1" placeholder="0.0" value={val} onChange={e => setUi(u => ({ ...u, bwIn: e.target.value }))} /><button className="btn" onClick={save}>Save</button></div>
            {bars.length > 1 && <div className="bwbars">{bars.map(b => <div key={b.d} title={b.d + ' ' + b.kg + ' kg'} style={{ height: b.h }} />)}</div>}
          </div>);
        })()}
        <div className="stats">
          <div className="stat"><b className="num">{streak}</b><span>week streak</span></div>
          <button className="stat" onClick={() => setUi(u => ({ ...u, sheet: 'prs' }))}><b className="num">{prsNow.length}</b><span>records in {MON[d0.getMonth()].slice(0, 3)} <Chev dir="r" size={14} /></span></button>
        </div>
        {s.settings.url && real.some(h => !h.synced && h.err) && <button className="card warnbox" onClick={() => go('profile')}>{(n => n + (n === 1 ? ' workout is' : ' workouts are') + ' saved on this phone but not in the Sheet. Tap to see why.')(real.filter(h => !h.synced && h.err).length)}</button>}
        {!s.settings.url && <button className="card warnbox" onClick={() => go('profile')}>Sheet sync is not set up yet. Tap to open Profile.</button>}
      </div>
      <Nav />
      {ui.sheet === 'prs' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div className="sheettitle">Recent records</div>
        {s.prs.length ? <div>{s.prs.map((r, i) => (<div key={i} className="prrow"><span style={{ fontWeight: 600, minWidth: 0 }}>{r.ex}</span><span style={{ flexShrink: 0 }}><span className="num" style={{ fontSize: 24 }}>{r.val}</span> <span className="muted" style={{ fontSize: 14 }}>{r.when}</span></span></div>))}</div>
          : <div className="muted" style={{ fontSize: 16 }}>Lift more than last time and it shows up here.</div>}
        <button className="btn" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Close</button>
      </div></div>}
      {ui.sheet === 'move' && (() => {
        const k = ui.mvKey, l = keyLabel(k), from = s.sched[k], start = iso(new Date()) < from ? iso(new Date()) : from;
        const opts = Array.from({ length: 8 }, (_, i) => addDays(start, i)).filter(t => t !== from);
        const following = ALL_KEYS.slice(ALL_KEYS.indexOf(k)).filter(x => !s.done[x]);
        const close = () => setUi(u => ({ ...u, sheet: null }));
        const apply = all => { const shift = dayDiff(from, ui.mvTo); set(p => { const sched = { ...p.sched }; (all ? following : [k]).forEach(x => { sched[x] = addDays(sched[x], shift); }); return { sched }; }); close(); say(l.name + ' moved to ' + niceDate(ui.mvTo) + (all ? ', following workouts shifted too' : '')); };
        return <div className="sheetbg" onClick={close}><div className="sheet" onClick={ev => ev.stopPropagation()}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Move {l.name} · {l.week}</div>
          {!ui.mvTo ? <>
            <div className="muted" style={{ fontSize: 15 }}>Now on {niceDate(from)}. Pick a new day:</div>
            <div className="grid4">{opts.map(t => { const taken = ALL_KEYS.find(x => x !== k && !s.done[x] && s.sched[x] === t); return <button key={t} className="chip tall" style={{ padding: 0, fontSize: 14 }} onClick={() => setUi(u => ({ ...u, mvTo: t }))}><span style={{ fontWeight: 700 }}>{niceDate(t).split(' ')[0]}</span><span style={{ fontSize: 13 }}>{niceDate(t).split(' ')[1]}{taken ? ' · ' + keyLabel(taken).name : ''}</span></button>; })}</div>
          </> : <>
            <div style={{ fontSize: 17, color: '#C7C7CC' }}>Move to {niceDate(ui.mvTo)} What should happen to the workouts after it?</div>
            <button className="btn" onClick={() => apply(false)}>Move only this workout</button>
            <button className="btn btn-p" onClick={() => apply(true)}>Move this and all following ({dayDiff(from, ui.mvTo) > 0 ? '+' : ''}{dayDiff(from, ui.mvTo)} {Math.abs(dayDiff(from, ui.mvTo)) === 1 ? 'day' : 'days'})</button>
          </>}
          <button className="btn btn-g" onClick={close}>Cancel</button>
        </div></div>;
      })()}
    </>);
  }
  // ---------------- WORKOUT ----------------
  else if (view === 'workout') {
    const allDone = units.every(unitFin), close = () => setUi(u => ({ ...u, sheet: null })), finish = () => go('summary', { rest: null, wk: { ...w, finishedAt: Date.now() } });
    const contU = units.find(u => !unitFin(u) && u.ix.some(i => w.ex[i].rows.some(r => r.done))) || units.find(u => !unitFin(u)), firstOpen = u => u.ix.find(i => !finishedEx(w.ex[i])) ?? u.ix[0];
    const exRow = u => { const f = unitFin(u), rows = u.ix.flatMap(i => w.ex[i].rows), skipped = f && !rows.some(r => r.done), dn = rows.filter(r => r.done).length, isCur = u === contU && !!w.startedAt;
      return <button key={u.ix.join('_')} className={'exrow li' + (f ? ' fin' : '') + (isCur ? ' curr' : '')} onClick={() => go('exercise', { cur: firstOpen(u) })}>
        <span className="num lino">{f && !skipped ? <Tick size={24} /> : units.indexOf(u) + 1}</span>
        <span className="limid"><span className="clamp2">{en(w.ex[u.ix[0]].swap || u.n)}</span><span className="muted lisub">{unitLine(u)}</span></span>
        {skipped ? <span className="muted listat">Skipped</span> : !f && dn > 0 ? <span className="num licount">{dn}/{rows.filter(r => !r.skipped).length}</span> : null}
      </button>; };
    screen = ui.reorder ? <Reorder key={tpl} custom={!!order}
      items={blocks.map(b => ({ id: b.ix.join('_'), ss: b.ss, sec: b.ix.length > 1 && !b.ss ? 'Left and right' : b.sec, names: b.names.map(n => en(w.ex[b.ix.find(i => baseOf(w.ex[i]) === n)].swap || n)) }))}
      onMove={(from, to) => setOrder((o, p) => moveBlock(p.wk.ex, ((p.ss || {})[tpl]) || [], o, from, to))}
      onReset={() => { setOrder(() => null); say('Order reset'); }} onDone={() => setUi(u => ({ ...u, reorder: false }))} /> : (<>
      <div className="abar"><button className="ibtn backbtn" aria-label="Home" onClick={() => go('home')}><Back /></button><b className="abtitle">{P.dayName(w.wn, w.day)}</b>
        {w.startedAt && !allDone && <button className="btn finishbtn" onClick={finish}>Finish</button>}<button className="ibtn" aria-label="Workout menu" onClick={() => setUi(u => ({ ...u, sheet: 'wkmenu' }))}><More /></button></div>
      <Seg at={w.startedAt ? contU : null} />
      <div className="scroll wklist">
        <div className="wktime"><div className="num bigtime">{mmss(elapsed)}</div>
          <button className="btn reobtnmain" onClick={() => setUi(u => ({ ...u, reorder: true }))}><Ic d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" />Reorder</button></div>
        <div className="muted wkstat" style={{ fontSize: 15 }}>{P.weekName(w.wn)} · {WEEK_NAMES[w.wn - 1]} · {units.filter(unitFin).length} of {units.length} done</div>
        {P.weekNote(w.wn) && <div translate="no" className="muted wknotetxt">{P.weekNote(w.wn)}</div>}
        {order && <div className="muted" style={{ fontSize: 15 }}>Your order.</div>}
        {blocks.map((b, i) => <div key={b.ix.join('_')}>
          {(!i || blocks[i - 1].sec !== b.sec) && b.sec && <h2 className="sechead">{b.sec.split(' - ')[0]}{b.sec.includes(' - ') && <span>{b.sec.split(' - ').slice(1).join(' - ')}</span>}</h2>}
          {b.ss ? <div className="ssbox"><div className="sshead"><span className="ytag">Superset</span><span className="muted">{w.ex[b.ix[0]].meta?.restEach ? 'Rest after each' : 'No rest between'}</span></div>{units.filter(u => u.b === b).map(exRow)}</div> : units.filter(u => u.b === b).map(exRow)}
        </div>)}
      </div>
      <div className="botbar">{!w.startedAt ? <button className="btn btn-p main" onClick={() => { unlockAudio(); set(p => ({ wk: { ...p.wk, startedAt: Date.now() } })); }}>Start workout</button>
        : allDone ? <button className="btn btn-p main finishbtn" onClick={finish}>Finish workout</button> : <button className="btn btn-p main" onClick={() => go('exercise', { cur: firstOpen(contU) })}>Continue</button>}</div>
      {ui.sheet === 'wkmenu' && <div className="sheetbg" onClick={close}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div className="sheethead"><div className="sheettitle">{P.dayName(w.wn, w.day)}</div><button className="sqbtn" aria-label="Close" onClick={close}><Ic d="M6 6l12 12M18 6L6 18" /></button></div>
        <div className="menu"><button onClick={() => setUi(u => ({ ...u, sheet: 'wknote', noteDraft: w.note || '' }))}><Ic d="M4 20h4L19 9l-4-4L4 16v4z" />Workout note{w.note ? <span className="muted">Saved</span> : null}</button>
          <button onClick={() => setUi(u => ({ ...u, sheet: null, reorder: true }))}><Ic d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" />Reorder exercises</button>
          {w.startedAt && <button onClick={() => setUi(u => ({ ...u, sheet: 'restart' }))}><Ic d="M5 12a7 7 0 1 0 2-5M7 3v4h4" />Restart workout</button>}</div>
      </div></div>}
      {ui.sheet === 'restart' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Restart workout?</div>
        <div className="muted" style={{ fontSize: 15 }}>Clears all sets and the timer for this day. Nothing is sent to the Sheet.</div>
        <button className="btn btn-p" onClick={() => { set(p => ({ wk: makeWorkout(p.wk.wn, p.wk.day, p.log, WEEKS), rest: null })); setUi(u => ({ ...u, sheet: null })); say('Workout restarted'); }}>Restart workout</button>
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'wknote' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Workout note</div>
        <textarea className="in" rows="4" autoFocus placeholder="How is it going today?" value={ui.noteDraft} onChange={ev => setUi(u => ({ ...u, noteDraft: ev.target.value }))} style={{ fontSize: 17, lineHeight: 1.4 }} />
        <button className="btn btn-p" onClick={() => { const v = ui.noteDraft.trim(); set(p => ({ wk: { ...p.wk, note: v } })); setUi(u => ({ ...u, sheet: null })); if (v) say('Note saved'); }}>Save note</button>
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
    </>);
  }
  // ---------------- EXERCISE ----------------
  else if (view === 'exercise') {
    const ci = Math.min(s.cur, w.ex.length - 1), e = w.ex[ci], sd = splitSide(e.name);
    const left = e.rows.filter(r => !r.done && !r.skipped).length, isKg = e.kind === 'kg';
    const live = e.rows.length - e.rows.filter(r => r.skipped).length, lastIdx = e.rows.reduce((a, r, k) => r.skipped ? a : k, -1);
    const best = e.prev?.best ?? null;
    const commitW = (k, v, fromRaw) => set(p => {
      const ex = p.wk.ex.map(y => structuredClone(y)), x = ex[ci], from = num(fromRaw), nv = num(v);
      x.rows[k].w = v; x.rows[k].manual = true;
      if (from == null && nv != null) for (let j = k + 1; j < x.rows.length; j++) { const r = x.rows[j]; if (!r.done && !r.skipped && !r.manual && r.w === '') r.w = v; }
      if (from != null && nv != null && from !== nv) for (let j = k + 1; j < x.rows.length; j++) { const r = x.rows[j]; if (!r.done && !r.skipped && !r.manual && num(r.w) != null) r.w = fmt(Math.max(0, num(r.w) + nv - from)); }
      if (x.pair >= 0 && ex[x.pair]) { const R = ex[x.pair]; for (let j = k; j < Math.min(x.rows.length, R.rows.length); j++) if (!R.rows[j].done && !R.rows[j].manual) R.rows[j].w = x.rows[j].w; }
      return { wk: { ...p.wk, ex } };
    });
    // Band picked for a set: following open sets (and the other side) that were not picked by hand get the same band.
    const pickBand = (k, v) => set(p => {
      const ex = p.wk.ex.map(y => structuredClone(y)), x = ex[ci]; x.rows[k].w = String(v); x.rows[k].manual = true;
      x.rows.forEach((q, j) => { if (j > k && !q.done && !q.skipped && !q.manual) q.w = String(v); });
      if (x.pair >= 0 && ex[x.pair]) ex[x.pair].rows.forEach((q, j) => { if (j >= k && !q.done && !q.manual) q.w = x.rows[Math.min(j, x.rows.length - 1)].w; });
      return { wk: { ...p.wk, ex } };
    });
    const toggle = k => {
      const r = e.rows[k];
      if (r.skipped) { say('Set ' + (k + 1) + ' is skipped. Undo it first.'); return; }
      const will = !r.done, wv = num(r.w) || 0; let pr = null;
      if (will) { unlockAudio(); follow.current = true; }
      let jump = null;
      set(p => {
        const before = p.wk.ex[ci].prBest || 0, { info, ...out } = tickSet(p, ci, k, will, Date.now()), after = out.wk.ex[ci].prBest;
        if (will && after > before && after === wv) pr = wv;
        jump = info;
        return out;
      });
      if (jump) setUi(u => ({ ...u, sheet: null, effOpen: false, noteOpen: false, navN: u.navN + 1 }));
      const jmsg = () => { if (!jump) return null; const nsd = splitSide(w.ex[jump.to].name), nm = en(nsd.base) + (nsd.side ? ' ' + sideEn(nsd.side).toLowerCase() : ''); return jump.sec ? (jump.end ? 'Round done · rest ' : 'Rest ') + fmtRest(jump.sec) + ', then ' + nm : 'Superset · now ' + nm; };
      try { will && navigator.vibrate && navigator.vibrate(35); } catch { /* none */ }
      const msg = pr ? 'New personal best: ' + en(sd.base) + ' ' + pr + ' kg' : jmsg() || (will ? '' : 'Set ' + (k + 1) + ' marked as not done');
      if (msg) setTimeout(() => say(msg, !!pr), 0);
    };
    const rs = s.rest, running = rs && rs.endAt > now, over = rs && rs.endAt <= now;
    const restSel = e.restSel || e.rest, presets = [60, 90, 120, 180], isCustom = !!e.restCustom || !presets.includes(restSel);
    const ringOff = rs ? (364.4 * (1 - Math.max(0, Math.min(1, (rs.endAt - now) / (rs.dur || 1))))).toFixed(1) : 0;
    const ord = listOrder(w.ex, pairs, order), opos = ord.indexOf(ci), queue = ord.slice(opos + 1).concat(ord.slice(0, opos)).filter(i => !finishedEx(w.ex[i]));
    const g = ssGroup(w.ex, pairs, ci), gNext = g ? (() => { const pos = g.indexOf(ci); for (let k = 1; k < g.length; k++) { const j = g[(pos + k) % g.length]; if (!finishedEx(w.ex[j])) return j; } return null; })() : null;
    const nIdx = gNext != null ? gNext : queue.length ? queue[0] : null, openHere = finishedEx(e) ? 0 : left;
    // "How did it feel?" is asked in the bottom bar when the exercise is finished, in place of Next, and can be skipped.
    const feltName = e.meta?.base || sd.base, feltCur = (w.felt || {})[feltName] || '';
    const feltDone = askEach && e.kind !== 'check' && !e.skipped && e.rows.some(r => r.done) && e.rows.every(r => r.done || r.skipped);
    const askIdx = feltAsk(ci);
    const closeSheet = () => setUi(u => ({ ...u, sheet: null }));
    const askNow = askIdx != null, ax = askNow ? w.ex[askIdx] : e;
    const vid = e.meta?.video || ytUrl(sd.base), vidId = (String(e.meta?.video || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/) || [])[1];
    const isCheck = e.kind === 'check', fin = finishedEx(e), openK = nextOpen(e), resting = !!s.rest;
    const warmCur = !!e.warm && !e.warm.done && !e.warm.skipped && !e.skipped && !e.rows.some(r => r.done);
    const unit = units.find(u => u.ix.includes(ci)), goName = nIdx == null ? null : w.ex[nIdx];
    const sibs = !g && unit.ix.length > 1 ? unit.ix : null; // left and right of the same exercise
    const finishAll = () => go('summary', { rest: null, wk: { ...w, finishedAt: Date.now() } });
    const nextFull = nIdx == null ? 'Nothing left' : (() => { const q = splitSide(goName.name); return en(goName.swap || q.base) + (q.side ? ', ' + sideEn(q.side).toLowerCase() : ''); })();
    if (fin) merged = { label: nIdx == null ? 'All exercises are done' : nextFull, text: nIdx == null ? 'Finish' : 'Next', on: () => (nIdx == null ? finishAll() : go('exercise', { cur: nIdx })) };
    const goal = k => String(e.plan[Math.min(k, e.plan.length - 1)] || '').replace(/^[\d.]+ kg x /, '');
    const progLine = isCheck ? '' : 'Program ' + e.base + ' × ' + (e.planW ? String(e.rows[0]?.reps ?? '') + ', ' + (e.autoW ?? e.planW) + ' kg' : String(e.plan[0]));
    const lastLine = !isCheck && e.prev ? 'Last time ' + (e.prev.w != null ? kgT(e.prev.w) + ', ' : '') + prevText(e.prev, P.bands ? kgT : undefined) : '';
    const setHint = k => { const r = e.rows[k], a = [];
      if (goal(k) && !isCheck) a.push('Goal ' + goal(k));
      if (k >= e.base) a.push('extra set'); else if (isKg && e.autoFrom && !r.manual) a.push(e.autoPct + '% less'); else if (isKg && k === lastIdx && k >= 1) a.push('last set');
      const pr = e.prev?.reps?.[k], pw = e.prev?.ws?.[k] ?? e.prev?.w; if (pr != null) a.push('last time ' + (isKg && pw != null ? kgT(pw).replace(/ kg$/, '') + ' × ' : '') + pr);
      return a.join(' · '); };
    const wIn = (k, big) => <input aria-label={'Set ' + (k + 1) + ' weight'} className={'field' + (big ? ' big' : '')} inputMode="decimal" enterKeyHint="done" onKeyDown={blurOnEnter} value={e.rows[k].w} placeholder="–"
      onFocus={() => { focusW.current = e.rows[k].w; }}
      onChange={ev => { const v = ev.target.value.replace(',', '.').replace(/[^0-9.]/g, '').slice(0, 6); setEx(ci, x => { x.rows[k].w = v; return x; }); }}
      onBlur={ev => { const v = ev.target.value, from = focusW.current; focusW.current = null; if (from != null && String(from) !== String(v)) commitW(k, v, from); }} />;
    const bandIn = (k, big) => <button className={'field bandbtn' + (big ? ' big' : '')} aria-label={'Set ' + (k + 1) + ' band: ' + (e.rows[k].w ? kgT(e.rows[k].w) : 'not picked')} onClick={() => setUi(u => ({ ...u, sheet: 'band', setMore: k }))}>{e.rows[k].w ? <><span className="banddots">{bandParts(e.rows[k].w, P.bands).map(b => <i key={b.n} style={{ background: b.c }} />)}</span><span>{kgT(e.rows[k].w)}</span></> : 'Pick'}</button>;
    const repIn = (k, big) => <input aria-label={'Set ' + (k + 1) + ' reps'} className={'field' + (big ? ' big' : '')} inputMode="numeric" enterKeyHint="done" onKeyDown={blurOnEnter} value={e.rows[k].reps} placeholder="–" onChange={ev => { const v = ev.target.value.replace(/[^0-9]/g, '').slice(0, 3); setEx(ci, x => { x.rows[k].reps = v; return x; }); }} />;
    const unitR = e.kind === 'sec' ? 'sec' : 'reps', labR = e.kind === 'sec' ? 'Seconds' : 'Reps';
    const pm = (what, minus, plus) => <div className="pairbtn pm"><button className="btn" aria-label={what + ' down'} onClick={minus}>−</button><button className="btn" aria-label={what + ' up'} onClick={plus}>+</button></div>;
    const stepW = (k, d) => { const c = num(e.rows[k].w), v = fmt(Math.max(0, (c || 0) + d)); commitW(k, v, e.rows[k].w); };
    const stepR = (k, d) => setEx(ci, x => { x.rows[k].reps = String(Math.max(0, (num(x.rows[k].reps) || 0) + d)); return x; });
    const tickBtn = (on, label, fn, cls = '') => <button className={'tick' + (on ? ' on' : '') + cls} aria-label={label} onClick={fn}><i>{on && <Tick />}</i></button>;
    // warm-up: same weight and reps fields, it never counts as a set
    const ww = e.warm ? warmShown(e) : '', setWarm = (key, v) => setEx(ci, x => { x.warm[key] = v; if (key === 'w') x.warm.manual = true; return x; });
    const tickWarm = () => { const W = e.warm; if (W.skipped || e.skipped) return; unlockAudio(); set(p => { const ex = p.wk.ex.map(y => structuredClone(y)); ex[ci].warm.done = !W.done; if (!W.done && !W.manual) { ex[ci].warm.w = ww; ex[ci].warm.fz = true; } if (W.done) ex[ci].warm.fz = false; return { wk: { ...p.wk, ex, startedAt: p.wk.startedAt || Date.now() } }; }); };
    const skipWarm = () => setEx(ci, x => { x.warm.skipped = !x.warm.skipped; x.warm.done = false; return x; });
    const warmInW = big => <input aria-label="Warm-up weight" className={'field' + (big ? ' big' : '')} inputMode="decimal" enterKeyHint="done" onKeyDown={blurOnEnter} value={ww} placeholder="–" onChange={ev => setWarm('w', ev.target.value.replace(',', '.').replace(/[^0-9.]/g, '').slice(0, 6))} />;
    const warmInR = big => <input aria-label="Warm-up reps" className={'field' + (big ? ' big' : '')} inputMode="numeric" enterKeyHint="done" onKeyDown={blurOnEnter} value={e.warm.reps} onChange={ev => setWarm('reps', ev.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />;
    const warmRow = () => { const W = e.warm;
      if (warmCur) return <div className="cur setrow warmrow">
        <div className="curhead"><div><b className="ye">Warm-up</b><div className="muted cursub">Does not count as a set</div></div><button className="btn smallbtn" aria-label="Skip warm-up" onClick={skipWarm}>Skip</button>{resting && tickBtn(false, 'Mark warm-up done', tickWarm)}</div>
        <div className="curgrid"><div><div className="flabel">Weight, kg</div>{warmInW(true)}{pm('Warm-up weight', () => setWarm('w', fmt(Math.max(0, (num(ww) || 0) - 2.5))), () => setWarm('w', fmt((num(ww) || 0) + 2.5)))}</div><div><div className="flabel">Reps</div>{warmInR(true)}{pm('Warm-up reps', () => setWarm('reps', String(Math.max(0, (num(W.reps) || 0) - 1))), () => setWarm('reps', String((num(W.reps) || 0) + 1)))}</div></div></div>;
      if (W.skipped) return <div className="r setrow warmrow skippedrow"><span className="num rno">W</span><span className="muted grow">Warm-up skipped</span><button className="btn smallbtn" aria-label="Undo skip warm-up" onClick={skipWarm}>Undo</button></div>;
      return <div className={'r setrow warmrow' + (W.done ? ' d' : '')}><span className="num rno">W</span>{warmInW()}<small>kg</small>{warmInR()}<small className="grow">reps</small>{tickBtn(W.done, W.done ? 'Warm-up done. Tap to undo' : 'Mark warm-up done', tickWarm)}</div>; };
    const noBtn = k => <button className="num rno rnobtn" aria-label={'More actions for set ' + (k + 1)} onClick={() => setUi(u => ({ ...u, sheet: 'setmore', setMore: k }))}>{k + 1}</button>;
    const timed = timedNext(w, ci), setRow = k => { const r = e.rows[k];
      if (r.skipped) return <div key={k} className="r setrow skippedrow">{noBtn(k)}<span className="muted grow">Set {k + 1} skipped</span>{!e.skipped && <button className="btn smallbtn" aria-label={'Undo skip of set ' + (k + 1)} onClick={() => setEx(ci, x => { x.rows[k].skipped = false; delete x.rows[k].exSkip; return x; })}>Undo</button>}</div>;
      const label = r.done ? 'Set ' + (k + 1) + ' done. Tap to undo' : 'Mark set ' + (k + 1) + ' done', rec = r.done && e.prBest > 0 && num(r.w) === e.prBest;
      if (k === openK && !warmCur) { 
        return <div key={k} className="cur setrow">
          <div className="curhead"><div><b className="ye">{isCheck ? 'To do' : 'Set ' + (k + 1) + ' of ' + e.rows.length}</b><div className="muted cursub">{isCheck ? e.plan[0] : setHint(k)}</div></div>
            <button className="sqbtn" aria-label={'More actions for set ' + (k + 1)} onClick={() => setUi(u => ({ ...u, sheet: 'setmore', setMore: k }))}><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></button>
            {resting && tickBtn(false, label, () => toggle(k))}</div>
          {!isCheck && <div className={'curgrid' + (isKg ? '' : ' one')}>
            {isKg && <div><div className="flabel">{P.bands ? 'Band' : 'Weight, kg'}</div>{P.bands ? bandIn(k, true) : <>{wIn(k, true)}{pm('Weight', () => stepW(k, -2.5), () => stepW(k, 2.5))}</>}</div>}
            <div><div className="flabel">{labR}</div>{repIn(k, true)}{!(isKg && P.bands) && pm(labR, () => stepR(k, e.kind === 'sec' ? -5 : -1), () => stepR(k, e.kind === 'sec' ? 5 : 1))}</div></div>}</div>; }
      return <div key={k} className={'r setrow' + (r.done ? ' d' : '')}>{noBtn(k)}
        {isCheck ? <span className="grow" style={{ fontWeight: 600 }}>{e.plan[0]}</span> : <>{isKg && (P.bands ? bandIn(k) : <>{wIn(k)}<small>kg</small></>)}{repIn(k)}{rec ? <span className="grow"><span className="ytag">Record</span></span> : <small className="grow">{unitR}</small>}</>}
        {tickBtn(r.done, label, () => toggle(k))}</div>; };
    const feltB = askNow ? baseOf(ax) : feltName;
    screen = (<>
      <div className="abar"><button className="ibtn backbtn" aria-label="Exercises" onClick={() => go('workout')}><Back /></button><b className="abtitle">{units.indexOf(unit) + 1} of {units.length}</b><span className="num abclock" aria-label="Workout time">{mmss(elapsed)}</span></div>
      <Seg at={unit} />
      <div className={'scroll exscr ' + (ui.navN % 2 ? 'scrA' : 'scrB')} key={'ex' + ci}>
        {vidOn ? <div className="vbox">{vidId && ui.vidPlay === ci ? <iframe title="Exercise video" src={'https://www.youtube-nocookie.com/embed/' + vidId + '?autoplay=1&playsinline=1&rel=0'} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
          : <a className="media" href={vid} target="_blank" rel="noreferrer" onClick={ev => { if (vidId && navigator.onLine !== false) { ev.preventDefault(); setUi(u => ({ ...u, vidPlay: ci })); } }}><span className="playring"><Play /></span><span className="muted">{e.meta?.video && !/results\?/.test(e.meta.video) ? 'Exercise video' : 'Find a video on YouTube'}</span></a>}
          <button className="btn smallbtn vhide" onClick={() => showVid(false)}>Hide <Chev dir="u" size={16} /></button></div>
          : <div className="vrow"><Play size={18} /><b className="grow">Exercise video</b><button className="btn smallbtn" onClick={() => showVid(true)}>Show <Chev dir="d" size={16} /></button></div>}
        {g && !isCheck && <div className="sscard ssbox"><div className="sshead"><span className="ytag">Superset</span><span className="muted">{w.ex[g[0]].meta?.restEach ? 'Rest after each: ' + g.map(j => fmtRest(w.ex[j].restSel || w.ex[j].rest)).join(', ') : (fin && gNext == null ? 'All rounds done' : 'Round ' + (Math.min(...g.filter(j => !finishedEx(w.ex[j])).map(j => nextOpen(w.ex[j]))) + 1) + ' of ' + Math.max(...g.map(j => w.ex[j].rows.filter(r => !r.skipped).length)) + ', then rest ' + fmtRest(ssRest(w.ex, g)))}</span></div>
          <div className="tabs2">{g.map((j, n) => { const x = w.ex[j], xs = splitSide(x.name), xf = finishedEx(x);
            return <button key={j} className={'ssrow' + (j === ci ? ' sson' : '')} aria-pressed={j === ci} onClick={() => j !== ci && go('exercise', { cur: j })}><small>{'ABCDEFGH'[n]}</small><span>{en(x.swap || xs.base)}{xs.side ? ', ' + sideEn(xs.side).toLowerCase() : ''}</span>{xf ? <i className="dk"><Tick size={16} /></i> : <small>{x.rows.filter(r => r.done).length}/{x.rows.filter(r => !r.skipped).length}</small>}</button>; })}</div></div>}
        <div className="exhead"><div className="disp extitle"><Name>{en(e.swap || sd.base)}</Name></div><button className="ibtn" aria-label="Exercise menu" onClick={() => setUi(u => ({ ...u, sheet: 'exmenu' }))}><More /></button></div>
        {sibs ? <div className="tabs2 sidetabs">{sibs.map(j => { const x = w.ex[j], xf = finishedEx(x); return <button key={j} className={'ssrow' + (j === ci ? ' sson' : '')} aria-pressed={j === ci} onClick={() => j !== ci && go('exercise', { cur: j })}><span>{sideEn(splitSide(x.name).side)}</span>{xf ? <i className="dk"><Tick size={16} /></i> : <small>{x.rows.filter(r => r.done).length}/{x.rows.filter(r => !r.skipped).length}</small>}</button>; })}</div> : sd.side && !g ? <div className="sidetag big">{sideEn(sd.side)}</div> : null}
        {e.swap && <div className="warntxt">Swapped from {en(sd.base)}. The result goes to its row in the Sheet.</div>}
        {e.painNote && <div className="warntxt">Last time you skipped this for pain or discomfort.</div>}
        {e.how && <div className="exdesc"><div translate="no" className={ui.descOpen === ci ? '' : 'clamp2'}>{e.how}</div>{e.how.length > 60 && <button className="sqbtn" aria-label={ui.descOpen === ci ? 'Show less' : 'Show the whole description'} aria-expanded={ui.descOpen === ci} onClick={() => setUi(u => ({ ...u, descOpen: u.descOpen === ci ? null : ci }))}><Chev dir={ui.descOpen === ci ? 'u' : 'd'} size={20} /></button>}</div>}
        {e.note && <button className="notebox" onClick={() => setUi(u => ({ ...u, sheet: 'exnote', noteDraft: e.note }))}><Ic d="M4 20h4L19 9l-4-4L4 16v4z" size={18} /><span translate="no">{e.note}</span></button>}
        {!isCheck && <div className="chips"><button className="chipb restchip" aria-label={'Rest between sets ' + clock(restSel * 1000)} onClick={() => setUi(u => ({ ...u, sheet: 'rest' }))}><Ic d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" size={18} />{clock(restSel * 1000)}</button>
          <button className="chipb" onClick={() => setUi(u => ({ ...u, sheet: 'swap', q: '' }))}><Ic d="M4 8h13l-3-3M20 16H7l3 3" size={18} />Swap</button>
          <button className="chipb" onClick={() => setUi(u => ({ ...u, sheet: 'ssPick', ssSel: (pairs.find(p => p.includes(baseOf(e))) || []).filter(b => b !== baseOf(e)) }))}><Ic d="M9 15l6-6M11 6l1.5-1.5a4 4 0 0 1 6 6L17 12M13 18l-1.5 1.5a4 4 0 0 1-6-6L7 12" size={18} />Superset</button></div>}
        {isCheck && <div className="chips"><button className="chipb" onClick={() => setUi(u => ({ ...u, sheet: 'swap', q: '' }))}><Ic d="M4 8h13l-3-3M20 16H7l3 3" size={18} />Swap</button></div>}
        {(progLine || lastLine) && <div className="facts muted">{progLine && <div>{progLine}</div>}{lastLine && <div>{lastLine}</div>}</div>}
        {e.autoFrom ? <div className="autopct">{e.autoPct}% less than {fmt(e.autoFrom)} kg = {e.autoW} kg</div> : null}
        {!isCheck && !fin && (() => { const cw = isKg ? (e.rows.find(r => !r.done && !r.skipped) || e.rows[e.rows.length - 1])?.w : null, lf = lastFelt(e.prev, e.kind, cw);
          return lf ? <div className="felthint muted">Last time{isKg ? ' at ' + kgT(cw) : ''} it felt <b>{lf.f}</b> ({lf.date})</div> : null; })()}
        {e.variant !== null && <div className="varbox"><div className="flabel">Variant</div><div className="tribtn">{['tuck', 'one leg', 'both'].map(v => <button key={v} className={'chip' + (e.variant === v ? ' chip-on' : '')} aria-pressed={e.variant === v} onClick={() => setEx(ci, x => { x.variant = x.variant === v ? '' : v; return x; })}>{v}</button>)}</div></div>}
        <div className="sets">{e.warm && warmRow()}{e.rows.map((_, k) => setRow(k))}</div>
        {!isCheck && !e.skipped && <div className="pairbtn addrow"><button className="btn" onClick={() => setEx(ci, x => { const l = x.rows.filter(r => !r.skipped).slice(-1)[0] || x.rows[x.rows.length - 1]; x.rows.push({ w: l.w, reps: l.reps, done: false, manual: false }); return x; })}>Add set</button>
          {isKg && !P.bands && <button className="btn" onClick={() => { const l = e.rows.filter(r => r.done).slice(-1)[0] || e.rows.filter(r => !r.skipped).slice(-1)[0] || e.rows[e.rows.length - 1], n = (num(l.w) || 0) + 5; setEx(ci, x => { x.rows.push({ w: fmt(n), reps: l.reps, done: false, manual: true }); return x; }); say('Added a set at ' + fmt(n) + ' kg'); }}>+5 kg set</button>}</div>}
        {askNow && <div className="askfelt"><div className="h2">How did it feel?</div>{(g || sibs) && <div className="muted">{en(feltB)}</div>}<div className="tribtn">{['easy', 'ok', 'hard'].map(f => <button key={f} className="btn feltb" onClick={() => pickFelt(feltB, f)}>{f}</button>)}</div></div>}
        {!askNow && feltDone && feltCur && <div className="feltsaved"><div className="h2">How did it feel?</div>{feltBox(feltName, feltCur)}</div>}
      </div>
      {!fin && !resting && !s.work && (warmCur || openK >= 0) && (() => { const r = e.rows[openK], tm = !warmCur && timed;
        const what = warmCur ? ['Warm-up', ww ? ww + ' kg × ' + e.warm.reps : e.warm.reps + ' reps'] : [isCheck ? 'To do' : 'Set ' + (openK + 1) + ' of ' + e.rows.length, isCheck ? e.plan[0] : isKg ? (r.w === '' ? r.reps + ' reps' : kgT(r.w) + ' × ' + r.reps) : r.reps + ' ' + unitR];
        const done = <button className={'btn main tick donebtn' + (tm ? '' : ' btn-p')} aria-label={warmCur ? 'Mark warm-up done' : 'Mark set ' + (openK + 1) + ' done'} onClick={() => (warmCur ? tickWarm() : toggle(openK))}>Done</button>;
        return <div className="botbar donebar">{tm ? <>{done}<button className="btn btn-p main starttimer" onClick={() => beginSet(timed, LEAD)}>Start {fmtRest(timed.sec)}</button></> : <><div className="grow" style={{ minWidth: 0 }}><div className="muted" style={{ fontSize: 15 }}>{what[0]}</div><div className="nextname">{what[1]}</div></div>{done}</>}</div>; })()}
      {fin && !resting && !s.work && <div className="botbar nextbar"><div className="grow" style={{ minWidth: 0 }}><div className="muted" style={{ fontSize: 15 }}>{nIdx == null ? 'All exercises are done' : 'Up next'}</div>{nIdx != null && <div className="nextname">{nextFull}</div>}</div><button className="btn btn-p main nextbtn" onClick={merged.on}>{nIdx == null ? 'Finish workout' : 'Next'}</button></div>}
      {ui.sheet === 'exmenu' && <div className="sheetbg" onClick={closeSheet}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div className="sheethead"><div className="sheettitle">{en(e.swap || sd.base)}</div><button className="sqbtn" aria-label="Close" onClick={closeSheet}><Ic d="M6 6l12 12M18 6L6 18" /></button></div>
        <div className="menu"><button onClick={() => setUi(u => ({ ...u, sheet: 'exnote', noteDraft: e.note || '' }))}><Ic d="M4 20h4L19 9l-4-4L4 16v4z" />Note{e.note ? <span className="muted">Saved</span> : null}</button>
          {!isCheck && <button onClick={() => setUi(u => ({ ...u, sheet: 'effort' }))}><Ic d="M4 18a8 8 0 1 1 16 0M12 18l4-5" />Effort (RPE)<span className="muted">{e.effort ? 'RPE ' + e.effort : 'Not logged'}</span></button>}
          <button onClick={() => setUi(u => ({ ...u, sheet: 'skip' }))}><Ic d="M6 5l8 7-8 7zM18 5v14" />{e.skipped ? 'Undo skip' : 'Skip exercise'}</button>
          {(e.skipped || e.rows.some(r => r.done || r.skipped) || e.warm?.done || e.warm?.skipped) && <button onClick={() => setUi(u => ({ ...u, sheet: 'resetex' }))}><Ic d="M5 12a7 7 0 1 0 2-5M7 3v4h4" />Reset exercise</button>}</div>
      </div></div>}
      {ui.sheet === 'exnote' && <div className="sheetbg" onClick={closeSheet}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <label className="sheettitle" htmlFor="exnote">Note for this exercise</label>
        <textarea id="exnote" className="in" rows="4" autoFocus placeholder="e.g. left shoulder felt tight, use the narrow grip next time" value={ui.noteDraft} onChange={ev => setUi(u => ({ ...u, noteDraft: ev.target.value }))} style={{ fontSize: 17, lineHeight: 1.4 }} />
        <button className="btn btn-p main" onClick={() => { const v = ui.noteDraft.trim(); setEx(ci, x => { x.note = v; return x; }); closeSheet(); if (v) say('Note saved'); }}>Save note</button>
        <button className="btn" onClick={closeSheet}>Cancel</button>
      </div></div>}
      {ui.sheet === 'effort' && <div className="sheetbg" onClick={closeSheet}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div className="sheettitle">Effort on your hardest set</div>
        <div className="row" style={{ gap: 8 }}>{['RPE', 'RIR'].map(m => <button key={m} className={'chip' + (ui.effMode === m ? ' chip-on' : '')} onClick={() => setUi(u => ({ ...u, effMode: m }))}>{m}</button>)}</div>
        <div className="grid5">{[6, 7, 8, 9, 10].map(v => <button key={v} className={'chip' + (e.effort === v ? ' chip-on' : '')} aria-pressed={e.effort === v} style={{ padding: 0, fontSize: 17 }} onClick={() => setEx(ci, x => { x.effort = v; return x; })}>{ui.effMode === 'RPE' ? v : v === 6 ? '4+' : 10 - v}</button>)}</div>
        <div className="muted" style={{ fontSize: 15 }}>{e.effort ? (ui.effMode === 'RPE' ? 'RPE ' + e.effort : 'RIR ' + (10 - e.effort)) + ': ' + RPE_TEXT[e.effort] : ui.effMode === 'RPE' ? 'RPE: how hard your hardest set felt, from 6 (easy) to 10 (max).' : 'RIR: reps in reserve, how many more reps you could have done.'}</div>
        <button className="btn btn-p main" onClick={closeSheet}>Save effort</button>
      </div></div>}
      {ui.sheet === 'rest' && <div className="sheetbg" onClick={closeSheet}><div className="sheet restcard" onClick={ev => ev.stopPropagation()}>
        <div className="sheethead"><div><div className="sheettitle">Rest between sets</div><div className="muted" style={{ fontSize: 15 }}>Program: {fmtRest(e.rest)}</div></div><button className="sqbtn" aria-label="Close" onClick={closeSheet}><Ic d="M6 6l12 12M18 6L6 18" /></button></div>
        <div className="grid5">{presets.map(sec => <button key={sec} className={'chip' + (!isCustom && sec === restSel ? ' chip-on' : '')} style={{ padding: 0 }} onClick={() => setEx(ci, x => { x.restSel = sec; x.restCustom = false; return x; })}>{fmtRest(sec)}</button>)}
          <button className={'chip' + (isCustom ? ' chip-on' : '')} style={{ padding: 0 }} onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = restSel; return x; })}>Other</button></div>
        {isCustom && <div className="custombox"><button className="btn" aria-label="15 seconds less" onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = Math.max(15, restSel - 15); return x; })}>−15 s</button><div className="num" style={{ fontSize: 34 }}>{fmtRest(restSel)}</div><button className="btn" aria-label="15 seconds more" onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = Math.min(600, restSel + 15); return x; })}>+15 s</button></div>}
        <button className="btn btn-p main" onClick={() => { unlockAudio(); set({ rest: { endAt: Date.now() + restSel * 1000, dur: restSel * 1000 } }); closeSheet(); }}>Start {fmtRest(restSel)} rest</button>
      </div></div>}
      {ui.sheet === 'resetex' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Reset {en(e.swap || sd.base)}?</div>
        <div className="muted" style={{ fontSize: 15 }}>Clears the done and skipped sets of this exercise. Weights stay.</div>
        <button className="btn btn-p" onClick={() => { setEx(ci, x => { x.rows.forEach(r => { r.done = false; r.skipped = false; delete r.exSkip; }); x.skipped = false; x.painNote = false; x.res = null; x.feltSkip = false; if (x.warm) { x.warm.done = false; x.warm.skipped = false; } return x; }); set(() => ({ rest: null })); setUi(u => ({ ...u, sheet: null })); say('Exercise reset'); }}>Reset exercise</button>
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'skip' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{e.skipped ? 'Undo skip?' : 'Skip ' + en(sd.base) + '?'}</div>
        {e.skipped ? <button className="btn btn-p" onClick={() => { setEx(ci, x => { x.skipped = false; const any = x.rows.some(r => r.exSkip); x.rows.forEach(r => { if (!any || r.exSkip) r.skipped = false; delete r.exSkip; }); return x; }); setUi(u => ({ ...u, sheet: null })); }}>Undo skip</button>
          : <><div className="muted" style={{ fontSize: 15 }}>Why? It is saved in your history.</div>{SKIP_REASONS.map(label => <button key={label} className="btn" onClick={() => { setEx(ci, x => { x.skipped = true; x.painNote = label === 'Pain or discomfort'; x.rows.forEach(r => { if (!r.done && !r.skipped) { r.skipped = true; r.exSkip = true; } }); return x; }); go('workout'); say(en(sd.base) + ' skipped. Saved in your history.'); }}>{label}</button>)}</>}
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'swap' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Swap {en(e.swap || sd.base)}</div>
        <div className="muted" style={{ fontSize: 15 }}>Equipment busy? Pick another exercise from your program. The result is still written to this row.</div>
        <input className="in" placeholder="Search exercises" value={ui.q || ''} onChange={ev => setUi(u => ({ ...u, q: ev.target.value }))} />
        {e.swap && <button className="btn" onClick={() => { setEx(ci, x => { delete x.swap; return x; }); setUi(u => ({ ...u, sheet: null })); say('Back to ' + en(sd.base)); }}>Back to {en(sd.base)}</button>}
        {LIB.filter(l => l.name !== sd.base && (l.name + ' ' + en(l.name) + ' ' + tr(en(l.name))).toLowerCase().includes((ui.q || '').toLowerCase())).slice(0, 8).map(l => <button key={l.name} className="btn" style={{ textAlign: 'left' }} onClick={() => { setEx(ci, x => { x.swap = l.name; return x; }); setUi(u => ({ ...u, sheet: null })); say('Swapped to ' + en(l.name)); }}>{en(l.name)}</button>)}
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'ssPick' && (() => { const me = baseOf(e), sel = ui.ssSel || [], opts = blocks.flatMap(b => b.names.map(n => ({ n, ix: b.ix.filter(i => baseOf(w.ex[i]) === n) }))).filter(o => o.n !== me && w.ex[o.ix[0]].kind !== 'check').filter((o, i, a) => a.findIndex(q => q.n === o.n) === i);
        const was = (pairs.find(p => p.includes(me)) || []).filter(b => b !== me), diff = was.filter(b => !sel.includes(b)).concat(sel.filter(b => !was.includes(b)));
        const save = () => { if (diff.length) { setPairs(ps => diff.reduce((q, b) => toggleInGroup(q, me, b), ps)); say(sel.length ? 'Superset: ' + [me, ...sel].map(en).join(' + ') : en(me) + ' is no longer in a superset'); } closeSheet(); };
        return <div className="fullpage sspick"><div className="abar"><b className="abtitle first">Superset with</b><button className="sqbtn" aria-label="Close" onClick={closeSheet}><Ic d="M6 6l12 12M18 6L6 18" /></button></div>
          <div className="scroll"><div className="herosub">{en(me)}, plus one or more exercises. No rest between them. Saved for {P.dayTag(w.wn, w.day)} in every week.</div>
            <div>{opts.map(o => { const on = sel.includes(o.n), other = pairs.find(p => p.includes(o.n) && !p.includes(me));
              return <button key={o.n} className="li pickrow" role="checkbox" aria-checked={on} onClick={() => setUi(u => ({ ...u, ssSel: on ? sel.filter(x => x !== o.n) : [...sel, o.n] }))}><span className="limid"><span>{en(o.n)}</span><span className="muted lisub">{other ? 'Now with ' + other.filter(x => x !== o.n).map(en).join(' + ') : unitLine(o)}</span></span><i className={'cbox' + (on ? ' on' : '')}>{on && <Tick size={20} />}</i></button>; })}</div></div>
          <div className="botbar"><button className="btn btn-p main" onClick={save}>{was.length && !sel.length ? 'Remove superset' : 'Save superset'}</button></div></div>; })()}
      {ui.sheet === 'band' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Band for set {ui.setMore + 1}</div>
        <div className="muted" style={{ fontSize: 15 }}>The sets after it get the same band until you change them.</div>
        <div className="col6" style={{ maxHeight: '50vh', overflowY: 'auto' }}>{bandOptions(P.bands).map(o => <button key={o.w} className="btn bandopt" style={num(e.rows[ui.setMore]?.w) === o.w ? { borderColor: '#FFD600' } : {}} onClick={() => { pickBand(ui.setMore, o.w); setUi(u => ({ ...u, sheet: null })); }}><span className="banddots">{o.parts.map(b => <i key={b.n} style={{ background: b.c }} />)}</span><span className="grow" style={{ textAlign: 'left' }}>{o.label}</span><span className="muted" style={{ fontSize: 14 }}>{fmt(o.w)} kg label</span></button>)}</div>
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'setmore' && <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Set {ui.setMore + 1}</div>
        <button className="btn" onClick={() => { const k = ui.setMore, was = e.rows[k]?.skipped; setEx(ci, x => { x.rows[k].skipped = !x.rows[k].skipped; x.rows[k].done = false; return x; }); setUi(u => ({ ...u, sheet: null })); say(was ? 'Set ' + (k + 1) + ' restored' : 'Set ' + (k + 1) + ' skipped. Saved in history.'); }}>{e.rows[ui.setMore]?.skipped ? 'Undo skip' : 'Skip this set'}</button>
        <button className="btn" onClick={() => { const k = ui.setMore; setEx(ci, x => { x.rows.forEach((r2, j) => { if (j > k && !r2.done && !r2.skipped) { r2.w = x.rows[k].w; r2.reps = x.rows[k].reps; } }); return x; }); setUi(u => ({ ...u, sheet: null })); say('Copied to the remaining sets'); }}>Copy to remaining sets</button>
        <button className="btn" onClick={() => { const k = ui.setMore; if (e.rows.length <= 1) { say('An exercise needs at least one set'); return; } setEx(ci, x => { x.rows.splice(k, 1); return x; }); setUi(u => ({ ...u, sheet: null })); say('Set removed'); }}>Remove set</button>
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
    </>);
  }
  // ---------------- SUMMARY ----------------
  else if (view === 'summary') {
    const setsDone = w.ex.reduce((a, x) => a + x.rows.filter(r => r.done).length, 0), newPrs = w.newPrs || [];
    const xpEarned = 50 + setsDone * 2 + (w.note ? 5 : 0) + newPrs.length * 10, cell = WEEKS[w.wn - 1][w.day].cell;
    const save = () => {
      const d = new Date(w.startedAt || Date.now()), snap = w.ex.map(x => ({ n: x.name, k: x.kind, s: x.skipped ? 1 : 0, f: (w.felt || {})[x.meta?.base || splitSide(x.name).base] || '', r: x.rows.map(r => [r.w, r.reps, r.done ? 1 : r.skipped ? 2 : 0]) }));
      const item = { ts: d.getTime(), dated: 1, plan: P.tab, ...(P.bands ? { bands: P.bands } : {}), key: dayKey(w.wn, w.day), ex: snap, name: P.weekName(w.wn) + ' · ' + P.dayName(w.wn, w.day), date: shortDate(d), dur: mmss(elapsed), sets: setsDone, xp: xpEarned, note: w.note, synced: false, err: '',
        ...(P.results ? { cell, rows: sheetRows(w, WEEKS) } : { body: aaronBody(w, P, iso(d)) }) };
      set(p => {
        const done = { ...p.done, [dayKey(w.wn, w.day)]: true }, log = updateLog(p.log, w, shortDate(d)), nx = nextDay(w.wn, w.day, done, P.nWeeks, P.nDays);
        const drafts = { ...p.drafts }; delete drafts[dayKey(w.wn, w.day)];
        const k = dayKey(nx.wn, nx.d), wk = drafts[k] || makeWorkout(nx.wn, nx.d, log, WEEKS); delete drafts[k];
        const prs = newPrs.map(q => ({ ...q, when: shortDate(d) })).concat(p.prs).slice(0, 10);
        return { history: [item, ...p.history].slice(0, 300), done, log, drafts, wk, wn: nx.wn, day: nx.d, prs, xp: p.xp + xpEarned, view: 'home', cur: 0, rest: null };
      });
      say('Saved · +' + xpEarned + ' XP · writing to your Sheet…', true);
      postToSheet(s.settings, item)
        .then(() => { set(p => ({ history: p.history.map(h => (h.ts === item.ts ? { ...h, synced: true, err: '' } : h)) })); say('Written to your Google Sheet ✓', true); })
        .catch(er => { set(p => ({ history: p.history.map(h => (h.ts === item.ts ? { ...h, err: er.message } : h)) })); say('Not written to the Sheet: ' + er.message); });
    };
    const tonnes = P.bands ? 0 : w.ex.reduce((a, x) => a + (x.kind === 'kg' ? x.rows.filter(r => r.done).reduce((q, r) => q + (num(r.w) || 0) * (num(r.reps) || 0), 0) : 0), 0) / 1000;
    const label = x => { const sd = splitSide(x.name); return en(x.swap || sd.base) + (sd.side ? ' (' + sideEn(sd.side)[0] + ')' : ''); };
    const missed = x => (P.results ? result({ ...x, res: null }) === 'NE' : x.rows.some(r => !r.done)), bad = w.ex.map((x, i) => i).filter(i => missed(w.ex[i])), good = w.ex.map((x, i) => i).filter(i => !missed(w.ex[i]));
    const sub = x => (x.skipped ? 'Skipped' : x.rows.every(r => !r.done && !r.skipped) ? 'Never opened' : x.rows.filter(r => r.done).length + ' of ' + x.rows.length + ' sets');
    const resRow = i => { const x = w.ex[i], r = P.results ? result(x) : null, fin = x.rows.filter(q => q.done).slice(-1)[0];
      return <div key={i} className="resrow"><div style={{ minWidth: 0 }}><b>{label(x)}</b><div className="muted" style={{ fontSize: 15 }}>{sub(x)}{fin && x.kind === 'kg' && fin.w !== '' ? ' · ' + kgT(fin.w) : ''}</div></div>
        {P.results && <button className="btn resbtn" aria-label={'Result ' + RES_LABEL[r] + '. Tap to change'} onClick={() => setEx(i, y => { y.res = RES_NEXT[r]; return y; })}>{RES_LABEL[r]}</button>}</div>; };
    screen = (<>
      <div className="scroll sumscr">
        <div className="muted rise" style={{ paddingTop: 12 }}>Workout complete · {P.weekName(w.wn)} · +{xpEarned} XP</div>
        <div className="disp huge rise">{P.dayName(w.wn, w.day)}</div>
        <div className="stats rise2">{[[mmss(elapsed), 'duration'], [setsDone, 'sets done'], tonnes > 0 ? [tonnes.toFixed(1), 'tonnes'] : [newPrs.length, 'new records']].map(([v, l]) => <div key={l} className="stat"><b className="num">{v}</b><span>{l}</span></div>)}</div>
        {newPrs.length > 0 && <>{Array.from({ length: 18 }, (_, k) => <div key={k} className="confetti" style={{ left: ((k * 53) % 100) + '%', background: ['#FF2B4A', '#FFD600', '#30D158', '#FFFFFF'][k % 4], animationDelay: ((k * 7) % 10) / 10 + 's' }} />)}
          <div className="prcard popin"><span>New personal best</span>{newPrs.map(q => <div key={q.ex} className="prline"><b>{q.ex}</b><b className="num">{q.val}</b></div>)}</div></>}
        {bad.length > 0 && <div className="rise3"><div className="h2">Not as planned</div>{P.results && <div className="muted" style={{ fontSize: 15 }}>Saved as NE. Tap a result to change it.</div>}{bad.map(resRow)}</div>}
        {good.length > 0 && <div className="rise3"><button className="btn wide between row sumall" aria-expanded={!!ui.sumAll} onClick={() => setUi(u => ({ ...u, sumAll: !u.sumAll }))}><span>{bad.length ? 'The other ' + good.length + ' are done' : 'Everything done as planned ✓'}</span><Chev dir={ui.sumAll ? 'u' : 'd'} size={20} /></button>{ui.sumAll && good.map(resRow)}</div>}
        {!P.results && (() => { const names = [...new Set(w.ex.filter(x => x.kind !== 'check').map(x => x.meta?.base || splitSide(x.name).base))], felt = w.felt || {};
          return <div className="rise3 col8"><div className="h2">How did it feel?</div>
            {names.map(nm => <div key={nm} className="col8 feltline"><b>{en(nm)}</b>{feltBox(nm, felt[nm])}</div>)}</div>; })()}
        <div><label className="h2" htmlFor="wknote">Workout note</label>
          <textarea id="wknote" className="in" rows="3" placeholder="How did it go?" onFocus={ev => { const el = ev.target; setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }} value={w.note} onChange={ev => set(p => ({ wk: { ...p.wk, note: ev.target.value } }))} /></div>
        <div className="col8"><div className="h2">Google Sheet</div>
          {!P.results ? <div className="muted" style={{ fontSize: 15 }}>{s.settings.url ? <>Save writes this session to tabs <b>Program</b> and <b>Log</b>. Every row is checked by exercise name first.</> : <>Sheet sync is not set up (Profile).</>}</div> : <>
          <div className="muted" style={{ fontSize: 15 }}>{s.settings.url ? <>Save writes this day to tab <b>{SHEET_TAB}</b> from cell <b>{cell}</b>. Every row is checked by exercise name first.</> : <>Sheet sync is not set up. Copy and paste into tab <b>{SHEET_TAB}</b>, cell <b>{cell}</b>.</>}</div>
          <button className="btn" onClick={() => { const t = sheetText(w, WEEKS); navigator.clipboard?.writeText(t).then(() => say('Copied. Paste it in ' + SHEET_TAB + ', cell ' + cell), () => setUi(u => ({ ...u, copied: t }))); }}>Copy results</button>
          {ui.copied && <><label className="flabel" htmlFor="exptxt">Copy didn't work here. Select this text and copy it</label><textarea id="exptxt" className="in" rows="4" readOnly value={ui.copied} style={{ fontSize: 14 }} /></>}
          </>}
        </div>
        <button className="btn" onClick={() => go('workout', { wk: { ...w, finishedAt: null } })}>Back to workout</button>
      </div>
      <div className="botbar"><button className="btn btn-p main" onClick={save}>Save and close</button></div>
    </>);
  }
  // ---------------- PLANS ----------------
  else if (view === 'plans') {
    const nameOf = t => (pid === 'arnold' && ARNOLD_PLANS[t.tab] ? ARNOLD_PLANS[t.tab].subtitle : t.title), paused = (s.plans || []).map(t => ({ ...t, title: nameOf(t) })), fresh = (pid === 'arnold' ? Object.values(ARNOLD_PLANS).map(x => ({ tab: x.tab, title: x.subtitle })) : s.sheetPlans || []).filter(t => t.tab !== P.tab && !paused.some(q => q.tab === t.tab));
    const look = () => { setUi(u => ({ ...u, busy: 'plans' })); fetchProgram(s.settings, P.tab).finally(() => setUi(u => ({ ...u, busy: null }))).then(({ plans }) => { if (!plans) { say('The script in the Sheet is the old one. Update it first.'); return; } set({ sheetPlans: plans }); const n = plans.filter(t => t.tab !== P.tab && !paused.some(q => q.tab === t.tab)).length; say(n ? n + (n === 1 ? ' new plan found' : ' new plans found') : 'No new plans in the Sheet'); }, er => say('Not loaded: ' + er.message)); };
    const change = async t => {
      const held = paused.some(q => q.tab === t.tab); let prog = null;
      if (!held && pid !== 'arnold') { setUi(u => ({ ...u, busy: 'switch' })); try { prog = (await fetchProgram(s.settings, t.tab)).prog; if (!prog.weeks?.length) throw new Error('No weeks in tab ' + t.tab); } catch (er) { setUi(u => ({ ...u, busy: null })); say('Not started: ' + er.message); return; } }
      const old = P.subtitle;
      set(p => switchPlan(p, pid, { tab: t.tab, prog }, iso(new Date()), Date.now()));
      setUi(u => ({ ...u, busy: null, sheet: null, wkOff: 0 })); say(t.title + (held ? ' is active again. ' : ' started. ') + old + ' is paused.', true);
    };
    const daysDone = ALL_KEYS.filter(isDone).length, daysSkip = ALL_KEYS.filter(isSkip).length;
    const planSheet = (<>
        {ui.sheet === 'plan' && ui.planTo && (() => { const t = ui.planTo, held = paused.some(q => q.tab === t.tab), busy = ui.busy === 'switch', close = () => !busy && setUi(u => ({ ...u, sheet: null }));
          return <div className="sheetbg" onClick={close}><div className="sheet" onClick={ev => ev.stopPropagation()}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>Pause {P.subtitle} and {held ? 'resume' : 'start'} {t.title}?</div>
            <div className="muted" style={{ fontSize: 15 }}>One plan is active at a time. The paused plan keeps its done days, open workout and weights, and you can resume it here.</div>
            <button className="btn btn-p" disabled={busy} onClick={() => change(t)}>{busy ? 'Loading from Sheet…' : held ? 'Pause and resume' : 'Pause and start'}</button>
            <button className="btn btn-g" disabled={busy} onClick={close}>Cancel</button>
          </div></div>; })()}
    </>);
    // Gallery of plans (like a plan store): one card per plan with its name and the useful facts; tap opens the plan.
    const order = pid === 'arnold' ? Object.keys(ARNOLD_PLANS) : null;
    const infoOf = t => { const Q = t.tab === P.tab ? P : t.snap ? makePerson(pid, t.snap.prog, t.tab) : pid === 'arnold' ? ARNOLD_PLANS[t.tab] : null;
      const total = Q ? allKeys(Q).length : 0, done = t.tab === P.tab ? daysDone : t.doneN || 0;
      return { Q, total, done, state: t.tab === P.tab ? 'active' : t.snap ? 'paused' : 'new' }; };
    const all = [{ tab: P.tab, title: nameOf({ tab: P.tab, title: P.subtitle }) }, ...paused, ...fresh]
      .map((t, i) => ({ ...t, n: order ? order.indexOf(t.tab) + 1 : i + 1 })).sort((a, b) => a.n - b.n);
    const short = t => String(t.title).replace(/^Plan \d+ · /, '');
    const facts = (t, f) => { const q = f.Q; return q ? q.nWeeks + (q.nWeeks === 1 ? ' week' : ' weeks') + ' · ' + q.nDays + ' days/week · ' + q.minutes + ' min' : 'From the Sheet'; };
    const stColor = f => (f.state === 'active' ? '#30D158' : f.state === 'paused' ? '#FF9F0A' : '#A6A6AB');
    const Pill = ({ f }) => <span className="pill planpill" style={{ color: stColor(f) }}>{f.state === 'active' ? 'Active' : f.state === 'paused' ? 'Paused' : 'Not started'}</span>;
    const Head = ({ t, f, big }) => <div className="col" style={{ gap: 4 }}><div className="row between"><div className="muted eyebrow">Plan {t.n}</div><Pill f={f} /></div><div className="disp" style={{ fontSize: big ? 44 : 32 }}>{short(t)}</div></div>;
    const openT = all.find(t => t.tab === ui.planOpen);
    if (!openT) {
      screen = (<>
        <div className="scroll">
          <div className="disp" style={{ fontSize: 34, paddingTop: 4 }}>Plans</div>
          <div className="col" style={{ gap: 12 }}>{all.map(t => { const f = infoOf(t); return (
            <button key={t.tab} className={'card plangal' + (f.state === 'active' ? ' planon' : '')} onClick={() => setUi(u => ({ ...u, planOpen: t.tab }))}>
              <Head t={t} f={f} />
              <div className="muted" style={{ fontSize: 15 }}>{facts(t, f)}</div>
              {f.Q?.focus && <div style={{ fontSize: 15, color: '#C7C7CC' }}>{f.Q.focus}</div>}
              {f.total > 0 && <div className="row" style={{ gap: 12, alignItems: 'center', marginTop: 4 }}><div className="bar grow" style={{ height: 6 }}><div style={{ height: 6, width: Math.round((f.done / f.total) * 100) + '%' }} /></div><div className="muted num" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{f.done}/{f.total} days</div></div>}
            </button>); })}</div>
          {pid !== 'arnold' && s.settings.url && <button className="btn" disabled={ui.busy === 'plans'} onClick={look}>{ui.busy === 'plans' ? 'Looking in the Sheet…' : 'Look for new plans'}</button>}
        </div>
        <Nav />
      </>);
    } else if (openT.tab !== P.tab) {
      const f = infoOf(openT), q = f.Q, held = f.state === 'paused';
      screen = (<>
        <TopBar left={<BackBtn label="Plans" onClick={() => setUi(u => ({ ...u, planOpen: null }))} />} center={<div className="toptitle">Plan {openT.n}</div>} right={<span />} />
        <div className="scroll">
          <div className="card col6"><Head t={openT} f={f} big /><div className="muted" style={{ fontSize: 15 }}>{facts(openT, f)}</div>{q?.focus && <div style={{ fontSize: 15, color: '#C7C7CC' }}>{q.focus}</div>}{f.total > 0 && <div className="muted" style={{ fontSize: 14 }}>{f.done} of {f.total} days done</div>}</div>
          <button className="btn btn-p" onClick={() => { setToast(null); setUi(u => ({ ...u, sheet: 'plan', planTo: openT })); }}>{held ? 'Resume this plan' : 'Start this plan'}</button>
          {q?.weeks?.[0] && <><div className="lbl" style={{ marginTop: 12 }}>{q.weekName(1)}</div>
          {q.weeks[0].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)); return (
            <button key={d} className="card col6" style={{ padding: '12px 12px', cursor: 'pointer' }} onClick={() => go('planday', { pd: { tab: openT.tab, n: 1, d, back: 'plans' } })}><div className="row between"><div style={{ fontWeight: 600 }}>{q.dayName(1, d)}</div><div className="muted row" style={{ fontSize: 14, gap: 4 }}>{ex.length} exercises<Chev dir="r" size={16} /></div></div>
              <div className="muted" style={{ fontSize: 14 }}>{ex.map(r => en(splitSide(r[0]).base)).join(' · ')}</div></button>); })}</>}
        </div>
        <Nav />
        {planSheet}
      </>);
    } else {
    screen = (<>
      <TopBar left={<BackBtn label="Plans" onClick={() => setUi(u => ({ ...u, planOpen: null }))} />} center={<div className="toptitle">Plan {openT.n}</div>} right={<span />} />
      <div className="scroll">
        <button className="card col6" style={{ borderColor: '#6B6B70', cursor: 'pointer' }} onClick={() => go('preview', { pvWeek: w.wn })}>
          <div className="lbl" style={{ color: '#30D158' }}>Active program</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{P.subtitle}</div>
          <div className="muted" style={{ fontSize: 15 }}>{P.nWeeks} {P.nWeeks === 1 ? 'week' : 'weeks'} · {P.nDays} days a week · now {P.weekName(w.wn)} · {daysDone} of {ALL_KEYS.length} days done{daysSkip ? ' · ' + daysSkip + ' skipped' : ''}</div>
          <div className="bar"><div style={{ width: Math.round(((daysDone + daysSkip) / ALL_KEYS.length) * 100) + '%' }} /></div>
        </button>
        <div className="lbl" style={{ marginTop: 12 }}>{P.weekName(w.wn)} · days</div>
        {WEEKS[w.wn - 1].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)), k = dayKey(w.wn, d); return (
          <button key={d} className="card row between" style={{ padding: '12px 12px', cursor: 'pointer', gap: 8 }} onClick={() => go('planday', { pd: { tab: P.tab, n: w.wn, d, back: 'plans' } })}>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{P.dayName(w.wn, d)}{isDone(k) ? ' ✓' : isSkip(k) ? ' · skipped' : ''}</div><div className="muted ellip" style={{ fontSize: 14 }}>{ex.map(r => en(splitSide(r[0]).base)).join(' · ')}</div></div>
            <span style={{ flexShrink: 0, display: 'flex', color: '#A6A6AB' }}><Chev dir="r" size={20} /></span></button>); })}
        <div className="lbl" style={{ marginTop: 12 }}>Weeks</div>
        {WEEK_NAMES.map((nm, i) => { const n = i + 1, dn = DAYS.filter(d => isDone(dayKey(n, d))).length, sk = DAYS.filter(d => isSkip(dayKey(n, d))).length, all = dn + sk === P.nDays; return (
          <button key={n} className="card row between" style={{ padding: '12px 12px', cursor: 'pointer' }} onClick={() => go('preview', { pvWeek: n })}>
            <div><div style={{ fontWeight: 600 }}>{P.weekName(n)} · {nm}</div><div className="muted" style={{ fontSize: 14 }}>{dn} of {P.nDays} days done{sk ? ' · ' + sk + ' skipped' : ''}</div></div>
            <span className="pill" style={all ? { background: '#262628', color: '#30D158' } : n === w.wn ? { background: '#262628', color: '#FF9F0A' } : { background: '#262628', color: '#A6A6AB' }}>{all ? 'Done' : n === w.wn ? 'Current' : 'Planned'}</span>
          </button>); })}
        {P.id === 'arnold' && P.tab === 'Ciklus 1' && <><div className="lbl" style={{ marginTop: 12 }}>Finished</div>
        <div className="card row between" style={{ padding: '12px 12px' }}><div><div style={{ fontWeight: 600 }}>Tjedan 0 · Testiranje</div><div className="muted" style={{ fontSize: 14 }}>Test week · results in the Sheet</div></div><span className="pill" style={{ background: '#262628', color: '#30D158' }}>Done</span></div></>}
      </div>
      <Nav />
      {planSheet}
    </>);
    }
  }
  // ---------------- ONE DAY OF A PLAN (any plan, read only; the active plan can open it) ----------------
  else if (view === 'planday' && s.pd) {
    const { tab, n, d, back } = s.pd, held = (s.plans || []).find(t => t.tab === tab);
    const Q = tab === P.tab ? P : held ? makePerson(pid, held.snap.prog, tab) : pid === 'arnold' ? ARNOLD_PLANS[tab] : null;
    const D = Q?.weeks?.[n - 1]?.[d], active = tab === P.tab, k = dayKey(n, d), past = active && isDone(k) && pastOf(n, d);
    screen = (<>
      <TopBar left={<BackBtn label={back === 'preview' ? 'Weeks' : 'Plan'} onClick={() => go(back === 'preview' ? 'preview' : 'plans', back === 'preview' ? { pvWeek: n } : {})} />} center={<div style={{ fontSize: 17, fontWeight: 700 }}>{Q ? Q.dayName(n, d) : ''}</div>} right={<span />} />
      <div className="scroll">
        <div><div className="muted eyebrow">{Q?.subtitle} · {Q?.weekName(n)}</div><div className="disp" style={{ fontSize: 40 }}>{Q?.dayName(n, d)}</div></div>
        {D ? D.rows.map((r, i) => { if (typeof r === 'string') { return <div key={i} className="lbl" style={{ marginTop: 12 }}>{r}</div>; }
          const sd = splitSide(r[0]); if (isFollower(sd.side)) return null;
          const sets = r[3], first = typeof sets[0] === 'object' ? sets[0].label : sets[0], rest = Math.round((parseFloat(r[2]) || 1) * 60);
          return <div key={i} className="card col6" style={{ padding: '12px 12px' }}>
            <div className="row between" style={{ gap: 8 }}><div style={{ fontWeight: 700, fontSize: 17, minWidth: 0 }}>{en(sd.base)}{sd.side ? ' · ' + Q.sides : ''}</div><a className="btn btn-g" style={{ minHeight: 36, padding: '0 8px', flexShrink: 0 }} href={r[5]?.video || ytUrl(sd.base)} target="_blank" rel="noreferrer">Watch</a></div>
            <div className="num" style={{ fontSize: 17, color: '#C7C7CC' }}>{planLbl(sets.length, first)} · rest {fmtRest(rest)}</div>
            {r[1] && <div className="muted" style={{ fontSize: 15 }}>{r[1]}</div>}
          </div>; }) : <div className="muted">This day is not loaded yet.</div>}
        {active && D && (past ? <button className="btn btn-p" onClick={() => go('past', { pastTs: past.ts, pastBack: 'preview' })}>View workout</button>
          : <button className="btn btn-p" onClick={() => { openDay(n, d); go('workout'); }}>Open {P.dayName(n, d)}</button>)}
        {!active && <div className="muted" style={{ fontSize: 14 }}>Start this plan to train this day.</div>}
      </div>
      <Nav />
    </>);
  }
  // ---------------- PROGRAM PREVIEW ----------------
  else if (view === 'preview') {
    const n = s.pvWeek || w.wn;
    screen = (<>
      <div className="scroll">
        <button className="btn btn-g" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => go('plans')}>‹ Plans</button>
        <div><div className="lbl">{P.title}</div><div className="disp" style={{ fontSize: 34 }}>{P.weekName(n)} · {WEEK_NAMES[n - 1]}</div></div>
        <div className="grid5" style={P.nWeeks > 5 ? { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' } : {}}>{WKS.map(k => <button key={k} className={'chip tall' + (k === n ? ' chip-on' : '')} onClick={() => set({ pvWeek: k })}><span style={{ fontWeight: 700 }}>T{k}</span><span style={{ fontSize: 12 }}>{WEEK_NAMES[k - 1]}</span></button>)}</div>
        <div className="grid3">{[[String(P.nDays), 'days / week'], [String(P.nWeeks), 'weeks'], [P.minutes, 'min / workout']].map(([v, l]) => <div key={l} className="card" style={{ textAlign: 'center', padding: 12 }}><div className="num" style={{ fontSize: 24 }}>{v}</div><div className="muted" style={{ fontSize: 14 }}>{l}</div></div>)}</div>
        {WEEKS[n - 1].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)); return (
          <div key={d} className="card col" style={{ padding: '12px 12px' }}>
            <div className="row between baseline" style={{ paddingBottom: 8, cursor: 'pointer' }} onClick={() => go('planday', { pd: { tab: P.tab, n, d, back: 'preview' } })}><div style={{ fontWeight: 700, fontSize: 17 }}>{P.dayName(n, d)}{isDone(dayKey(n, d)) ? ' ✓' : isSkip(dayKey(n, d)) ? ' · skipped' : ''}</div><div className="muted row" style={{ fontSize: 14, gap: 4 }}>{ex.length} exercises<Chev dir="r" size={16} /></div></div>
            {ex.map((r, i) => <div key={i} className="row between" style={{ minHeight: 38, borderTop: '1px solid #3A3A3D', gap: 8 }}><span style={{ minWidth: 0 }}>{en(splitSide(r[0]).base)}</span><span className="num" style={{ fontSize: 17, color: '#C7C7CC', flexShrink: 0 }}>{planLbl(r[3].length, typeof r[3][0] === 'object' ? r[3][0].label : r[3][0])}</span></div>)}
            {(() => { const k = dayKey(n, d), past = isDone(k) && pastOf(n, d), sh = isSkip(k) && s.history.find(h => h.skip && inPlan(h) && h.key === k), busy = w.startedAt && w.wn === n && w.day === d; return <div className="row" style={{ gap: 12, marginTop: 12 }}>
              {past ? <button className="btn btn-p grow" onClick={() => go('past', { pastTs: past.ts, pastBack: 'preview' })}>View workout</button>
                : <button className="btn btn-o grow" onClick={() => { openDay(n, d); go('workout'); }}>Open {P.dayName(n, d)}</button>}
              {sh ? <button className="btn btn-o" onClick={() => undoSkip(sh.ts)}>Undo skip</button>
                : !isDone(k) && !isSkip(k) && !busy && <button className="btn btn-o" onClick={() => setUi(u => ({ ...u, sheet: 'skipday', skKey: k }))}>Skip</button>}
            </div>; })()}
          </div>); })}
      </div>
      <Nav />
    </>);
  }
  // ---------------- EXERCISE LIBRARY ----------------
  else if (view === 'library') {
    const q = (s.libQ || '').toLowerCase(), f = s.libF || 'All';
    const items = LIB.filter(l => (l.name + ' ' + en(l.name) + ' ' + tr(en(l.name))).toLowerCase().includes(q) && (f === 'All' || l.days.includes(f)));
    screen = (<>
      <div className="scroll">
        <div className="disp" style={{ fontSize: 34, paddingTop: 4 }}>Exercises</div>
        <input className="in" placeholder={'Search ' + LIB.length + ' exercises'} value={s.libQ || ''} onChange={ev => set({ libQ: ev.target.value })} />
        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>{['All', ...P.dayTags].map(x => <button key={x} className={'chip' + (f === x ? ' chip-on' : '')} onClick={() => set({ libF: x })}>{x}</button>)}</div>
        {items.map(l => (
          <button key={l.name} className="exrow" style={{ padding: '12px 12px', minHeight: 56 }} onClick={() => go('exDetail', { det: l.name })}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#262628', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#A6A6AB" strokeWidth="2" aria-hidden="true"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" /></svg></div>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{en(l.name)}</div><div className="muted" style={{ fontSize: 14 }}>{l.days.join(' · ')}{l.sides ? ' · ' + P.sides : ''}</div></div>
          </button>))}
        {!items.length && <div className="card muted" style={{ textAlign: 'center' }}>No match.</div>}
      </div>
      <Nav />
    </>);
  }
  // ---------------- EXERCISE DETAIL ----------------
  else if (view === 'exDetail') {
    const l = LIB.find(x => x.name === s.det) || LIB[0], lg = s.log[l.name] || s.log[l.name + ' - ' + P.lead], lgD = s.log[l.name + ' - ' + P.follow];
    screen = (<>
      <div className="scroll">
        <button className="btn btn-g" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => go('library')}>‹ Back</button>
        <div className="disp" style={{ fontSize: 34 }}>{en(l.name)}</div>
        <a className="media" style={{ height: 150 }} href={ytUrl(l.name)} target="_blank" rel="noreferrer"><div className="playring"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></div><div style={{ fontSize: 17, fontWeight: 600 }}>Watch how it's done</div></a>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{l.days.map(x => <span key={x} className="tag">{x}</span>)}{l.sides && <span className="tag">{P.sides[0].toUpperCase() + P.sides.slice(1)}</span>}</div>
        <div className="card"><div className="lbl" style={{ marginBottom: 8 }}>How to</div><div translate="no" style={{ fontSize: 17, lineHeight: 1.45 }}>{l.how}</div></div>
        <div className="card col"><div className="lbl" style={{ marginBottom: 4 }}>Plan in {P.title}</div>
          {l.plan.map((p, i) => <div key={i} className="row between" style={{ minHeight: 34, borderTop: '1px solid #3A3A3D' }}><span>T{p.wk} · {p.d}</span><span className="num" style={{ fontSize: 17, color: '#C7C7CC' }}>{planLbl(p.sets, p.set)}</span></div>)}
        </div>
        <div className="card"><div className="lbl" style={{ marginBottom: 8 }}>Your history</div><div style={{ fontSize: 17 }}>{lg ? (lg.w != null ? kgT(lg.w) : lg.reps.join(', ')) + ' on ' + lg.date + (lg.best && !P.bands ? ' · best ' + lg.best + ' kg' : '') + (lgD ? ' · ' + P.follow.toLowerCase() + ' ' + (lgD.w != null ? kgT(lgD.w) : lgD.reps.join(', ')) : '') : 'Not done yet in this app.'}</div></div>
      </div>
      <Nav />
    </>);
  }
  // ---------------- MARKET ----------------
  else if (view === 'market') {
    const creators = [['Coach Iva M.', 'Personal trainer', 'Strength · Beginners', 6, '#30D158'], ['LiftWithLeo', 'Influencer', 'Hypertrophy · Push pull legs', 12, '#FF9F0A'], ['Marko T.', 'Personal trainer', 'Powerlifting', 4, '#8AB4FF'], ['Sara Moves', 'Influencer', 'Home workouts · Mobility', 9, '#D0A6FF'], ['Coach Davor P.', 'Personal trainer', 'Fat loss · Conditioning', 5, '#F2F2F2'], ['Nina Lifts', 'Influencer', 'Glutes and legs', 7, '#30D158'], ['Coach Ante B.', 'Personal trainer', 'Over 40 · Joint friendly', 3, '#8AB4FF']];
    const q = (s.mkQ || '').toLowerCase(), f = s.mkF || 'All';
    const items = creators.filter(c => (c[0] + c[2]).toLowerCase().includes(q) && (f === 'All' || (f === 'Personal trainers' ? c[1] === 'Personal trainer' : c[1] === 'Influencer')));
    screen = (<>
      <div className="scroll">
        <div style={{ paddingTop: 4 }}><div className="disp" style={{ fontSize: 34 }}>Market</div><div className="muted" style={{ fontSize: 15 }}>Programs from personal trainers and creators</div></div>
        <div style={{ background: '#1C1C1E', border: '1px solid #FF9F0A', borderRadius: 12, padding: '12px 12px', fontSize: 14 }}>Later phase. Sample creators.</div>
        <input className="in" placeholder="Search trainers and creators" value={s.mkQ || ''} onChange={ev => set({ mkQ: ev.target.value })} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{['All', 'Personal trainers', 'Influencers'].map(x => <button key={x} className={'chip' + (f === x ? ' chip-on' : '')} onClick={() => set({ mkF: x })}>{x}</button>)}</div>
        {items.map(c => (
          <button key={c[0]} className="exrow" style={{ borderRadius: 16, padding: 12, minHeight: 72 }} onClick={() => say(c[0] + ': programs come in a later phase')}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, background: '#262628', color: c[4] }}>{c[0].split(' ').map(x => x[0]).join('').slice(0, 2)}</div>
            <div style={{ flex: 1, minWidth: 0 }}><div className="ellip" style={{ fontWeight: 700, fontSize: 17 }}>{c[0]}</div><div className="muted" style={{ fontSize: 14 }}>{c[2]}</div><div style={{ marginTop: 8 }}><span className="tag" style={{ color: c[1] === 'Influencer' ? '#FF9F0A' : '#30D158' }}>{c[1]}</span></div></div>
            <div style={{ textAlign: 'center', flexShrink: 0, minWidth: 64 }}><div className="num" style={{ fontSize: 30, lineHeight: 1 }}>{c[3]}</div><div className="muted" style={{ fontSize: 14 }}>programs</div></div>
          </button>))}
        {!items.length && <div className="card muted" style={{ textAlign: 'center' }}>No creators match that search.</div>}
      </div>
      <Nav />
    </>);
  }
  // ---------------- PAST WORKOUT (read only) ----------------
  else if (view === 'past') {
    const h = s.history.find(x => x.ts === s.pastTs), back = s.pastBack || 'profile';
    const setTxt = (k, w0, reps) => k === 'kg' ? (reps || '') + ' × ' + (w0 !== '' && w0 != null ? kgT(w0, h?.bands) : h?.bands ? 'no band' : 'no weight') : k === 'sec' ? (reps || '') + ' s' : k === 'check' ? 'done' : (reps || '') + ' reps';
    const items = !h ? [] : h.ex ? h.ex.map(x => { const sd = splitSide(x.n), dn = x.r.filter(r => r[2] === 1);
        return { name: en(sd.base) + (sd.side ? ' · ' + sd.side : ''), felt: x.f, lines: x.s && !dn.length ? ['Skipped'] : x.r.map((r, i) => (r[2] === 1 ? 'Set ' + (i + 1) + ': ' + setTxt(x.k, r[0], r[1]) : r[2] === 2 ? 'Set ' + (i + 1) + ': skipped' : null)).filter(Boolean).concat(dn.length || x.s ? [] : ['Not done']) }; })
      : h.body?.rows ? h.body.rows.map(r => ({ name: en(r.name), felt: r.felt, lines: String(r.detail || '').split(' | ').filter(Boolean) }))
      : (h.rows || []).filter(r => r.name).map(r => { const sd = splitSide(r.name), v = r.values.slice(0, 5).filter(q => q !== '' && q != null); return { name: en(sd.base) + (sd.side ? ' · ' + sd.side : ''), felt: '', lines: [v.length ? v.join(' · ') : 'Not done', r.values[5] ? 'Napravio: ' + r.values[5] : null].filter(Boolean) }; });
    screen = (<>
      <div className="scroll">
        <BackBtn label={back === 'preview' ? 'Plan' : 'Profile'} onClick={() => go(back)} />
        {!h ? <div className="muted">This workout is no longer in history.</div> : <>
          <div><div className="lbl">{h.date} · {h.dur} · {h.sets} sets</div><div className="disp" style={{ fontSize: 30 }}>{h.name}</div></div>
          {h.note && <div className="card"><div className="lbl">Note</div><div translate="no" style={{ fontSize: 16 }}>{h.note}</div></div>}
          {items.map((x, i) => (<div key={i} className="card col pastex" style={{ padding: '12px 12px', gap: 4 }}>
            <div className="row between baseline"><div style={{ fontWeight: 700, fontSize: 17 }}>{x.name}</div>{x.felt && <span style={{ fontSize: 14, color: FELT_COLOR[x.felt] || '#C7C7CC' }}>{x.felt}</span>}</div>
            {x.lines.map((l, j) => <div key={j} className="muted" style={{ fontSize: 15 }}>{l}</div>)}
          </div>))}
          {!h.ex && <div className="muted" style={{ fontSize: 14 }}>Saved before the detailed view existed, so this shows what was sent to the Sheet.</div>}
        </>}
      </div>
      <Nav />
    </>);
  }
  // ---------------- PROFILE ----------------
  else {
    const st = s.settings, pend = s.history.filter(h => !h.synced && !h.skip).length, nW = real.length;
    const badges = [['1', 'First workout', nW >= 1], ['5', '5 workouts', nW >= 5], ['10', '10 workouts', nW >= 10], ['PR', 'First PR', s.prs.length >= 1], ['W', 'Week done', WKS.some(n => DAYS.every(d => isDone(dayKey(n, d))))], ['4W', '4 week streak', streak >= 4], [P.id === 'arnold' ? 'C1' : 'B1', P.title + ' done', P.ready && ALL_KEYS.every(isDone)], ['S', 'Synced to Sheet', s.history.some(h => h.synced)]];
    screen = (<>
      <div className="scroll">
        <div className="disp" style={{ fontSize: 34, paddingTop: 4 }}>Profile</div>
        {P.ready && <div className="card col10">
          <div className="lbl">Kilov</div>
          <div className="muted" style={{ fontSize: 15 }}>Moves this person's workouts, weights and body weight to Kilov. Nothing is deleted here.</div>
          <button className="btn btn-p" disabled={ui.busy === 'kilov'} onClick={async () => { setUi(u => ({ ...u, busy: 'kilov' })); try { window.location.href = await kilovLink(pid, s); } catch { say('This phone could not prepare the data'); } setUi(u => ({ ...u, busy: null })); }}>Move to Kilov</button>
        </div>}
        <div className="card col10">
          <div className="lbl">Person</div>
          <div className="row" style={{ gap: 8 }}>{PEOPLE.map(([id, nm]) => <button key={id} className={'chip grow' + (id === pid ? ' chip-on' : '')} onClick={() => { if (id !== pid) onSwitch(id); }}>{nm}</button>)}</div>
          <div className="muted" style={{ fontSize: 14 }}>Each person has their own program, history and Sheet on this phone.</div>
        </div>
        <div className="card col10">
          <div className="lbl">Language</div>
          <div className="row" style={{ gap: 8 }}>{[['en', 'English'], ['hr', 'Hrvatski']].map(([id, nm]) => <button key={id} lang={id} className={'chip grow' + (getLang() === id ? ' chip-on' : '')} aria-pressed={getLang() === id} onClick={() => { setLang(id); setUi(u => ({ ...u })); }}>{nm}</button>)}</div>
        </div>
        {P.ready && <div className="card col6"><div className="row between baseline"><div className="lbl">Level {level}</div><div className="muted" style={{ fontSize: 14 }}>{s.xp} / {xpNext} XP</div></div><div style={{ fontWeight: 700 }}>{LEVELS[Math.min(level - 1, LEVELS.length - 1)]}</div>
          <div className="bar"><div style={{ width: Math.round(((s.xp - (level - 1) * 500) / 500) * 100) + '%' }} /></div></div>}
        {!P.ready && <div className="card warnbox" style={{ textAlign: 'left' }}>Program not loaded yet. Fill in the Sheet URL and key below, then tap Load program.</div>}
        <div className="card col10">
          <div className="row between"><div className="lbl">Badges</div><div className="muted" style={{ fontSize: 14 }}>{badges.filter(b => b[2]).length} earned</div></div>
          <div className="grid4" style={{ gap: 8 }}>{badges.map(([ic, nm, on]) => (
            <div key={nm} className="col" style={{ alignItems: 'center', gap: 4, textAlign: 'center' }}>
              <div style={{ width: 54, height: 54, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', ...(on ? { border: '2px solid #FFD600', background: '#262628', color: '#F2F2F2' } : { border: '2px dashed #4A4A4E', color: '#6B6B70' }) }}><span className="num" style={{ fontSize: 18 }}>{ic}</span></div>
              <div style={{ fontSize: 14, lineHeight: 1.2, color: '#C7C7CC' }}>{nm}</div>
            </div>))}</div>
        </div>
        <div className="card col10">
          <div className="lbl">Google Sheet sync</div>
          <label className="col6"><span className="muted" style={{ fontSize: 14 }}>Apps Script web app URL</span><input className="in" value={st.url} placeholder="https://script.google.com/macros/s/…/exec" onChange={ev => set({ settings: { ...st, url: ev.target.value.trim() } })} /></label>
          <label className="col6"><span className="muted" style={{ fontSize: 14 }}>Key (token)</span><input className="in" value={st.token} onChange={ev => set({ settings: { ...st, token: ev.target.value.trim() } })} /></label>
          <button className="btn" onClick={() => postToSheet(st, { cell: 'PING', rows: [] }).then(() => say('Connection works ✓', true), er => say('Not working: ' + er.message))}>Test connection</button>
          {pid !== 'arnold' && <button className="btn btn-p" disabled={ui.busy === 'prog'} style={ui.busy === 'prog' ? { opacity: 0.6 } : {}} onClick={() => { setUi(u => ({ ...u, busy: 'prog' })); fetchProgram(st, P.tab).finally(() => setUi(u => ({ ...u, busy: null }))).then(({ prog, plans }) => { set(p => { const np = makePerson(pid, prog, p.planTab), fresh = !p.wk.ex.length || !p.prog; const m = migrateAaron(p, np, buildSched); const drafts = Object.fromEntries(Object.entries(m.drafts || {}).filter(([, w]) => touched(w))); return { ...m, prog, drafts, ...(plans ? { sheetPlans: plans } : {}), view: 'profile', ...(fresh ? { wk: makeWorkout(1, 0, p.log, np.weeks), wn: 1, day: 0, sched: buildSched(np, iso(new Date())) } : !touched(m.wk) ? { wk: makeWorkout(m.wk.wn, m.wk.day, p.log, np.weeks) } : {}) }; }); say('Program loaded: ' + (prog.weeks || []).length + ' weeks ✓', true); }, er => say('Not loaded: ' + er.message)); }}>{ui.busy === 'prog' ? 'Loading from Sheet…' : P.ready ? 'Reload program from Sheet' : 'Load program'}</button>}
          <div className="muted" style={{ fontSize: 14 }}>Saved on this phone only.</div>
        </div>
        <div className="card col">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div style={{ fontWeight: 600 }}>Rest timer sound</div><div className="row" style={{ gap: 8 }}>{['Beep', 'Off'].map(l => <button key={l} className={'chip' + (st.sound === l ? ' chip-on' : '')} onClick={() => set({ settings: { ...st, sound: l } })}>{l}</button>)}</div></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 12, marginTop: 12, borderTop: '1px solid #3A3A3D' }}><div><div style={{ fontWeight: 600 }}>Ask how it felt after each exercise</div><div className="muted" style={{ fontSize: 14 }}>Off: only at the end of the workout</div></div><div className="row" style={{ gap: 8 }}>{['On', 'Off'].map(l => <button key={l} aria-label={'Ask after each exercise ' + l} className={'chip' + ((askEach ? 'On' : 'Off') === l ? ' chip-on' : '')} onClick={() => set({ settings: { ...st, askEach: l === 'On' } })}>{l}</button>)}</div></div>
        </div>
        <div className="card col6">
          <div className="row between"><div className="lbl">History</div>{pend > 0 && <button className="btn btn-g" onClick={syncPending}>Retry {pend}</button>}</div>
          {!s.history.length && <div className="muted" style={{ fontSize: 15 }}>No saved workouts yet.</div>}
          {s.history.map(h => h.skip ? (<div key={h.ts} className="row histrow">
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600, color: '#A6A6AB' }}>{h.name}</div><div className="muted" style={{ fontSize: 14 }}>Skipped{h.reason && h.reason !== 'Skip without a reason' ? ' · ' + h.reason : ''} · {h.date}</div></div>
            <button className="btn btn-g" onClick={() => undoSkip(h.ts)}>Undo</button>
          </div>) : (<button key={h.ts} className="row histrow" onClick={() => go('past', { pastTs: h.ts, pastBack: 'profile' })}>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{h.name}</div><div className="muted" style={{ fontSize: 14 }}>{h.dur} · {h.sets} sets · <span style={{ color: h.synced ? '#30D158' : '#FF9F0A' }}>{h.synced ? 'in Sheet ✓' : 'not in Sheet' + (h.err ? ': ' + h.err : '')}</span></div></div>
            <div className="muted" style={{ fontSize: 14 }}>{h.date}</div><Chev dir="r" size={16} />
          </button>))}
        </div>
        <div className="card col6">
          <div className="lbl">App</div>
          <div className="muted" style={{ fontSize: 14 }}>Loads the newest version of the app. Your workouts and an open workout stay saved.</div>
          <button className="btn btn-o" disabled={ui.busy === 'app'} style={ui.busy === 'app' ? { opacity: 0.6 } : {}} onClick={reloadApp}>{ui.busy === 'app' ? 'Reloading…' : 'Reload app'}</button>
        </div>
      </div>
      <Nav />
    </>);
  }

  return (
    <div className="ph">
      {toast && (toast.warm || tMin || !(W || s.rest)) && <div key={toast.id} className="toastin toast" style={{ border: '1px solid ' + (toast.warm ? '#FFD600' : '#4A4A4E') }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></svg>
        <div style={{ fontWeight: 600, fontSize: 17 }}>{toast.text}</div>
      </div>}
      {screen}
      {(W || s.rest) && (() => {
        const R = s.rest, ci = W ? W.ci : s.cur, x = w.ex[ci]; if (!x) return null;
        const nm = y => { const d = splitSide(y.name); return en(y.swap || d.base) + (d.side ? ' · ' + sideEn(d.side) : ''); };
        const n = W ? null : timedNext(w, s.cur), ms = (W ? (lead ? W.startAt : W.endAt) : R.endAt) - now, over = !W && ms <= 0;
        const mode = W ? (lead ? 'lead' : 'work') : 'rest', dot = <span className="tdot" aria-hidden="true" style={{ background: { lead: '#FFD600', work: '#30D158', rest: over ? '#FF9F0A' : '#A6A6AB' }[mode] }} />; // state = word + small dot; red is only for the main button
        const title = { lead: 'Get ready', work: 'Work', rest: over ? 'Rest over' : 'Rest' }[mode];
        // Work counts up to its time, rest counts down to zero.
        const upTo = W ? W.dur / 1000 : 0, up = W ? Math.min(upTo, Math.max(0, Math.floor((now - W.startAt) / 1000))) : 0;
        const time = lead ? String(Math.max(1, Math.ceil(ms / 1000))) : W ? clock(up * 1000) : over ? '0:00' : '−' + clock(ms);
        const left = Math.max(0, Math.min(1, ms / ((W || R).dur || 1))), pct = (lead ? 0 : W ? 1 - left : left) * 100;
        const ord = listOrder(w.ex, pairs, order), at = ord.indexOf(s.cur), nxI = W ? null : !finishedEx(x) ? s.cur : ord.slice(at + 1).concat(ord.slice(0, at)).find(i => !finishedEx(w.ex[i]));
        const nx = nxI == null ? null : w.ex[nxI], nk = nx ? nx.rows.findIndex(r => !r.done && !r.skipped) : -1;
        const name = W ? nm(x) : nx ? nm(nx) : 'All exercises done';
        if (tMin) { const shift = sec => set(p => (p.rest ? { rest: { ...p.rest, endAt: Math.max(Date.now() + 1000, p.rest.endAt + sec * 1000), dur: Math.max(p.rest.dur || 0, p.rest.endAt + sec * 1000 - Date.now()) } } : {}));
          return <div className={'timermini t-' + mode} aria-label="Timer, tap for full screen" {...dragOn(-1)}>
            <div className="minileft"><div className="minititle">{W ? title : over ? 'Rest over' : 'Rest'}</div><div className="num minitime" aria-label={title + ' ' + time}>{time.replace('−', '')}</div></div>
            {!W && merged ? <><div className="grow mininext"><span>{merged.label}</span></div><button className="btn bk nextbtn" onClick={merged.on}>{merged.text}</button></>
              : <><div className="grow" />{!W && !over && !R.auto && <><button className="btn bk" aria-label="15 seconds less" onClick={() => shift(-15)}>−15</button><button className="btn bk" aria-label="15 seconds more" onClick={() => shift(15)}>+15</button></>}
                <button className="btn bk ministop" aria-label={W ? 'Stop timer' : over ? 'Close timer' : 'Skip rest'} onClick={() => set(W ? { work: null } : { rest: null })}>{W ? 'Stop' : over ? 'OK' : 'Skip'}</button></>}
          </div>; }
        const setOf = (y, k) => 'Set ' + (k + 1) + ' of ' + y.rows.filter(r => !r.skipped).length + (y.meta?.minSets && k >= y.meta.minSets ? ' · optional' : '');
        const f = R?.from, fx = !W && f ? w.ex[f.ci] : null, ask = fx && countsReps(fx) && fx.rows[f.k], val = ask ? num(fx.rows[f.k].reps) : null;
        const guess = ask ? num(fx.rows[f.k - 1]?.reps) ?? 10 : 0, put = v => setEx(f.ci, y => { y.rows[f.k].reps = v; return y; });
        const fi = W ? null : feltAsk(s.cur), moveEnd = sec => set(p => (p.rest ? { rest: { ...p.rest, endAt: Math.max(Date.now() + 1000, p.rest.endAt + sec * 1000), dur: Math.max(p.rest.dur || 0, p.rest.endAt + sec * 1000 - Date.now()) } } : {}));
        return <div className={'timer t-' + mode} role="dialog" aria-label="Timer">
          <div className="timerdrag" {...dragOn(1)}>
            <div className="grab" />
            <div className="row between" style={{ width: '100%', minHeight: 44 }}><div className="tstate" style={{ fontSize: 22, fontWeight: 700 }}>{dot}{title}</div>
              <button className="btn btn-g row" aria-label="Minimise timer" style={{ gap: 4, color: '#C7C7CC' }} onClick={() => minimise(true)}>Minimise <Chev dir="d" size={18} /></button></div>
            <div className="timername">{!W && nx && <span className="muted">Next: </span>}{name}</div>
            <div className="muted" style={{ fontSize: 18 }}>{W ? setOf(x, W.k) : nx ? setOf(nx, nk) : ''}</div>
            <div className={'num timernum' + (time.length > 5 ? ' long' : '')}>{time}</div>
            <div className="bar" style={{ width: '100%', height: 12 }}><div style={{ height: 12, width: pct + '%', background: '#F2F2F2' }} /></div>
            <div className="muted" style={{ fontSize: 18, minHeight: 24 }}>{W ? 'to ' + clock(W.dur) : ''}</div>
          </div>
          <div className="grow" />
          {ask && <div className="card col8 timerreps"><div className="lbl">How many reps? · {nm(fx)}</div>
            <div className="row" style={{ gap: 12 }}><button className="step" aria-label="One rep less" onClick={() => put(String(Math.max(0, (val ?? guess) - 1)))}>−</button>
              <input className="setin grow" aria-label="Reps done" inputMode="numeric" enterKeyHint="done" placeholder={String(guess)} onKeyDown={blurOnEnter} value={fx.rows[f.k].reps} onChange={ev => put(ev.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />
              <button className="step" aria-label="One rep more" onClick={() => put(String(val == null ? guess : val + 1))}>+</button></div></div>}
          {fi != null && <div className="card col8 timerfelt" style={{ width: '100%', padding: 12 }}><div className="lbl">How did it feel? · {nm(w.ex[fi])}</div>
            <div className="row" style={{ gap: 8 }}>{['easy', 'ok', 'hard'].map(v => <button key={v} className="chip grow tall" style={{ borderColor: FELT_COLOR[v], color: FELT_COLOR[v], fontWeight: 700 }} onClick={() => pickFelt(baseOf(w.ex[fi]), v)}>{v}</button>)}</div></div>}
          <div className="row" style={{ gap: 12, width: '100%' }}>
            {(W || R.auto) && <button className="btn grow big" onClick={() => set({ work: null, rest: null })}>Stop</button>}
            {!W && !R.auto && !over && <><button className="btn big" onClick={() => moveEnd(-15)}>−15</button><button className="btn big" onClick={() => moveEnd(15)}>+15</button></>}
            {W ? !lead && <button className="btn btn-p grow big" onClick={() => { set(p => finishWork(p, Date.now(), pickTick)); setUi(u => ({ ...u, navN: u.navN + 1 })); }}>Done early</button>
              : <button className="btn btn-p grow big" onClick={() => (n ? beginSet(n, over ? LEAD : 0) : set({ rest: null }))}>{n ? 'Start ' + fmtRest(n.sec) : over ? 'Next set' : 'Skip rest'}</button>}
            {over && n && <button className="btn big" onClick={() => set({ rest: null })}>Close</button>}
          </div>
          <div className="muted" style={{ fontSize: 14, minHeight: 18 }}>{R?.auto && !W ? 'The next minute starts by itself. ' : ''}{lockOk === false ? 'This phone did not let the app keep the screen on (battery saver?).' : ''}</div>
        </div>;
      })()}
      {ui.sheet === 'skipday' && ui.skKey && (() => { const l = keyLabel(ui.skKey), close = () => setUi(u => ({ ...u, sheet: null })); return <div className="sheetbg" onClick={close}><div className="sheet" onClick={ev => ev.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Skip {l.name} · {l.week}?</div>
        <div className="muted" style={{ fontSize: 15 }}>The next workout comes up instead. Weights stay as they are and nothing goes to the Sheet. You can undo it in Profile &gt; History.</div>
        {DAY_SKIP_REASONS.map(r => <button key={r} className="btn" onClick={() => skipDay(ui.skKey, r)}>{r}</button>)}
        <button className="btn btn-g" onClick={close}>Cancel</button>
      </div></div>; })()}
    </div>
  );
}
