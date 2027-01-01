import { useEffect, useMemo, useRef, useState } from 'react';
import { ARNOLD, ARNOLD_PLANS, PEOPLE, makePerson, KEYS, aaronBody, migrateAaron, SS_RENAMED, renamePairs, wTxt, bandOptions, bandParts } from './programs.js';
import { range, allKeys, iso, fromIso, addDays, dayDiff, toMonday, buildSched, growPlan } from './sched.js';
import { switchPlan, baseTab, undoSkipIn } from './plans.js';
import Reorder from './Reorder.jsx';
import { LEAD, countsReps, startWork, timedNext, finishWork, autoStart } from './timer.js';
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
const Tick = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// A workout with nothing ticked can be rebuilt from a reloaded program without losing anything.
const touched = w => !!w?.ex?.some(x => (x.rows || []).some(r => r.done) || x.warm?.done || x.skipped);
const loadSaved = pid => { try { return JSON.parse(localStorage.getItem(KEYS[pid])) || {}; } catch { return {}; } };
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
  const [tMin, setTMin] = useState(() => { try { return localStorage.getItem('gym_timer_min') === '1'; } catch { return false; } });
  const minimise = v => { setTMin(v); try { localStorage.setItem('gym_timer_min', v ? '1' : '0'); } catch { /* none */ } };
  const drag = useRef(null);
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
    if (W && now >= W.endAt) { beep(); set(p => (p.work?.endAt === W.endAt ? finishWork(p, Date.now(), pickTick) : {})); setUi(u => ({ ...u, sheet: null, effOpen: false, noteOpen: false, navN: u.navN + 1 })); }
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
    const sd = splitSide(x.name), b = x.prev?.best, label = en(sd.base) + (sd.side ? ' (' + sd.side[0] + ')' : '');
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
    : <div className="row" style={{ gap: 6 }}>{['easy', 'ok', 'hard'].map(f => <button key={f} className="chip grow" aria-pressed={cur === f} style={cur === f ? { borderColor: FELT_COLOR[f], background: FELT_COLOR[f], color: '#121212', fontWeight: 700 } : {}} onClick={() => pickFelt(nm, f)}>{cur === f ? '✓ ' : ''}{f}</button>)}</div>;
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
        <button key={v} className="navb" style={{ color: (TAB_OF[s.view] || s.view) === v ? '#FF2B4A' : '#A6A6AB' }} onClick={() => { if (v === 'plans') setUi(u => ({ ...u, planOpen: null })); go(v); }}>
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
  // ---------------- HOME ----------------
  if (view === 'home') {
    const d0 = new Date(), todayIso = iso(d0), monday = mondayOf(d0), logged = real.map(h => iso(new Date(h.ts)));
    const open = ALL_KEYS.filter(k => !s.done[k]).sort((a, b) => (s.sched[a] < s.sched[b] ? -1 : s.sched[a] > s.sched[b] ? 1 : ALL_KEYS.indexOf(a) - ALL_KEYS.indexOf(b)));
    const curKey = dayKey(w.wn, w.day), nextKey = w.startedAt ? curKey : open[0] || curKey, nk = keyLabel(nextKey), nDate = s.sched[nextKey];
    const isToday = nDate === todayIso, late = nDate < todayIso;
    const planOver = !open.length && !w.startedAt, nDone = ALL_KEYS.filter(isDone).length, nSkip = ALL_KEYS.length - nDone; // no open day left: there is no next workout to show
    // calendar card: browse weeks with arrows, expand to see which workout falls on which day
    const off = ui.wkOff || 0, calMon = new Date(monday); calMon.setDate(monday.getDate() + off * 7);
    const allDates = Object.values(s.sched).concat(s.history.map(h => iso(new Date(h.ts)))).sort();
    const minOff = allDates.length ? Math.min(0, Math.floor(dayDiff(iso(monday), allDates[0]) / 7)) : 0, maxOff = allDates.length ? Math.max(0, Math.floor(dayDiff(iso(monday), allDates[allDates.length - 1]) / 7)) : 0;
    const week = Array.from({ length: 7 }, (_, i) => { const dt = new Date(calMon); dt.setDate(calMon.getDate() + i); const t = iso(dt);
      const items = s.history.filter(h => iso(new Date(h.ts)) === t).map(h => ({ hist: h })).concat(open.filter(k => s.sched[k] === t).map(k => ({ key: k })));
      return { t, dow: 'MTWTFSS'[i], num: dt.getDate(), today: t === todayIso, did: logged.includes(t), planned: open.some(k => s.sched[k] === t), items }; });
    const weekPlanned = week.filter(x => x.did || x.planned).length;
    const calTitle = off === 0 ? 'This week' : off === 1 ? 'Next week' : off === -1 ? 'Last week' : 'Week of ' + niceDate(iso(calMon)).split(' ')[1];
    const progWeeks = [...new Set(week.flatMap(d => d.items.filter(x => x.key).map(x => keyLabel(x.key).week)))];
    const openKey = k => { const { n, d } = keyLabel(k); openDay(n, d); go('workout'); };
    screen = (<>
      <div className="scroll">
        <div className="row between" style={{ paddingTop: 4 }}>
          <div><div className="lbl">{DOW[d0.getDay()] + ' ' + d0.getDate() + ' ' + MON[d0.getMonth()]}</div><div className="disp" style={{ fontSize: 34 }}>Hi, {P.name}</div></div>
          <div className="streakpill"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFD600" strokeWidth="2" aria-hidden="true"><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z" /></svg><span>{streak} wk</span></div>
        </div>
        {planOver ? <div className="card col12 planover">
          <div className="lbl" style={{ color: '#30D158' }}>Plan finished ✓</div>
          <div className="disp" style={{ fontSize: 34 }}>{P.title}</div>
          <div className="muted" style={{ fontSize: 17 }}>{nDone} of {ALL_KEYS.length} days done{nSkip ? ' · ' + nSkip + ' skipped' : ''}</div>
          <button className="btn btn-p" onClick={() => { setUi(u => ({ ...u, planOpen: null })); go('plans'); }}>Choose next plan</button>
        </div> : <div className="card col12">
          <div className="lbl" style={late ? { color: '#FF9F0A' } : {}}>{w.startedAt ? 'In progress' : isToday ? 'Today' : late ? 'Missed · ' + niceDate(nDate) : 'Next · ' + niceDate(nDate)} · {nk.week} · {WEEK_NAMES[nk.n - 1]}</div>
          <div className="disp" style={{ fontSize: 34 }}>{nk.name}</div>
          <div className="muted" style={{ fontSize: 17 }}>{WEEKS[nk.n - 1][nk.d].rows.filter(r => typeof r !== 'string').length} exercises · rest from the program</div>
          <div className="row" style={{ gap: 10 }}><button className="btn btn-p grow" onClick={() => openKey(nextKey)}>{w.startedAt ? 'Resume workout' : 'Open workout'}</button>{!w.startedAt && <button className="btn btn-o" onClick={() => setUi(u => ({ ...u, sheet: 'move', mvKey: nextKey, mvTo: null }))}>Move</button>}{!w.startedAt && <button className="btn btn-o" onClick={() => setUi(u => ({ ...u, sheet: 'skipday', skKey: nextKey }))}>Skip</button>}</div>
        </div>}
        <div className="card col12 calcard">
          <div className="row between" style={{ gap: 4 }}>
            <button className="calarrow" aria-label="Previous week" disabled={off <= minOff} onClick={() => setUi(u => ({ ...u, wkOff: off - 1 }))}><Chev size={20} /></button>
            <div style={{ textAlign: 'center', minWidth: 0 }}><div className="lbl">{calTitle}</div><div className="muted" style={{ fontSize: 14 }}>{week.filter(x => x.did).length} of {weekPlanned} done{progWeeks.length ? ' · ' + progWeeks.join(', ') : ''}</div></div>
            <button className="calarrow" aria-label="Next week" disabled={off >= maxOff} onClick={() => setUi(u => ({ ...u, wkOff: off + 1 }))}><Chev dir="r" size={20} /></button>
          </div>
          <button className="grid7 calgrid" aria-expanded={!!ui.calOpen} aria-label={ui.calOpen ? 'Hide days' : 'Show which workout is on which day'} onClick={() => setUi(u => ({ ...u, calOpen: !u.calOpen }))}>{week.map((d, i) => (
            <div key={i} className="daycol" style={d.today ? { background: '#262628' } : {}}>
              <div className="muted" style={{ fontSize: 14 }}>{d.dow}</div><div className="num" style={{ fontSize: 18 }}>{d.num}</div>
              <div className="dot" style={d.did ? { background: '#30D158' } : d.planned ? { border: '2px solid ' + (d.today ? '#FF2B4A' : '#A6A6AB') } : {}} />
            </div>))}
          </button>
          {ui.calOpen && <div className="col">
            {week.filter(d => d.items.length).map(d => d.items.map((it, j) => { const dl = niceDate(d.t);
              if (it.hist) return <button key={d.t + j} className="uprow linkrow calrow" onClick={() => !it.hist.skip && go('past', { pastTs: it.hist.ts, pastBack: 'home' })}>
                <div className="calday">{j ? '' : dl}</div><div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 600, color: it.hist.skip ? '#A6A6AB' : '#F2F2F2' }}>{it.hist.name}</div></div>
                <span style={{ fontSize: 14, fontWeight: 600, color: it.hist.skip ? '#A6A6AB' : '#30D158' }}>{it.hist.skip ? 'Skipped' : 'Done ✓'}</span></button>;
              const l = keyLabel(it.key);
              return <div key={it.key} className="uprow calrow"><button className="linkrow" style={{ flexDirection: 'row', alignItems: 'center', gap: 0 }} onClick={() => openKey(it.key)}><div className="calday" style={d.t < todayIso ? { color: '#FF9F0A' } : {}}>{j ? '' : dl}</div><div style={{ fontWeight: 600 }}>{l.name} · {l.week}</div></button>
                <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: 'move', mvKey: it.key, mvTo: null }))}>Move</button><button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: 'skipday', skKey: it.key }))}>Skip</button></div>; }))}
            {!week.some(d => d.items.length) && <div className="muted" style={{ fontSize: 15, paddingTop: 8 }}>Nothing planned this week.</div>}
          </div>}
          <button className="row between calmore" onClick={() => setUi(u => ({ ...u, calOpen: !u.calOpen }))}><span className="muted" style={{ display: 'flex', gap: 14, fontSize: 14 }}><span>● done</span><span>○ planned</span></span><span style={{ color: '#C7C7CC', fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 4 }}>{ui.calOpen ? 'Hide days' : 'Show days'}<Chev dir={ui.calOpen ? 'u' : 'd'} size={16} /></span></button>
        </div>
        <div className="grid2">
          <div className="card col6"><div className="lbl">Weekly streak</div><div><span className="num" style={{ fontSize: 34 }}>{streak}</span> <span className="muted">weeks</span></div><div className="muted" style={{ fontSize: 14 }}>At least one workout a week</div></div>
          <div className="card col6"><div className="lbl">Level {level}</div><div style={{ fontWeight: 700 }}>{LEVELS[Math.min(level - 1, LEVELS.length - 1)]}</div>
            <div className="bar"><div style={{ width: Math.round(((s.xp - (level - 1) * 500) / 500) * 100) + '%' }} /></div><div className="muted" style={{ fontSize: 14 }}>{s.xp} / {xpNext} XP</div></div>
        </div>
        {(() => {
          const today = s.bw.find(e => e.d === todayIso), bars = bwBars(s.bw), lastKg = s.bw.length ? s.bw[s.bw.length - 1].kg : null;
          const val = ui.bwIn ?? (today ? String(today.kg) : lastKg != null ? String(lastKg) : '');
          const save = () => { const r = saveBw(s.bw, todayIso, val); if (!r.ok) { say('Enter your weight in kg'); return; } set(p => ({ bw: r.bw, xp: p.xp + (r.first ? 5 : 0) })); setUi(u => ({ ...u, bwIn: null })); say(r.first ? 'Body weight saved · +5 XP' : 'Body weight updated'); };
          return (<div className="card col8">
            <div className="row between baseline"><div className="lbl">Body weight</div><div className="muted" style={{ fontSize: 14 }}>{today ? 'Logged today · ' + today.kg + ' kg' : 'Not logged today'}</div></div>
            {bars.length > 0 && <div className="bwbars">{bars.map(b => <div key={b.d} title={b.d + ' ' + b.kg + ' kg'} style={{ height: b.h }} />)}</div>}
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <label htmlFor="bwin" className="sr">Body weight today</label>
              <input id="bwin" className="in grow" type="number" inputMode="decimal" step="0.1" placeholder="kg" value={val} onChange={e => setUi(u => ({ ...u, bwIn: e.target.value }))} />
              <span className="muted">kg</span>
              <button className="btn btn-p" onClick={save}>Save</button>
            </div>
          </div>);
        })()}
        <div className="card col8">
          <div className="lbl">Recent personal bests</div>
          {s.prs.length ? s.prs.slice(0, 3).map((r, i) => (<div key={i} className="prrow"><span style={{ fontWeight: 600, minWidth: 0 }}>{r.ex}</span><span style={{ flexShrink: 0 }}><span className="num" style={{ fontSize: 20 }}>{r.val}</span> <span className="muted" style={{ fontSize: 14 }}>{r.when}</span></span></div>))
            : <div className="muted" style={{ fontSize: 15 }}>Lift more than last time and it shows up here.</div>}
        </div>
        {s.settings.url && real.some(h => !h.synced && h.err) && <button className="card warnbox" onClick={() => go('profile')}>{(n => n + (n === 1 ? ' workout is' : ' workouts are') + ' saved on this phone but not in the Sheet. Tap to see why.')(real.filter(h => !h.synced && h.err).length)}</button>}
        {!s.settings.url && <button className="card warnbox" onClick={() => go('profile')}>Sheet sync is not set up yet. Tap to open Profile.</button>}
      </div>
      <Nav />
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
    screen = (<>
      <div className="wkhead">
        <div className="wktop">
          <BackBtn label="Home" onClick={() => go('home')} />
          <button className="backbtn" style={{ gap: 6, padding: '0 8px' }} onClick={() => setUi(u => ({ ...u, sheet: 'wknote', noteDraft: w.note || '' }))}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>Note</button>
        </div>
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <div><div className="disp" style={{ fontSize: 34 }}>{P.dayName(w.wn, w.day)}</div><div className="muted" style={{ fontSize: 15 }}>{P.weekName(w.wn)} · {WEEK_NAMES[w.wn - 1]} · {progress}</div></div>
          <div className="num" style={{ fontSize: 40, lineHeight: 1 }}>{mmss(elapsed)}</div>
        </div>
        {!w.startedAt ? <button className="btn btn-p" onClick={() => { unlockAudio(); set(p => ({ wk: { ...p.wk, startedAt: Date.now() } })); }}>Start workout</button>
          : <><button className="btn btn-o" onClick={() => go('summary', { rest: null, wk: { ...w, finishedAt: Date.now() } })}>Finish workout</button>
            <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: 'restart' }))}>Restart workout</button></>}
      </div>
      <div className="scroll" style={{ gap: 10 }}>
        {P.weekNote(w.wn) && <div className="card" style={{ fontSize: 15, padding: '10px 12px' }}>{P.weekNote(w.wn)}</div>}
        {ui.reorder ? <Reorder key={tpl} custom={!!order}
          items={orderBlocks(w.ex, pairs, order).map(ix => ({ id: ix.join('_'), ss: !!ssGroup(w.ex, pairs, ix[0]), sec: w.ex[ix[0]].sec, names: [...new Set(ix.map(i => en(w.ex[i].swap || splitSide(w.ex[i].name).base)))] }))}
          onMove={(from, to) => setOrder((o, p) => moveBlock(p.wk.ex, ((p.ss || {})[tpl]) || [], o, from, to))}
          onReset={() => { setOrder(() => null); say('Order reset'); }} onDone={() => setUi(u => ({ ...u, reorder: false }))} /> : <>
        <div className="row between" style={{ gap: 10 }}><div className="muted" style={{ fontSize: 15 }}>{order ? 'Your order.' : 'Suggested order.'} Do them in any order you like.</div>
          <button className="btn" style={{ flexShrink: 0 }} onClick={() => setUi(u => ({ ...u, reorder: true }))}>Reorder</button></div>
        {listOrder(w.ex, pairs, order).map((i, pos, ord) => {
          const e = w.ex[i], sd = splitSide(e.name), st = exState(e), g = ssGroup(w.ex, pairs, i), prev = pos ? w.ex[ord[pos - 1]] : null;
          const mate = g ? pairs.find(p => p.includes(baseOf(e))).find(b => b !== baseOf(e)) : null, firstOf = g && (pos === 0 || !g.includes(ord[pos - 1]));
          return (<div key={i} style={{ display: 'contents' }}>
            {(!prev || prev.sec !== e.sec) && <div className="lbl" style={{ padding: '6px 2px 0' }}>{e.sec}</div>}
            {firstOf && <div className="lbl" style={{ padding: '4px 2px 0', color: '#FFD600' }}>Superset · no rest between</div>}
            <button className={'exrow' + (g ? ' ssex' : '')} style={g ? { borderLeft: '3px solid #FFD600' } : {}} onClick={() => go('exercise', { cur: i })}>
              <div className="num" style={{ fontSize: 22, width: 24, flexShrink: 0, color: '#A6A6AB' }}>{pos + 1}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="clamp2">{en(e.swap || sd.base)}</div>
                <div className="row" style={{ gap: 6, marginTop: 2, minWidth: 0 }}>{sd.side && <span className="sidetag">{sd.side}</span>}<span className="muted ellip" style={{ fontSize: 15 }}>{e.kind === 'check' ? e.plan[0] : <>{e.rows.filter(r => !r.skipped).length || e.rows.length} × {e.kind === 'kg' ? e.rows[0].reps : e.plan[0]} · {mate ? 'with ' + en(mate) : 'rest ' + (e.restSel || e.rest) + ' s'}</>}</span></div>
              </div>
              <span className="pill" style={st[1]}>{st[0]}</span>
            </button>
          </div>);
        })}</>}
      </div>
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
      if (r.skipped) { say('Set ' + (k + 1) + ' is skipped. Undo it from the ⋯ menu.'); return; }
      const will = !r.done, wv = num(r.w) || 0; let pr = null;
      if (will) unlockAudio();
      let jump = null;
      set(p => {
        const before = p.wk.ex[ci].prBest || 0, { info, ...out } = tickSet(p, ci, k, will, Date.now()), after = out.wk.ex[ci].prBest;
        if (will && after > before && after === wv) pr = wv;
        jump = info;
        return out;
      });
      if (jump) setUi(u => ({ ...u, sheet: null, effOpen: false, noteOpen: false, navN: u.navN + 1 }));
      const jmsg = () => { if (!jump) return null; const nsd = splitSide(w.ex[jump.to].name), nm = en(nsd.base) + (nsd.side ? ' ' + nsd.side : ''); return jump.sec ? (jump.end ? 'Round done · rest ' : 'Rest ') + fmtRest(jump.sec) + ', then ' + nm : 'Superset · now ' + nm; };
      try { will && navigator.vibrate && navigator.vibrate(35); } catch { /* none */ }
      setTimeout(() => say(pr ? 'New personal best: ' + en(sd.base) + ' ' + pr + ' kg' : jmsg() ? jmsg() : will && isCheck ? 'Done ✓' : will ? 'Set ' + (k + 1) + ' done · ' + (r.reps || 0) + (e.kind === 'sec' ? ' s' : ' reps') + (isKg ? ' × ' + kgT(wv) : '') : 'Set ' + (k + 1) + ' marked as not done', !!pr), 0);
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
    const askNow = askIdx != null, ax = askNow ? w.ex[askIdx] : e;
    const vid = e.meta?.video || ytUrl(sd.base);
    const isCheck = e.kind === 'check';
    const repsSpan = !isKg ? { gridColumn: 'span 2' } : {};
    // One bar, one row at the bottom: while the small timer runs it is time, stop and Next (or the felt question).
    const embed = tMin && !!(W || s.rest);
    const feltRow = askNow ? <div className="row" style={{ gap: 6 }}>{['easy', 'ok', 'hard'].map(f => <button key={f} className="chip grow tall" style={{ borderColor: FELT_COLOR[f], color: FELT_COLOR[f], fontWeight: 700 }} onClick={() => pickFelt(baseOf(ax), f)}>{f}</button>)}
          <button className="chip grow tall feltskip" onClick={() => setEx(askIdx, x => { x.feltSkip = true; return x; })}>Skip</button></div> : null;
    const nextBtn = nIdx != null ? <button className="btn btn-p nextbtn" onClick={() => go('exercise', { cur: nIdx })}><span className="col" style={{ minWidth: 0 }}><span style={{ fontSize: 14, fontWeight: 500, color: '#121212' }}>{gNext == null && ord.indexOf(nIdx) < opos ? 'Next unfinished' : 'Next'}</span><span className="ellip" style={{ fontSize: 17 }}>{en(splitSide(w.ex[nIdx].name).base)}</span></span><Chev dir="r" size={18} /></button>
          : <button className="btn btn-w" style={{ flexShrink: 0, minHeight: 56 }} onClick={() => go('summary', { rest: null, wk: { ...w, finishedAt: Date.now() } })}>Finish workout</button>;
    const bottomBar = (askNow ? <div className="nextbar askfelt" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
        {(g || []).filter(i => i !== askIdx && (w.felt || {})[baseOf(w.ex[i])]).map(i => { const b = baseOf(w.ex[i]), f = w.felt[b]; return <div key={i} className="feltprev" style={{ fontSize: 15, fontWeight: 600, color: FELT_COLOR[f] }}>✓ {en(b)}: {f}</div>; })}
        <div className="row between baseline"><div style={{ fontWeight: 700, fontSize: 17 }}>How did it feel?</div><div style={{ fontSize: 15, fontWeight: 600, textAlign: 'right' }}>{en(baseOf(ax))}{ax.rows.some(r => r.done && num(r.w) != null) ? ' · ' + kgT(ax.rows.filter(r => r.done && num(r.w) != null).slice(-1)[0].w) : ''}</div></div>
        {feltRow}
      </div> :
      <div className="nextbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="lbl">Exercise {opos + 1} of {w.ex.length} · {doneEx} done</div>
          <div className="ellip" style={{ fontWeight: 700, fontSize: 17 }}>{en(sd.base)}{sd.side ? ' · ' + sd.side : ''}</div>
          <div style={{ fontSize: 14, ...(openHere === 0 ? { color: '#30D158', fontWeight: 600 } : { color: '#A6A6AB' }) }}>{e.skipped || live === 0 ? 'Skipped' : e.rows.filter(r => r.done).length + ' of ' + live + ' sets done'}</div>
        </div>
        {nextBtn}
      </div>);
    if (embed) merged = askNow ? { felt: <div className="grow askfelt" style={{ minWidth: 0 }}><div className="ellip" style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>How did it feel? <span className="muted">{en(baseOf(ax))}</span></div>{feltRow}</div> } : { next: nextBtn };
    screen = (<>
      <TopBar left={<BackBtn label="Exercises" onClick={() => go('workout')} />} center={<div style={{ fontSize: 17, fontWeight: 700 }}>{P.dayName(w.wn, w.day)}</div>}
        right={<div className="clockpill"><span className="dot8" style={{ background: w.startedAt ? '#30D158' : '#4A4A4E' }} /><span className="num" style={{ fontSize: 20, lineHeight: 1 }}>{mmss(elapsed)}</span></div>} />
      <div className={'scroll ' + (ui.navN % 2 ? 'scrA' : 'scrB')} style={{ gap: 12 }} key={'ex' + ci}>
        <a className="media" href={vid} target="_blank" rel="noreferrer">
          <div className="playring"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></div>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Watch how it's done</div><div style={{ fontSize: 14, color: '#6B6B70' }}>Opens YouTube search for this exercise</div>
        </a>
        <div>
          <div className="disp" style={{ fontSize: 34 }}>{en(e.swap || sd.base)}</div>
          {sd.side && <div className="sidetag big">{sd.side}</div>}
          {e.swap && <div style={{ fontSize: 14, color: '#FF9F0A', marginTop: 4 }}>Swapped from {en(sd.base)} · result goes to its row in the Sheet</div>}
          {e.painNote && <div style={{ fontSize: 14, color: '#FF9F0A', marginTop: 4 }}>Last time you skipped this for pain or discomfort.</div>}
          <div className="muted" style={{ fontSize: 15, marginTop: 4 }}>How: {e.how}</div>
          {e.autoFrom ? <div className="autopct" style={{ fontSize: 15, marginTop: 4, color: '#FFD600' }}>{e.autoPct}% less than {fmt(e.autoFrom)} kg = {e.autoW} kg</div> : null}
        </div>
        {!isCheck && (g ? <div className="card col6 sscard" style={{ borderColor: '#FFD600', padding: '10px 12px' }}>
          <div className="row between baseline"><div className="lbl" style={{ color: '#FFD600' }}>Superset</div><button className="btn btn-g" style={{ minHeight: 36, padding: '0 10px' }} onClick={() => setUi(u => ({ ...u, sheet: 'ssPick' }))}>Change</button></div>
          {g.map((j, n) => { const x = w.ex[j], xs = splitSide(x.name), dn = x.rows.filter(r => r.done).length, lv = x.rows.filter(r => !r.skipped).length;
            return <button key={j} className={'ssrow' + (j === ci ? ' sson' : '')} onClick={() => j !== ci && go('exercise', { cur: j })}><span className="num" style={{ color: '#FFD600', width: 26 }}>{pairs.find(p => p.includes(baseOf(x)))?.indexOf(baseOf(x)) + 1 || n + 1}</span><span className="ellip" style={{ flex: 1, textAlign: 'left' }}>{en(xs.base)}{xs.side ? ' · ' + xs.side : ''}</span><span className="muted" style={{ fontSize: 14 }}>{dn}/{lv}</span></button>; })}
          <div className="muted" style={{ fontSize: 14 }}>{w.ex[g[0]].meta?.restEach ? 'Rest after each: ' + g.map(j => fmtRest(w.ex[j].restSel || w.ex[j].rest)).join(', ') + '.' : 'No rest between them. Rest ' + fmtRest(ssRest(w.ex, g)) + ' after each round.'}</div>
        </div> : <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: 'ssPick' }))}>+ Superset with…</button>)}
        <div className="row" style={{ gap: 8 }}>
          <button className="btn grow iconbtn" onClick={() => setUi(u => ({ ...u, sheet: 'swap', q: '' }))}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>Swap</button>
          <button className="btn grow iconbtn" onClick={() => setUi(u => ({ ...u, sheet: 'skip' }))}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5l9 7-9 7zM19 5v14" /></svg>{e.skipped ? 'Undo skip' : 'Skip exercise'}</button>
        </div>
        {(e.skipped || e.rows.some(r => r.done || r.skipped) || e.warm?.done || e.warm?.skipped) && <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: 'resetex' }))}>Reset exercise</button>}
        {!isCheck && (() => { const cw = isKg ? (e.rows.find(r => !r.done && !r.skipped) || e.rows.filter(r => r.done).slice(-1)[0] || e.rows[e.rows.length - 1])?.w : null, lf = lastFelt(e.prev, e.kind, cw);
          return lf ? <div className="card felthint" style={{ padding: '10px 12px', fontSize: 15 }}>Last time{isKg ? ' at ' + kgT(cw) : ''} it felt <b style={{ color: FELT_COLOR[lf.f] }}>{lf.f}</b> <span className="muted">({lf.date})</span></div> : null; })()}
        {e.variant !== null && <div className="col6"><div className="lbl">Variant</div><div className="row" style={{ gap: 6 }}>{['tuck', 'one leg', 'both'].map(v => <button key={v} className={'chip grow' + (e.variant === v ? ' chip-on' : '')} onClick={() => setEx(ci, x => { x.variant = x.variant === v ? '' : v; return x; })}>{v}</button>)}</div></div>}
        {isKg && <div className="grid2" style={{ gap: 8 }}>
          <div className="card" style={{ padding: '10px 12px' }}><div className="lbl">Previous</div><div className="num" style={{ fontSize: 30 }}>{e.prev?.w != null ? kgT(e.prev.w) : 'None'}</div><div className="muted" style={{ fontSize: 14 }}>{prevText(e.prev, P.bands ? kgT : undefined)}</div></div>
          {e.planW ? <div className="card" style={{ padding: '10px 12px' }}><div className="lbl">Program</div><div className="num" style={{ fontSize: 30 }}>{e.autoW ?? e.planW} kg</div><div style={{ fontSize: 14 }}>{e.base} × {e.rows[0]?.reps ?? ''} · last set yellow</div></div>
            : <div className="card" style={{ padding: '10px 12px' }}><div className="lbl">Program</div><div className="num" style={{ fontSize: 30 }}>{e.base} × {String(e.plan[0]).replace(' reps', '')}</div><div style={{ fontSize: 14 }}>{P.bands ? 'Pick your band' : 'Pick your weight'}</div></div>}
        </div>}

        {(() => { const n = timedNext(w, ci); return n && !running ? <button className="btn btn-p starttimer" onClick={() => beginSet(n, LEAD)}>▶ Start {fmtRest(n.sec)} timer · set {n.k + 1}</button> : null; })()}
        <div className="card col6" style={{ padding: 12 }}>
          <div className="row between" style={{ padding: '0 2px 4px' }}><div className="lbl">Sets</div><div className="muted" style={{ fontSize: 14 }}>{live === 0 ? 'All sets skipped' : left === 0 ? 'All sets logged' : left + ' of ' + live + ' sets left'}</div></div>
          <div className="setgrid sethead"><span>SET</span><span style={repsSpan}>{isCheck ? 'DO' : e.kind === 'sec' ? 'SECONDS' : 'REPS'}</span>{isKg && <span>{P.bands ? 'BAND' : 'KG'}</span>}<span>DONE</span><span /></div>
          {e.warm && (() => { const W = e.warm, ww = warmShown(e);
            return (<div>
              <div className={'setgrid setrow warmrow' + (W.done ? ' rowon' : '')} style={W.skipped ? { opacity: 0.5, background: '#121212' } : { background: W.done ? '#262628' : '#1C1C1E', borderLeft: '3px solid #FFD600' }}>
                <div className="num" style={{ fontSize: 22, color: '#FFD600', textAlign: 'center' }}>W</div>
                <div style={repsSpan}><input aria-label="Warm-up reps" className="setin" inputMode="numeric" enterKeyHint="done" onKeyDown={blurOnEnter} value={W.reps} onChange={ev => { const v = ev.target.value.replace(/[^0-9]/g, '').slice(0, 3); setEx(ci, x => { x.warm.reps = v; return x; }); }} /><div className="hint" style={{ color: '#FFD600' }}>warm-up</div></div>
                <div><input aria-label="Warm-up weight" className="setin" inputMode="decimal" enterKeyHint="done" onKeyDown={blurOnEnter} value={ww} onChange={ev => { const v = ev.target.value.replace(',', '.').replace(/[^0-9.]/g, '').slice(0, 6); setEx(ci, x => { x.warm.w = v; x.warm.manual = true; return x; }); }} /><div className="hint">~50%</div></div>
                <button className={'tick' + (W.done ? ' on' : '')} aria-label={W.done ? 'Warm-up done. Tap to undo' : 'Mark warm-up done'} onClick={() => { if (W.skipped || e.skipped) return; unlockAudio(); set(p => { const ex = p.wk.ex.map(y => structuredClone(y)); ex[ci].warm.done = !W.done; if (!W.done && !W.manual) { ex[ci].warm.w = ww; ex[ci].warm.fz = true; } if (W.done) ex[ci].warm.fz = false; return { wk: { ...p.wk, ex, startedAt: p.wk.startedAt || Date.now() } }; }); }}><Tick /></button>
                <button className="morebtn" style={{ fontSize: 13, fontWeight: 600, color: '#A6A6AB' }} aria-label={W.skipped ? 'Undo skip warm-up' : 'Skip warm-up'} onClick={() => setEx(ci, x => { x.warm.skipped = !x.warm.skipped; x.warm.done = false; return x; })}>{W.skipped ? 'Undo' : 'Skip'}</button>
              </div>
              {W.skipped && <div className="muted" style={{ fontSize: 14, padding: '0 0 4px 44px' }}>Warm-up skipped</div>}
            </div>); })()}
          {e.rows.map((r, k) => {
            const lastSet = isKg && k === lastIdx && k >= 1;
            const hint = isKg ? (k >= e.base ? 'extra set' : e.autoFrom && !r.manual ? e.autoPct + '% less' : lastSet ? 'last set' : e.prev && k === 0 ? 'last time' + (P.bands ? '' : ' ' + e.prev.w) : e.planW ? 'from program' : P.bands ? (r.w ? 'tap to change' : 'tap to pick') : 'kg') : e.plan[k] ? 'target ' + e.plan[k] : '';
            return (<div key={k}>
              <div className={'setgrid setrow' + (r.done ? ' rowon' : '')} style={r.skipped ? { opacity: 0.5, background: '#121212' } : { background: r.done ? '#262628' : '#1C1C1E' }}>
                <div className="num" style={{ fontSize: 22, color: '#A6A6AB', textAlign: 'center' }}>{k + 1}</div>
                <div style={repsSpan}>{isCheck ? <div style={{ fontSize: 17, fontWeight: 600, padding: '10px 4px' }}>{e.plan[0]}</div> : <><input aria-label={'Set ' + (k + 1) + ' reps'} className="setin" style={r.done ? { borderColor: '#4A4A4E', background: '#262628' } : {}} inputMode="numeric" enterKeyHint="done" onKeyDown={blurOnEnter} value={r.reps} onChange={ev => { const v = ev.target.value.replace(/[^0-9]/g, '').slice(0, 3); setEx(ci, x => { x.rows[k].reps = v; return x; }); }} /><div className="hint">{isKg ? 'target ' + String(e.plan[Math.min(k, e.plan.length - 1)] || '').replace(' reps', '') : hint}</div></>}</div>
                {isKg && P.bands && <div><button className="setin bandbtn" aria-label={'Set ' + (k + 1) + ' band: ' + (r.w ? kgT(r.w) : 'not picked')} style={lastSet && !r.done ? { borderColor: '#FFD600' } : {}} onClick={() => setUi(u => ({ ...u, sheet: 'band', setMore: k }))}>{r.w ? <><span className="banddots">{bandParts(r.w, P.bands).map(b => <i key={b.n} style={{ background: b.c }} />)}</span><span>{kgT(r.w)}</span></> : 'Pick'}</button>
                  <div className="hint" style={lastSet || k >= e.base ? { color: '#FF9F0A', fontWeight: 600 } : {}}>{hint}</div></div>}
                {isKg && !P.bands && <div><input aria-label={'Set ' + (k + 1) + ' weight'} className="setin" style={r.done ? { borderColor: '#4A4A4E', background: '#262628' } : lastSet ? { borderColor: '#FFD600' } : {}} inputMode="decimal" enterKeyHint="done" onKeyDown={blurOnEnter} value={r.w}
                  onFocus={() => { focusW.current = r.w; }}
                  onChange={ev => { const v = ev.target.value.replace(',', '.').replace(/[^0-9.]/g, '').slice(0, 6); setEx(ci, x => { x.rows[k].w = v; return x; }); }}
                  onBlur={ev => { const v = ev.target.value, from = focusW.current; focusW.current = null; if (from != null && String(from) !== String(v)) commitW(k, v, from); }} />
                  <div className="hint" style={lastSet || k >= e.base ? { color: '#FF9F0A', fontWeight: 600 } : {}}>{hint}</div></div>}
                <button className={'tick' + (r.done ? ' on' : '')} aria-label={r.done ? 'Set ' + (k + 1) + ' done. Tap to undo' : 'Mark set ' + (k + 1) + ' done'} onClick={() => toggle(k)}><Tick /></button>
                <button className="morebtn" aria-label={'More actions for set ' + (k + 1)} onClick={() => setUi(u => ({ ...u, sheet: 'setmore', setMore: k }))}><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></button>
              </div>
              {r.skipped && <div className="muted" style={{ fontSize: 14, padding: '0 0 4px 44px' }}>Set {k + 1} skipped · saved in history</div>}
            </div>);
          })}
          {!isCheck && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-g" onClick={() => setEx(ci, x => { const l = x.rows.filter(r => !r.skipped).slice(-1)[0] || x.rows[x.rows.length - 1]; x.rows.push({ w: l.w, reps: l.reps, done: false, manual: false }); return x; })}>+ Add set</button>
            {isKg && !P.bands && <button className="btn" style={{ borderStyle: 'dashed', borderColor: '#FF9F0A', color: '#FF9F0A' }} onClick={() => { const l = e.rows.filter(r => r.done).slice(-1)[0] || e.rows.filter(r => !r.skipped).slice(-1)[0] || e.rows[e.rows.length - 1], n = (num(l.w) || 0) + 5; setEx(ci, x => { x.rows.push({ w: fmt(n), reps: l.reps, done: false, manual: true }); return x; }); say('Added a set at ' + fmt(n) + ' kg'); }}>Felt easy? +5 kg set</button>}
          </div>}
        </div>
        {feltDone && feltCur && <div className="card col6 feltsaved"><div className="lbl">How did it feel?</div>{feltBox(feltName, feltCur)}</div>}

        {!isCheck && <div className={'restcard card col10' + (over ? ' restover' : '')}>
          <div className="row between baseline"><div className="lbl">Rest between sets</div><div className="muted" style={{ fontSize: 14 }}>Program: {fmtRest(e.rest)}</div></div>
          {!rs && <>
            <div className="grid5" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>{presets.map(sec => <button key={sec} className={'chip' + (!isCustom && sec === restSel ? ' chip-on' : '')} style={{ padding: 0 }} onClick={() => setEx(ci, x => { x.restSel = sec; x.restCustom = false; return x; })}>{fmtRest(sec)}</button>)}
              <button className={'chip' + (isCustom ? ' chip-on' : '')} style={{ padding: 0 }} onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = restSel; return x; })}>Custom</button></div>
            {isCustom && <div className="custombox"><button className="step wide" aria-label="15 seconds less" onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = Math.max(15, restSel - 15); return x; })}>−15 s</button><div className="num" style={{ fontSize: 34 }}>{fmtRest(restSel)}</div><button className="step wide" aria-label="15 seconds more" onClick={() => setEx(ci, x => { x.restCustom = true; x.restSel = Math.min(600, restSel + 15); return x; })}>+15 s</button></div>}
            <button className="btn btn-p" onClick={() => { unlockAudio(); set({ rest: { endAt: Date.now() + restSel * 1000, dur: restSel * 1000 } }); }}>Start {fmtRest(restSel)} rest</button>
          </>}
          {running && <>
            <div className="row between">
              <button className="step" style={{ width: 56 }} onClick={() => set(p => ({ rest: { ...p.rest, endAt: Math.max(Date.now() + 1000, p.rest.endAt - 15000) } }))}>−15</button>
              <div className="ringwrap">
                <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}><circle cx="66" cy="66" r="58" fill="none" stroke="#262628" strokeWidth="10" /><circle className="ringfg" cx="66" cy="66" r="58" fill="none" stroke="#F2F2F2" strokeWidth="10" strokeLinecap="round" strokeDasharray="364.4" style={{ strokeDashoffset: ringOff }} /></svg>
                <div className={'num restnum' + (rs.endAt - now <= 5000 ? ' pulse' : '')} style={{ fontSize: 40, lineHeight: 1, position: 'relative' }}>{mmss(rs.endAt - now)}</div>
              </div>
              <button className="step" style={{ width: 56 }} onClick={() => set(p => ({ rest: { ...p.rest, endAt: p.rest.endAt + 15000, dur: Math.max(p.rest.dur || 0, p.rest.endAt + 15000 - Date.now()) } }))}>+15</button>
            </div>
            <button className="btn" onClick={() => minimise(false)}>Full screen</button>
            <button className="btn" onClick={() => set({ rest: null })}>Stop rest, I'm ready</button>
          </>}
          {over && <div className="row between"><div className="tstate" style={{ fontWeight: 700 }}><span className="tdot" aria-hidden="true" style={{ background: '#FF9F0A' }} />Rest over. Next set!</div><button className="btn" onClick={() => set({ rest: null })}>OK</button></div>}
        </div>}

        {!ui.effOpen ? <button className="btn row between" style={{ textAlign: 'left' }} onClick={() => setUi(u => ({ ...u, effOpen: true }))}><span>Effort (RPE / RIR)</span><span className="muted" style={{ fontWeight: 500, fontSize: 15 }}>{e.effort ? 'RPE ' + e.effort + ' · RIR ' + (10 - e.effort) : 'Not logged'} ›</span></button>
          : <div className="card col10">
            <div className="row between"><div className="lbl">Effort on your hardest set</div><button className="btn btn-g" onClick={() => setUi(u => ({ ...u, effOpen: false }))}>Done</button></div>
            <div className="row" style={{ gap: 6 }}>{['RPE', 'RIR'].map(m => <button key={m} className={'chip' + (ui.effMode === m ? ' chip-on' : '')} onClick={() => setUi(u => ({ ...u, effMode: m }))}>{m}</button>)}</div>
            <div className="grid5">{[6, 7, 8, 9, 10].map(v => <button key={v} className={'chip' + (e.effort === v ? ' chip-on' : '')} aria-pressed={e.effort === v} style={{ padding: 0, fontSize: 17, ...(e.effort === v ? { borderColor: '#FFD600', background: '#FFD600', color: '#121212', fontWeight: 700 } : {}) }} onClick={() => setEx(ci, x => { x.effort = v; return x; })}>{e.effort === v ? '✓ ' : ''}{ui.effMode === 'RPE' ? v : v === 6 ? '4+' : 10 - v}</button>)}</div>
            <div className="muted" style={{ fontSize: 14 }}>{e.effort ? (ui.effMode === 'RPE' ? 'RPE ' + e.effort : 'RIR ' + (10 - e.effort)) + ': ' + RPE_TEXT[e.effort] : ui.effMode === 'RPE' ? 'RPE: how hard your hardest set felt, from 6 (easy) to 10 (max).' : 'RIR: reps in reserve, how many more reps you could have done.'}</div>
          </div>}

        {ui.noteOpen ? <div className="card col10">
          <label className="lbl" htmlFor="exnote">Note for this exercise</label>
          <textarea id="exnote" className="in" rows="4" autoFocus placeholder="e.g. left shoulder felt tight, use the narrow grip next time" value={ui.noteDraft} onChange={ev => setUi(u => ({ ...u, noteDraft: ev.target.value }))} style={{ fontSize: 17, lineHeight: 1.4, resize: 'vertical' }} />
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => setUi(u => ({ ...u, noteOpen: false }))}>Cancel</button><button className="btn btn-p" onClick={() => { const v = ui.noteDraft.trim(); setEx(ci, x => { x.note = v; return x; }); setUi(u => ({ ...u, noteOpen: false })); if (v) say('Note saved'); }}>Save note</button></div>
        </div> : e.note ? <div className="card row between" style={{ alignItems: 'flex-start', gap: 10, padding: '12px 14px' }}><div><div className="lbl" style={{ marginBottom: 4 }}>Note</div><div style={{ fontSize: 17, whiteSpace: 'pre-line' }}>{e.note}</div></div><button className="btn btn-g" onClick={() => setUi(u => ({ ...u, noteOpen: true, noteDraft: e.note }))}>Edit</button></div>
          : <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setUi(u => ({ ...u, noteOpen: true, noteDraft: '' }))}>+ Add note</button>}
      </div>
      {embed ? null : bottomBar}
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
        {LIB.filter(l => l.name !== sd.base && (l.name + ' ' + en(l.name)).toLowerCase().includes((ui.q || '').toLowerCase())).slice(0, 8).map(l => <button key={l.name} className="btn" style={{ textAlign: 'left' }} onClick={() => { setEx(ci, x => { x.swap = l.name; return x; }); setUi(u => ({ ...u, sheet: null })); say('Swapped to ' + en(l.name)); }}>{en(l.name)}</button>)}
        <button className="btn btn-g" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Cancel</button>
      </div></div>}
      {ui.sheet === 'ssPick' && (() => { const me = baseOf(e), mine = pairs.find(p => p.includes(me));
        const opts = [...new Set(w.ex.filter(x => x.kind !== 'check' && baseOf(x) !== me).map(baseOf))];
        return <div className="sheetbg" onClick={() => setUi(u => ({ ...u, sheet: null }))}><div className="sheet" onClick={ev => ev.stopPropagation()}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Superset {en(sd.base)} with</div>
          <div className="muted" style={{ fontSize: 15 }}>Tap one or more exercises (tap again to take one out). Saved for {P.dayTag(w.wn, w.day)} in every week.</div>
          <div className="col6" style={{ maxHeight: '45vh', overflowY: 'auto' }}>{opts.map(b => { const other = pairs.find(p => p.includes(b)), on = mine && mine.includes(b);
            return <button key={b} className={'btn' + (on ? ' chip-on' : '')} style={{ textAlign: 'left', ...(on ? { borderColor: '#FFD600', color: '#FFD600' } : {}) }} onClick={() => { setPairs(ps => toggleInGroup(ps, me, b)); say(on ? en(b) + ' removed from the superset' : 'Superset: ' + [...(mine || [me]).filter(x => x !== b), b].map(en).join(' + ')); }}>
              <div>{en(b)}{on ? ' ✓' : ''}</div>{other && !on && <div className="muted" style={{ fontSize: 13 }}>now with {other.filter(o => o !== b).map(en).join(' + ')}</div>}</button>; })}</div>
          {mine && <button className="btn" onClick={() => { setPairs(ps => leaveGroup(ps, me)); setUi(u => ({ ...u, sheet: null })); say(en(me) + ' left the superset'); }}>Take {en(sd.base)} out of the superset</button>}
          <button className="btn btn-p" onClick={() => setUi(u => ({ ...u, sheet: null }))}>Done</button>
        </div></div>; })()}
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
    const untouched = w.ex.filter(x => !x.skipped && x.rows.every(r => !r.done && !r.skipped)).length;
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
    screen = (<>
      <div className="scroll">
        <div style={{ textAlign: 'center', paddingTop: 12 }}>
          <div className="lbl rise">Workout complete</div>
          <div className="rise disp" style={{ fontSize: 34 }}>{P.weekName(w.wn)} · {P.dayName(w.wn, w.day)}</div>
          <div className="popin xpbadge">+{xpEarned} XP</div>
        </div>
        {newPrs.length > 0 && <>{Array.from({ length: 18 }, (_, k) => <div key={k} className="confetti" style={{ left: ((k * 53) % 100) + '%', background: ['#FF2B4A', '#FFD600', '#30D158', '#F2F2F2', '#FF9F0A'][k % 5], animationDelay: ((k * 7) % 10) / 10 + 's' }} />)}
          <div className="card popin" style={{ background: '#262628', borderColor: '#FFD600', color: '#FF9F0A', textAlign: 'center' }}><div style={{ fontWeight: 700, fontSize: 18 }}>New personal best</div><div style={{ fontSize: 15 }}>{newPrs.map(q => q.ex + ' ' + q.val).join(', ')}</div></div></>}
        <div className="rise2 grid3">
          {[[mmss(elapsed), 'duration'], [setsDone, 'sets done'], [newPrs.length, 'new PRs']].map(([v, l]) => <div key={l} className="card" style={{ textAlign: 'center', padding: 12 }}><div className="num" style={{ fontSize: 28 }}>{v}</div><div className="muted" style={{ fontSize: 14 }}>{l}</div></div>)}
        </div>
        {!P.results && (() => { const names = [...new Set(w.ex.filter(x => x.kind !== 'check').map(x => x.meta?.base || splitSide(x.name).base))], felt = w.felt || {};
          return <div className="card rise3 col6">
            <div className="row between baseline"><div className="lbl">How did it feel?</div><div className="muted" style={{ fontSize: 14 }}>Tap to pick</div></div>
            {names.map(nm => <div key={nm} className="col" style={{ gap: 6, paddingTop: 6, borderTop: '1px solid #3A3A3D' }}><span style={{ fontWeight: 600 }}>{nm}</span>
              {feltBox(nm, felt[nm])}</div>)}
          </div>; })()}
        {P.results && <div className="card rise3 col6">
          <div className="row between baseline"><div className="lbl">Napravio?</div><div className="muted" style={{ fontSize: 14 }}>Tap a result to change it</div></div>
          {w.ex.map((x, i) => { const r = result(x), sd = splitSide(x.name), fin = x.rows.filter(q => q.done).slice(-1)[0];
            return <div key={i} className="row between" style={{ gap: 8, minHeight: 44 }}><span style={{ minWidth: 0 }}>{en(sd.base)}{sd.side ? ' (' + sd.side[0] + ')' : ''}</span><button className="pill big" style={RES_BADGE[r]} aria-label={'Result ' + RES_LABEL[r] + '. Tap to change'} onClick={() => setEx(i, y => { y.res = RES_NEXT[r]; return y; })}>{RES_LABEL[r]}{fin ? ' · ' + (x.kind === 'kg' ? fin.w : fin.reps) : ''}</button></div>; })}
        </div>}
        <div className="card col10">
          <div className="lbl">Google Sheet</div>
          {!P.results ? <div style={{ fontSize: 15, color: '#C7C7CC' }}>{s.settings.url ? <>Save writes this session to tabs <b>Program</b> and <b>Log</b>. Every row is checked by exercise name first.</> : <>Sheet sync is not set up (Profile).</>}</div> : <>
          <div style={{ fontSize: 15, color: '#C7C7CC' }}>{s.settings.url ? <>Save writes this day to tab <b>{SHEET_TAB}</b> from cell <b>{cell}</b>. Every row is checked by exercise name first.</> : <>Sheet sync is not set up. Copy and paste into tab <b>{SHEET_TAB}</b>, cell <b>{cell}</b>.</>}</div>
          <button className="btn" onClick={() => { const t = sheetText(w, WEEKS); navigator.clipboard?.writeText(t).then(() => say('Copied. Paste it in ' + SHEET_TAB + ', cell ' + cell), () => setUi(u => ({ ...u, copied: t }))); }}>Copy results</button>
          {ui.copied && <><label className="lbl" htmlFor="exptxt">Copy didn't work here. Select this text and copy it</label><textarea id="exptxt" className="in" rows="4" readOnly value={ui.copied} style={{ fontSize: 14 }} /></>}
          </>}
        </div>
        {untouched > 0 && <div className="card" style={{ borderColor: '#FF9F0A', fontSize: 15 }}>{untouched} exercises were never opened. They are saved as {P.results ? 'NE' : 'not done'}.</div>}
        <label className="lbl" htmlFor="wknote">Workout note</label>
        <textarea id="wknote" className="in" rows="3" placeholder="How did it go?" onFocus={ev => { const el = ev.target; setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }} value={w.note} onChange={ev => set(p => ({ wk: { ...p.wk, note: ev.target.value } }))} />
        <button className="btn btn-p" onClick={save}>Save and close</button>
        <button className="btn btn-g" onClick={() => go('workout', { wk: { ...w, finishedAt: null } })}>Back to workout</button>
      </div>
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
    const Head = ({ t, f, big }) => <div className="col" style={{ gap: 4 }}><div className="row between"><div className="lbl">Plan {t.n}</div><Pill f={f} /></div><div className="disp" style={{ fontSize: big ? 44 : 32 }}>{short(t)}</div></div>;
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
              {f.total > 0 && <div className="row" style={{ gap: 10, alignItems: 'center', marginTop: 4 }}><div className="bar grow" style={{ height: 6 }}><div style={{ height: 6, width: Math.round((f.done / f.total) * 100) + '%' }} /></div><div className="muted num" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{f.done}/{f.total} days</div></div>}
            </button>); })}</div>
          {pid !== 'arnold' && s.settings.url && <button className="btn" disabled={ui.busy === 'plans'} onClick={look}>{ui.busy === 'plans' ? 'Looking in the Sheet…' : 'Look for new plans'}</button>}
        </div>
        <Nav />
      </>);
    } else if (openT.tab !== P.tab) {
      const f = infoOf(openT), q = f.Q, held = f.state === 'paused';
      screen = (<>
        <TopBar left={<BackBtn label="Plans" onClick={() => setUi(u => ({ ...u, planOpen: null }))} />} center={<div style={{ fontSize: 17, fontWeight: 700 }}>Plan {openT.n}</div>} right={<span />} />
        <div className="scroll">
          <div className="card col6"><Head t={openT} f={f} big /><div className="muted" style={{ fontSize: 15 }}>{facts(openT, f)}</div>{q?.focus && <div style={{ fontSize: 15, color: '#C7C7CC' }}>{q.focus}</div>}{f.total > 0 && <div className="muted" style={{ fontSize: 14 }}>{f.done} of {f.total} days done</div>}</div>
          <button className="btn btn-p" onClick={() => { setToast(null); setUi(u => ({ ...u, sheet: 'plan', planTo: openT })); }}>{held ? 'Resume this plan' : 'Start this plan'}</button>
          {q?.weeks?.[0] && <><div className="lbl" style={{ marginTop: 6 }}>{q.weekName(1)}</div>
          {q.weeks[0].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)); return (
            <button key={d} className="card col6" style={{ padding: '12px 16px', cursor: 'pointer' }} onClick={() => go('planday', { pd: { tab: openT.tab, n: 1, d, back: 'plans' } })}><div className="row between"><div style={{ fontWeight: 600 }}>{q.dayName(1, d)}</div><div className="muted row" style={{ fontSize: 14, gap: 4 }}>{ex.length} exercises<Chev dir="r" size={16} /></div></div>
              <div className="muted" style={{ fontSize: 14 }}>{ex.map(r => en(splitSide(r[0]).base)).join(' · ')}</div></button>); })}</>}
        </div>
        <Nav />
        {planSheet}
      </>);
    } else {
    screen = (<>
      <TopBar left={<BackBtn label="Plans" onClick={() => setUi(u => ({ ...u, planOpen: null }))} />} center={<div style={{ fontSize: 17, fontWeight: 700 }}>Plan {openT.n}</div>} right={<span />} />
      <div className="scroll">
        <button className="card col6" style={{ borderColor: '#6B6B70', cursor: 'pointer' }} onClick={() => go('preview', { pvWeek: w.wn })}>
          <div className="lbl" style={{ color: '#30D158' }}>Active program</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{P.subtitle}</div>
          <div className="muted" style={{ fontSize: 15 }}>{P.nWeeks} {P.nWeeks === 1 ? 'week' : 'weeks'} · {P.nDays} days a week · now {P.weekName(w.wn)} · {daysDone} of {ALL_KEYS.length} days done{daysSkip ? ' · ' + daysSkip + ' skipped' : ''}</div>
          <div className="bar"><div style={{ width: Math.round(((daysDone + daysSkip) / ALL_KEYS.length) * 100) + '%' }} /></div>
        </button>
        <div className="lbl" style={{ marginTop: 6 }}>{P.weekName(w.wn)} · days</div>
        {WEEKS[w.wn - 1].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)), k = dayKey(w.wn, d); return (
          <button key={d} className="card row between" style={{ padding: '12px 16px', cursor: 'pointer', gap: 8 }} onClick={() => go('planday', { pd: { tab: P.tab, n: w.wn, d, back: 'plans' } })}>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{P.dayName(w.wn, d)}{isDone(k) ? ' ✓' : isSkip(k) ? ' · skipped' : ''}</div><div className="muted ellip" style={{ fontSize: 14 }}>{ex.map(r => en(splitSide(r[0]).base)).join(' · ')}</div></div>
            <span style={{ flexShrink: 0, display: 'flex', color: '#A6A6AB' }}><Chev dir="r" size={20} /></span></button>); })}
        <div className="lbl" style={{ marginTop: 6 }}>Weeks</div>
        {WEEK_NAMES.map((nm, i) => { const n = i + 1, dn = DAYS.filter(d => isDone(dayKey(n, d))).length, sk = DAYS.filter(d => isSkip(dayKey(n, d))).length, all = dn + sk === P.nDays; return (
          <button key={n} className="card row between" style={{ padding: '12px 16px', cursor: 'pointer' }} onClick={() => go('preview', { pvWeek: n })}>
            <div><div style={{ fontWeight: 600 }}>{P.weekName(n)} · {nm}</div><div className="muted" style={{ fontSize: 14 }}>{dn} of {P.nDays} days done{sk ? ' · ' + sk + ' skipped' : ''}</div></div>
            <span className="pill" style={all ? { background: '#262628', color: '#30D158' } : n === w.wn ? { background: '#262628', color: '#FF9F0A' } : { background: '#262628', color: '#A6A6AB' }}>{all ? 'Done' : n === w.wn ? 'Current' : 'Planned'}</span>
          </button>); })}
        {P.id === 'arnold' && P.tab === 'Ciklus 1' && <><div className="lbl" style={{ marginTop: 6 }}>Finished</div>
        <div className="card row between" style={{ padding: '12px 16px' }}><div><div style={{ fontWeight: 600 }}>Tjedan 0 · Testiranje</div><div className="muted" style={{ fontSize: 14 }}>Test week · results in the Sheet</div></div><span className="pill" style={{ background: '#262628', color: '#30D158' }}>Done</span></div></>}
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
        <div><div className="lbl">{Q?.subtitle} · {Q?.weekName(n)}</div><div className="disp" style={{ fontSize: 40 }}>{Q?.dayName(n, d)}</div></div>
        {D ? D.rows.map((r, i) => { if (typeof r === 'string') { return <div key={i} className="lbl" style={{ marginTop: 6 }}>{r}</div>; }
          const sd = splitSide(r[0]); if (isFollower(sd.side)) return null;
          const sets = r[3], first = typeof sets[0] === 'object' ? sets[0].label : sets[0], rest = Math.round((parseFloat(r[2]) || 1) * 60);
          return <div key={i} className="card col6" style={{ padding: '12px 16px' }}>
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
        <div className="grid3">{[[String(P.nDays), 'days / week'], [String(P.nWeeks), 'weeks'], [P.minutes, 'min / workout']].map(([v, l]) => <div key={l} className="card" style={{ textAlign: 'center', padding: 10 }}><div className="num" style={{ fontSize: 24 }}>{v}</div><div className="muted" style={{ fontSize: 14 }}>{l}</div></div>)}</div>
        {WEEKS[n - 1].map((D, d) => { const ex = D.rows.filter(r => typeof r !== 'string' && !isFollower(splitSide(r[0]).side)); return (
          <div key={d} className="card col" style={{ padding: '12px 16px' }}>
            <div className="row between baseline" style={{ paddingBottom: 6, cursor: 'pointer' }} onClick={() => go('planday', { pd: { tab: P.tab, n, d, back: 'preview' } })}><div style={{ fontWeight: 700, fontSize: 17 }}>{P.dayName(n, d)}{isDone(dayKey(n, d)) ? ' ✓' : isSkip(dayKey(n, d)) ? ' · skipped' : ''}</div><div className="muted row" style={{ fontSize: 14, gap: 4 }}>{ex.length} exercises<Chev dir="r" size={16} /></div></div>
            {ex.map((r, i) => <div key={i} className="row between" style={{ minHeight: 38, borderTop: '1px solid #3A3A3D', gap: 8 }}><span style={{ minWidth: 0 }}>{en(splitSide(r[0]).base)}</span><span className="num" style={{ fontSize: 17, color: '#C7C7CC', flexShrink: 0 }}>{planLbl(r[3].length, typeof r[3][0] === 'object' ? r[3][0].label : r[3][0])}</span></div>)}
            {(() => { const k = dayKey(n, d), past = isDone(k) && pastOf(n, d), sh = isSkip(k) && s.history.find(h => h.skip && inPlan(h) && h.key === k), busy = w.startedAt && w.wn === n && w.day === d; return <div className="row" style={{ gap: 10, marginTop: 10 }}>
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
    const items = LIB.filter(l => (l.name + ' ' + en(l.name)).toLowerCase().includes(q) && (f === 'All' || l.days.includes(f)));
    screen = (<>
      <div className="scroll">
        <div className="disp" style={{ fontSize: 34, paddingTop: 4 }}>Exercises</div>
        <input className="in" placeholder={'Search ' + LIB.length + ' exercises'} value={s.libQ || ''} onChange={ev => set({ libQ: ev.target.value })} />
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{['All', ...P.dayTags].map(x => <button key={x} className={'chip' + (f === x ? ' chip-on' : '')} onClick={() => set({ libF: x })}>{x}</button>)}</div>
        {items.map(l => (
          <button key={l.name} className="exrow" style={{ padding: '10px 12px', minHeight: 56 }} onClick={() => go('exDetail', { det: l.name })}>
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
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{l.days.map(x => <span key={x} className="tag">{x}</span>)}{l.sides && <span className="tag">{P.sides[0].toUpperCase() + P.sides.slice(1)}</span>}</div>
        <div className="card"><div className="lbl" style={{ marginBottom: 8 }}>How to</div><div style={{ fontSize: 17, lineHeight: 1.45 }}>{l.how}</div></div>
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
        <div style={{ background: '#1C1C1E', border: '1px solid #FF9F0A', borderRadius: 12, padding: '10px 12px', fontSize: 14 }}>Later phase. Sample creators.</div>
        <input className="in" placeholder="Search trainers and creators" value={s.mkQ || ''} onChange={ev => set({ mkQ: ev.target.value })} />
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{['All', 'Personal trainers', 'Influencers'].map(x => <button key={x} className={'chip' + (f === x ? ' chip-on' : '')} onClick={() => set({ mkF: x })}>{x}</button>)}</div>
        {items.map(c => (
          <button key={c[0]} className="exrow" style={{ borderRadius: 16, padding: 14, minHeight: 72 }} onClick={() => say(c[0] + ': programs come in a later phase')}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, background: '#262628', color: c[4] }}>{c[0].split(' ').map(x => x[0]).join('').slice(0, 2)}</div>
            <div style={{ flex: 1, minWidth: 0 }}><div className="ellip" style={{ fontWeight: 700, fontSize: 17 }}>{c[0]}</div><div className="muted" style={{ fontSize: 14 }}>{c[2]}</div><div style={{ marginTop: 6 }}><span className="tag" style={{ color: c[1] === 'Influencer' ? '#FF9F0A' : '#30D158' }}>{c[1]}</span></div></div>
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
          {h.note && <div className="card"><div className="lbl">Note</div><div style={{ fontSize: 16 }}>{h.note}</div></div>}
          {items.map((x, i) => (<div key={i} className="card col pastex" style={{ padding: '12px 16px', gap: 4 }}>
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
        <div className="card col10">
          <div className="lbl">Person</div>
          <div className="row" style={{ gap: 6 }}>{PEOPLE.map(([id, nm]) => <button key={id} className={'chip grow' + (id === pid ? ' chip-on' : '')} onClick={() => { if (id !== pid) onSwitch(id); }}>{nm}</button>)}</div>
          <div className="muted" style={{ fontSize: 14 }}>Each person has their own program, history and Sheet on this phone.</div>
        </div>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div style={{ fontWeight: 600 }}>Rest timer sound</div><div className="row" style={{ gap: 6 }}>{['Beep', 'Off'].map(l => <button key={l} className={'chip' + (st.sound === l ? ' chip-on' : '')} onClick={() => set({ settings: { ...st, sound: l } })}>{l}</button>)}</div></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 10, marginTop: 10, borderTop: '1px solid #3A3A3D' }}><div><div style={{ fontWeight: 600 }}>Ask how it felt after each exercise</div><div className="muted" style={{ fontSize: 14 }}>Off: only at the end of the workout</div></div><div className="row" style={{ gap: 6 }}>{['On', 'Off'].map(l => <button key={l} aria-label={'Ask after each exercise ' + l} className={'chip' + ((askEach ? 'On' : 'Off') === l ? ' chip-on' : '')} onClick={() => set({ settings: { ...st, askEach: l === 'On' } })}>{l}</button>)}</div></div>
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
        const nm = y => { const d = splitSide(y.name); return en(y.swap || d.base) + (d.side ? ' · ' + d.side : ''); };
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
        if (tMin) return <div className={'timermini t-' + mode} aria-label="Timer, pull up for full screen" {...dragOn(-1)}>
          <div className="grab" /><div className="row" style={{ gap: 10, width: '100%' }}>
            <div className="num minitime" aria-label={title + ' ' + time}>{time}</div>
            {merged?.felt || <>
              {!merged && <div className="grow" style={{ minWidth: 0 }}><div className="lbl tstate">{dot}{title}</div><div className="ellip" style={{ fontSize: 15, fontWeight: 600 }}>{name}</div></div>}
              <button className="btn ministop" aria-label="Stop timer" onClick={() => set(W ? { work: null } : { rest: null })}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2.5" fill="currentColor" /></svg></button>
              {merged?.next}</>}
          </div>
        </div>;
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
            <div className="row" style={{ gap: 10 }}><button className="step" aria-label="One rep less" onClick={() => put(String(Math.max(0, (val ?? guess) - 1)))}>−</button>
              <input className="setin grow" aria-label="Reps done" inputMode="numeric" enterKeyHint="done" placeholder={String(guess)} onKeyDown={blurOnEnter} value={fx.rows[f.k].reps} onChange={ev => put(ev.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />
              <button className="step" aria-label="One rep more" onClick={() => put(String(val == null ? guess : val + 1))}>+</button></div></div>}
          {fi != null && <div className="card col8 timerfelt" style={{ width: '100%', padding: 12 }}><div className="lbl">How did it feel? · {nm(w.ex[fi])}</div>
            <div className="row" style={{ gap: 6 }}>{['easy', 'ok', 'hard'].map(v => <button key={v} className="chip grow tall" style={{ borderColor: FELT_COLOR[v], color: FELT_COLOR[v], fontWeight: 700 }} onClick={() => pickFelt(baseOf(w.ex[fi]), v)}>{v}</button>)}</div></div>}
          <div className="row" style={{ gap: 10, width: '100%' }}>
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
