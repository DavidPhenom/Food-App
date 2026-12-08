import React, { useState, useEffect } from 'react';
import { A, useStore } from '../store';
import { toast } from './ui';

/* Shows how much of this browser's saved-data allowance is used, and lets the person free space safely. */
export function StorageCard() {
  useStore();
  const [, bump] = useState(0), i = A.storage.info(), pct = Math.round(i.pct * 100), hot = pct >= 80;
  useEffect(() => { const t = setInterval(() => bump(n => n + 1), 5000); return () => clearInterval(t); }, []);
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="storage-card">
      <div className="row between"><b>Saved on this device</b><span className="num sm muted">{i.mb} MB of about {i.capMb} MB</span></div>
      <div role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ height: 8, borderRadius: 4, background: 'var(--surface2)', overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', background: hot ? 'var(--danger)' : 'var(--btn)' }} /></div>
      <div className="xs muted">{hot ? 'Space is nearly full. Free some up so new changes keep saving.' : (i.idb ? 'Saved in this browser\'s database, which has far more room than before. ' : 'This browser only allows a small amount, so tidy up now and then. ') + 'It is on the live server only when you are connected to it.'}</div>
      <button className="btn sm" onClick={() => { const r = A.storage.tidy(); toast(r.freed > 0 ? `Freed ${r.mb} MB. Old photos, notices and finished orders were trimmed. Money records and the audit log were not touched.` : 'Nothing old enough to remove yet.'); bump(n => n + 1); }}>Free up space</button>
    </div>
  );
}
