import React, { useState } from 'react';
import { useStore, A } from '../store';
import * as HR from '../data/hr';
import { Box, toast } from '../core/ui';
import { useEditLock, EditBar } from '../core/editlock';

/* Who to call if something goes wrong. Same card for couriers, chefs, caterers and restaurant staff; HR can read it, nobody else. */
export default function EmergencyCard() {
  const s = useStore(), key = HR.selfKey(s), p = key && HR.personOf(s, key), cur = (p && p.emergency) || { name: '', phone: '', rel: '' }, [f, setF] = useState(null), v = f || cur, has = !!(cur.name && cur.phone), L = useEditLock(has);
  return (<Box title="Emergency contact" testId="emergency-card" hint="Someone we can call if you are hurt or cannot be reached while working. Only HR can see this.">
    <div className="xs" style={{ color: has ? 'var(--ok)' : 'var(--danger, #c62828)', fontWeight: 600 }}>{has ? 'Saved' : 'Not set'}</div>
    {!p ? <div className="xs muted">Your work record is not linked yet, so this cannot be saved. Open My work to ask HR.</div> : <>
      <input className="input" placeholder="Their name" value={v.name} onChange={e => setF({ ...v, name: e.target.value })} aria-label="Emergency contact name" disabled={L.locked} />
      <input className="input" placeholder="Their phone" inputMode="tel" value={v.phone} onChange={e => setF({ ...v, phone: e.target.value })} aria-label="Emergency contact phone" disabled={L.locked} />
      <input className="input" placeholder="Who they are to you (sister, friend...)" value={v.rel} onChange={e => setF({ ...v, rel: e.target.value })} aria-label="Emergency contact relationship" disabled={L.locked} />
      <EditBar L={L} testId="emergency" saveLabel="Save contact" disabled={!f} onCancel={() => setF(null)} onSave={() => { const r = A.hr.setMyEmergency(v); if (r && r.error) toast(r.error, 'error'); else { toast('Saved'); setF(null); L.done(); } }} /></>}
  </Box>);
}
