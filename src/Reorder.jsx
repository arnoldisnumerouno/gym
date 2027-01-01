import { useEffect, useRef, useState } from 'react';

// Reorder the exercises of a day: drag by the handle or use the arrows. The row follows the finger with a transform and the
// list changes only on release, so the dragged element never leaves the page while it is held.
const Arrow = ({ up }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>;

export default function Reorder({ items, custom, onMove, onReset, onDone }) {
  const box = useRef(null), d = useRef(null), [drag, setDrag] = useState(null);
  const stop = () => { if (d.current) cancelAnimationFrame(d.current.raf); d.current = null; setDrag(null); };
  useEffect(() => () => { if (d.current) cancelAnimationFrame(d.current.raf); }, []);
  const update = () => {
    const D = d.current; if (!D) return;
    const dy = D.y - D.y0 + D.sc.scrollTop - D.s0, mid = D.rects[D.from].top + D.rects[D.from].h / 2 + dy;
    let to = D.from;
    D.rects.forEach((r, i) => { const m = r.top + r.h / 2; if (i > D.from && mid > m - r.h / 4) to = Math.max(to, i); if (i < D.from && mid < m + r.h / 4) to = Math.min(to, i); });
    D.to = to; setDrag({ from: D.from, to, dy, h: D.rects[D.from].h + 8 });
  };
  const tick = () => { // near the edge of the list: scroll while holding
    const D = d.current; if (!D) return;
    const b = D.sc.getBoundingClientRect(), v = D.y < b.top + 50 ? -7 : D.y > b.bottom - 50 ? 7 : 0;
    if (v) { const old = D.sc.scrollTop; D.sc.scrollTop = Math.max(0, Math.min(D.max, old + v)); if (D.sc.scrollTop !== old) update(); }
    D.raf = requestAnimationFrame(tick);
  };
  const handle = i => ({
    onPointerDown: ev => {
      if (d.current) return;
      ev.preventDefault(); ev.currentTarget.setPointerCapture(ev.pointerId);
      const sc = box.current.closest('.scroll'), rects = [...box.current.children].map(c => { const r = c.getBoundingClientRect(); return { top: r.top, h: r.height }; });
      d.current = { from: i, to: i, id: ev.pointerId, y0: ev.clientY, y: ev.clientY, sc, s0: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight, rects };
      update(); d.current.raf = requestAnimationFrame(tick);
    },
    onPointerMove: ev => { if (d.current?.id === ev.pointerId) { d.current.y = ev.clientY; update(); } },
    onPointerUp: ev => { const D = d.current; if (D?.id !== ev.pointerId) return; stop(); if (D.to !== D.from) onMove(D.from, D.to); },
    onPointerCancel: ev => { if (d.current?.id === ev.pointerId) stop(); },
  });
  const shift = i => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, zIndex: 2, borderColor: '#FFD600', background: '#36363C' };
    const by = i > drag.from && i <= drag.to ? -drag.h : i < drag.from && i >= drag.to ? drag.h : 0;
    return { transform: `translateY(${by}px)`, transition: 'transform .15s' };
  };
  return (<>
    <div className="abar"><b className="abtitle first">Reorder</b>{custom && <button className="btn smallbtn" onClick={onReset}>Reset</button>}</div>
    <div className="scroll"><div className="herosub">Drag, or use the arrows. Saved for this day, every week.</div>
    <div ref={box} className="reolist">{items.map((x, i) => (
      <div key={x.id} className={'reorow' + (x.ss ? ' reoss' : '')} style={shift(i)}>
        <div className="reohandle" role="img" aria-label={'Drag ' + x.names[0]} {...handle(i)}><svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" /></svg></div>
        <div style={{ flex: 1, minWidth: 0, padding: '8px 0' }}>
          {x.ss && <span className="ytag">Superset</span>}
          {x.names.map(n => <div key={n} className="reoname">{n}</div>)}
          {!x.ss && <div className="ellip" style={{ fontSize: 15, color: '#A6A6AB' }}>{x.sec}</div>}
        </div>
        <button className="reobtn" aria-label={'Move up ' + x.names[0]} disabled={i === 0} onClick={() => onMove(i, i - 1)}><Arrow up /></button>
        <button className="reobtn" aria-label={'Move down ' + x.names[0]} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}><Arrow /></button>
      </div>))}</div>
    </div><div className="botbar"><button className="btn btn-p main" onClick={onDone}>Save order</button></div>
  </>);
}
