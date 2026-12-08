import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';

/* An in-app replacement for the browser's prompt box, which sandboxed pages block. askText('Why?') resolves to the text, or null if cancelled. */
function Box({ msg, done }) {
  const [v, setV] = useState('');
  const go = () => { if (v.trim()) done(v.trim()); };
  return (<div role="dialog" aria-modal="true" aria-label={msg} onKeyDown={e => { if (e.key === 'Escape') done(null); }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center', zIndex: 99999, padding: 16 }}>
    <div style={{ background: 'var(--card, #fff)', color: 'var(--ink, #1c1917)', borderRadius: 14, padding: 18, width: 'min(420px, 100%)', display: 'grid', gap: 10, boxShadow: '0 10px 40px rgba(0,0,0,.3)' }}>
      <b style={{ fontSize: 15 }}>{msg}</b>
      <textarea autoFocus rows={3} value={v} onChange={e => setV(e.target.value)} aria-label="Your answer" style={{ width: '100%', borderRadius: 10, border: '1px solid #d6d3d1', padding: 10, font: 'inherit', background: 'transparent', color: 'inherit' }} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn sec" style={{ width: 'auto' }} onClick={() => done(null)}>Cancel</button>
        <button type="button" className="btn pri" style={{ width: 'auto' }} disabled={!v.trim()} onClick={go}>OK</button>
      </div></div></div>);
}
export function askText(msg) {
  return new Promise(res => { const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el); const done = r => { root.unmount(); el.remove(); res(r); }; root.render(<Box msg={msg} done={done} />); });
}
