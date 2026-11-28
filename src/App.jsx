import { useEffect, useRef, useState } from 'react';
import { WEEKS, WEEK_NAMES, SHEET_TAB, dayKey, makeWorkout, result, sheetRows, sheetText, nextDay, updateLog, splitSide, num, fmt } from './logic.js';

const KEY = 'gym_v1';
const RES_NEXT = { DA: 'NE', NE: 'POVECAO', POVECAO: 'DA' };
const RES_LABEL = { DA: 'DA', NE: 'NE', POVECAO: 'POVEĆAO' };

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch { /* fresh start */ }
  return { v: 1, wn: 1, day: 0, wk: makeWorkout(1, 0), done: {}, drafts: {}, log: {}, history: [], view: 'home', cur: 0, rest: null, settings: { url: '', token: '' } };
}
const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const today = () => { const d = new Date(); return d.getDate() + '.' + (d.getMonth() + 1) + '.'; };

async function postToSheet(settings, item) {
  if (!settings.url || !settings.token) throw new Error('Upis u tablicu nije postavljen (Postavke).');
  const res = await fetch(settings.url, { method: 'POST', body: JSON.stringify({ token: settings.token, tab: SHEET_TAB, cell: item.cell, rows: item.rows }) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Greška u tablici');
  return j;
}

export default function App() {
  const [s, setS] = useState(load);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState('');
  const beeped = useRef(null);
  const set = patch => setS(p => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) }));

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full */ } }, [s]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.view, s.cur]);

  // rest timer end: vibrate once
  useEffect(() => {
    if (s.rest && now >= s.rest.endAt && beeped.current !== s.rest.endAt) {
      beeped.current = s.rest.endAt;
      try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch { /* no vibration */ }
    }
  }, [now, s.rest]);

  // retry unsynced workouts when online or on open
  const syncing = useRef(false);
  const syncPending = async (st = s) => {
    if (syncing.current || !st.settings.url) return;
    const pending = st.history.filter(h => !h.synced);
    if (!pending.length) return;
    syncing.current = true;
    for (const h of pending) {
      try { await postToSheet(st.settings, h); set(p => ({ history: p.history.map(x => (x.ts === h.ts ? { ...x, synced: true, err: '' } : x)) })); }
      catch (e) { set(p => ({ history: p.history.map(x => (x.ts === h.ts ? { ...x, err: e.message } : x)) })); }
    }
    syncing.current = false;
  };
  useEffect(() => { syncPending(); const f = () => syncPending(); window.addEventListener('online', f); return () => window.removeEventListener('online', f); }, [s.settings.url]); // eslint-disable-line

  const w = s.wk;
  const setEx = (i, fn) => set(p => { const ex = p.wk.ex.map((x, j) => (j === i ? fn(structuredClone(x)) : x)); return { wk: { ...p.wk, ex } }; });

  const openDay = (wn, d) => set(p => {
    if (wn === p.wk.wn && d === p.wk.day) return { view: 'workout' };
    const drafts = { ...p.drafts, [dayKey(p.wk.wn, p.wk.day)]: p.wk };
    const k = dayKey(wn, d), wk = drafts[k] || makeWorkout(wn, d, p.log); delete drafts[k];
    return { wk, wn, day: d, drafts, cur: 0, view: 'workout', rest: null };
  });

  const exState = x => {
    const dn = x.rows.filter(r => r.done).length;
    if (x.skipped) return ['Preskočeno', 'st-skip'];
    if (!dn) return ['Nije počelo', 'st-new'];
    if (dn >= x.base) return ['Gotovo', 'st-done'];
    return [dn + '/' + x.base, 'st-prog'];
  };

  // ---------- screens ----------
  const Header = ({ left, title, right }) => (
    <header className="top"><div className="top-l">{left}</div><div className="top-t">{title}</div><div className="top-r">{right}</div></header>
  );
  const Back = ({ to, label = 'Natrag' }) => <button className="link" onClick={() => set({ view: to })}>‹ {label}</button>;

  const RestBar = () => {
    if (!s.rest) return null;
    const left = s.rest.endAt - now, over = left <= 0;
    return (
      <div className={'rest ' + (over ? 'rest-over' : '')}>
        <div><div className="lbl">{over ? 'Odmor gotov' : 'Odmor'}</div><div className="num big">{over ? '0:00' : mmss(left)}</div></div>
        <div className="row gap">
          {!over && <button className="chip" onClick={() => set(p => ({ rest: { ...p.rest, endAt: p.rest.endAt + 30000 } }))}>+30 s</button>}
          <button className="chip" onClick={() => set({ rest: null })}>{over ? 'Zatvori' : 'Preskoči'}</button>
        </div>
      </div>
    );
  };

  let body;
  if (s.view === 'home') {
    const cur = w, doneN = [0, 1, 2, 3].filter(d => s.done[dayKey(cur.wn, d)]).length;
    const pend = s.history.filter(h => !h.synced).length;
    body = (<>
      <Header title="GYM" right={<button className="link" onClick={() => set({ view: 'settings' })}>Postavke</button>} />
      <main className="pad col">
        <div className="card col">
          <div className="lbl">Ciklus 1 · Tjedan {cur.wn} · {WEEK_NAMES[cur.wn - 1]}</div>
          <div className="h1">Dan {cur.day + 1}</div>
          <div className="muted">{cur.ex.length} vježbi · {doneN} od 4 dana ovaj tjedan</div>
          <button className="btn btn-p" onClick={() => set({ view: 'workout' })}>{cur.startedAt ? 'Nastavi trening' : 'Otvori trening'}</button>
        </div>
        <div className="card col">
          <div className="lbl">Tjedni</div>
          <div className="grid5">{[1, 2, 3, 4, 5].map(n => {
            const dn = [0, 1, 2, 3].filter(d => s.done[dayKey(n, d)]).length;
            return <button key={n} className={'chip tall ' + (n === cur.wn ? 'on' : '')} onClick={() => openDay(n, [0, 1, 2, 3].find(d => !s.done[dayKey(n, d)]) ?? 0)}><b>T{n}</b><small>{dn}/4</small></button>;
          })}</div>
        </div>
        <button className="card row between" onClick={() => set({ view: 'history' })}>
          <span>Povijest treninga</span><span className={pend ? 'warn' : 'muted'}>{pend ? pend + ' čeka upis' : s.history.length + ' spremljeno'}</span>
        </button>
        {!s.settings.url && <button className="card warnbox" onClick={() => set({ view: 'settings' })}>Upis u Google tablicu još nije postavljen. Dotakni za postavke.</button>}
      </main>
    </>);
  } else if (s.view === 'workout') {
    const el = w.startedAt ? now - w.startedAt : 0, doneEx = w.ex.filter(x => x.rows.some(r => r.done) || x.skipped).length;
    body = (<>
      <Header left={<Back to="home" label="Home" />} title="TRENING" />
      <div className="sticky pad col">
        <div className="row between"><div><div className="h1">Dan {w.day + 1}</div><div className="muted">{doneEx} od {w.ex.length} vježbi</div></div><div className="num clock">{mmss(el)}</div></div>
        {!w.startedAt ? <button className="btn btn-p" onClick={() => set(p => ({ wk: { ...p.wk, startedAt: Date.now() } }))}>Počni trening</button>
          : <button className="btn btn-o" onClick={() => set({ view: 'summary', rest: null })}>Završi trening</button>}
      </div>
      <main className="pad col">
        <div className="grid5">{[1, 2, 3, 4, 5].map(n => <button key={n} className={'chip tall ' + (n === w.wn ? 'on' : '')} onClick={() => openDay(n, [0, 1, 2, 3].find(d => !s.done[dayKey(n, d)]) ?? 0)}><b>T{n}</b><small>{WEEK_NAMES[n - 1]}</small></button>)}</div>
        <div className="grid4">{[0, 1, 2, 3].map(d => <button key={d} className={'chip tall ' + (d === w.day ? 'on' : '')} onClick={() => openDay(w.wn, d)}><b>Dan {d + 1}</b><small>{d === w.day ? (w.startedAt ? 'u tijeku' : 'otvoren') : s.done[dayKey(w.wn, d)] ? 'gotovo' : 'nije'}</small></button>)}</div>
        {w.ex.map((x, i) => {
          const sd = splitSide(x.name), st = exState(x), showSec = i === 0 || w.ex[i - 1].sec !== x.sec;
          return (<div key={i} className="col gap8">
            {showSec && <div className="lbl secl">{x.sec}</div>}
            <button className="card row exrow" onClick={() => set({ view: 'exercise', cur: i })}>
              <span className="num n">{i + 1}</span>
              <span className="col grow"><span className="exname">{sd.base}</span><span className="meta">{sd.side && <span className="side">{sd.side}</span>} {x.rows.length} {x.kind === 'kg' ? 'serije' : 'x'} · {x.plan[0]} · odmor {mmss(x.rest * 1000)}</span></span>
              <span className={'st ' + st[1]}>{st[0]}</span>
            </button>
          </div>);
        })}
      </main>
      <RestBar />
    </>);
  } else if (s.view === 'exercise') {
    const i = Math.min(s.cur, w.ex.length - 1), x = w.ex[i], sd = splitSide(x.name);
    const vid = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(sd.base.replace(/\(.*?\)/g, '') + ' exercise');
    const setRow = (k, field, val) => set(p => {
      const ex = p.wk.ex.map(y => structuredClone(y)), e = ex[i], old = num(e.rows[k][field]), nv = num(val);
      e.rows[k][field] = val; if (field === 'w') e.rows[k].manual = true;
      if (field === 'w' && old != null && nv != null) for (let j = k + 1; j < e.rows.length; j++) { const r = e.rows[j]; if (!r.done && !r.manual && num(r.w) != null) r.w = fmt(Math.max(0, num(r.w) + nv - old)); }
      if (field === 'w' && e.pair >= 0 && ex[e.pair]) { const R = ex[e.pair]; for (let j = k; j < Math.min(e.rows.length, R.rows.length); j++) if (!R.rows[j].done && !R.rows[j].manual) R.rows[j].w = e.rows[j].w; }
      return { wk: { ...p.wk, ex } };
    });
    const check = k => set(p => {
      const ex = p.wk.ex.map(y => structuredClone(y)), r = ex[i].rows[k]; r.done = !r.done;
      const startedAt = p.wk.startedAt || Date.now();
      return { wk: { ...p.wk, ex, startedAt }, rest: r.done ? { endAt: Date.now() + ex[i].rest * 1000 } : p.rest };
    });
    body = (<>
      <Header left={<Back to="workout" label="Trening" />} title={(i + 1) + ' / ' + w.ex.length} />
      <main className="pad col">
        <div className="col gap8">
          <div className="lbl">{x.sec}</div>
          <div className="h1">{sd.base}</div>
          <div className="row gap">{sd.side && <span className="side big">{sd.side}</span>}<a className="chip" href={vid} target="_blank" rel="noreferrer">▶ Video</a></div>
          <div className="muted">{x.how}</div>
          <div className="muted small">Plan: {x.plan.join(' · ')}{x.prev ? ' · zadnji put: ' + (x.prev.w != null ? x.prev.w + ' kg' : x.prev.reps.join(', ')) : ''}</div>
        </div>
        {x.variant !== null && <div className="row gap">{['tuck', 'jedna noga', 'obje'].map(v => <button key={v} className={'chip ' + (x.variant === v ? 'on' : '')} onClick={() => setEx(i, y => { y.variant = y.variant === v ? '' : v; return y; })}>{v}</button>)}</div>}
        <div className="col gap8">
          {x.rows.map((r, k) => (
            <div key={k} className={'card row setrow ' + (r.done ? 'done' : '') + (k === x.rows.length - 1 ? ' last' : '')}>
              <span className="num n">{k + 1}</span>
              {x.kind === 'kg' && <label className="col"><input inputMode="decimal" className="in" value={r.w} onChange={e => setRow(k, 'w', e.target.value)} /><small>kg</small></label>}
              <label className="col"><input inputMode="numeric" className="in" value={r.reps} onChange={e => setRow(k, 'reps', e.target.value)} /><small>{x.kind === 'sec' ? 'sek' : 'reps'}</small></label>
              <button className={'tick ' + (r.done ? 'on' : '')} aria-label="Set gotov" onClick={() => check(k)}>✓</button>
            </div>
          ))}
        </div>
        <div className="row gap">
          <button className="btn btn-o grow" onClick={() => setEx(i, y => { const l = y.rows[y.rows.length - 1]; y.rows.push({ w: y.kind === 'kg' && num(l.w) != null ? fmt(num(l.w) + 5) : l.w, reps: l.reps, done: false, manual: false }); return y; })}>+ Set{x.kind === 'kg' ? ' (+5 kg)' : ''}</button>
          <button className="btn btn-o grow" onClick={() => setEx(i, y => { y.skipped = !y.skipped; return y; })}>{x.skipped ? 'Vrati' : 'Preskoči'}</button>
        </div>
        <div className="row gap">
          <button className="btn btn-o grow" disabled={i === 0} onClick={() => set({ cur: i - 1 })}>‹ Prethodna</button>
          {i < w.ex.length - 1 ? <button className="btn btn-p grow" onClick={() => set({ cur: i + 1 })}>Sljedeća ›</button>
            : <button className="btn btn-p grow" onClick={() => set({ view: 'summary', rest: null })}>Završi</button>}
        </div>
      </main>
      <RestBar />
    </>);
  } else if (s.view === 'summary') {
    const el = w.startedAt ? now - w.startedAt : 0, sets = w.ex.reduce((a, x) => a + x.rows.filter(r => r.done).length, 0);
    const cell = WEEKS[w.wn - 1][w.day].cell;
    const save = () => {
      const item = { ts: Date.now(), name: 'Tjedan ' + w.wn + ' · Dan ' + (w.day + 1), date: today(), dur: mmss(el), sets, cell, rows: sheetRows(w), synced: false, err: '' };
      set(p => {
        const done = { ...p.done, [dayKey(w.wn, w.day)]: true }, log = updateLog(p.log, w, today()), nx = nextDay(w.wn, w.day, done);
        const drafts = { ...p.drafts }; delete drafts[dayKey(w.wn, w.day)];
        const k = dayKey(nx.wn, nx.d), wk = drafts[k] || makeWorkout(nx.wn, nx.d, log); delete drafts[k];
        return { history: [item, ...p.history].slice(0, 200), done, log, drafts, wk, wn: nx.wn, day: nx.d, view: 'home', cur: 0, rest: null };
      });
      setToast('Spremljeno. Upisujem u tablicu...');
      postToSheet(s.settings, item)
        .then(() => { set(p => ({ history: p.history.map(h => (h.ts === item.ts ? { ...h, synced: true, err: '' } : h)) })); setToast('Upisano u tablicu ✓'); })
        .catch(e => { set(p => ({ history: p.history.map(h => (h.ts === item.ts ? { ...h, err: e.message } : h)) })); setToast('Nije upisano: ' + e.message); });
    };
    body = (<>
      <Header left={<Back to="workout" label="Trening" />} title="SAŽETAK" />
      <main className="pad col">
        <div className="card row between"><div><div className="lbl">Trajanje</div><div className="num big">{mmss(el)}</div></div><div><div className="lbl">Setova</div><div className="num big">{sets}</div></div></div>
        <div className="card col gap8">
          <div className="row between"><span className="lbl">Napravio?</span><span className="muted small">Dotakni za promjenu</span></div>
          {w.ex.map((x, i) => { const r = result(x), sd = splitSide(x.name); return (
            <div key={i} className="row between"><span>{sd.base}{sd.side ? ' (' + sd.side[0] + ')' : ''}</span><button className={'pill r-' + r} onClick={() => setEx(i, y => { y.res = RES_NEXT[r]; return y; })}>{RES_LABEL[r]}</button></div>); })}
        </div>
        <button className="btn btn-p" onClick={save}>Spremi i upiši u tablicu</button>
        <button className="btn btn-o" onClick={() => { navigator.clipboard?.writeText(sheetText(w)).then(() => setToast('Kopirano. Zalijepi u ' + SHEET_TAB + '!' + cell), () => setToast('Kopiranje nije uspjelo')); }}>Kopiraj (rezerva, ćelija {cell})</button>
      </main>
    </>);
  } else if (s.view === 'history') {
    body = (<>
      <Header left={<Back to="home" label="Home" />} title="POVIJEST" />
      <main className="pad col">
        {!s.history.length && <div className="muted">Još nema spremljenih treninga.</div>}
        {s.history.map(h => (
          <div key={h.ts} className="card col gap8">
            <div className="row between"><b>{h.name}</b><span className="muted small">{h.date}</span></div>
            <div className="muted small">{h.dur} · {h.sets} setova · ćelija {h.cell}</div>
            {h.synced ? <div className="ok small">Upisano u tablicu ✓</div> : <div className="warn small">Nije upisano{h.err ? ': ' + h.err : ''}</div>}
            {!h.synced && <button className="btn btn-o" onClick={() => syncPending()}>Pokušaj ponovno</button>}
          </div>
        ))}
      </main>
    </>);
  } else {
    const st = s.settings;
    body = (<>
      <Header left={<Back to="home" label="Home" />} title="POSTAVKE" />
      <main className="pad col">
        <div className="card col gap8">
          <div className="lbl">Upis u Google tablicu</div>
          <label className="col gap4"><small>Apps Script URL</small><input className="in wide" value={st.url} placeholder="https://script.google.com/macros/s/.../exec" onChange={e => set({ settings: { ...st, url: e.target.value.trim() } })} /></label>
          <label className="col gap4"><small>Ključ (token)</small><input className="in wide" value={st.token} onChange={e => set({ settings: { ...st, token: e.target.value.trim() } })} /></label>
          <button className="btn btn-o" onClick={() => postToSheet(st, { cell: 'PING', rows: [] }).then(() => setToast('Veza radi ✓'), e => setToast('Ne radi: ' + e.message))}>Provjeri vezu</button>
          <div className="muted small">Sprema se samo na ovom mobitelu.</div>
        </div>
      </main>
    </>);
  }

  return <div className="app">{body}{toast && <div className="toast">{toast}</div>}</div>;
}
