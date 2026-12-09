import React from 'react';
import { useStore } from '../store';
import { naira } from '../core/ui';
import { dayDrop } from '../store/dayaddr';

/* "Deliver this day somewhere else": choose any saved address for one day. The day is charged for that address, the main booking is untouched. */
export function DayAddress({ chef, h, d, value, disabled, onChange, base }) {
  const s = useStore(), list = s.user.addresses, main = base || h.addressId || (list[0] || {}).id, cur = value || main;
  const q = cur !== main ? dayDrop(s, chef, h, { ...d, addressId: cur }) : null, mainQ = q ? dayDrop(s, chef, h, { ...d, addressId: main }) : null;
  return (
    <div data-testid="day-address"><div className="xs muted" style={{ marginBottom: 4 }}>Deliver to</div>
      <div className="input"><select disabled={disabled} value={cur} aria-label="Delivery address for this day" onChange={e => onChange(e.target.value === main ? null : e.target.value)}>{list.map(a => <option key={a.id} value={a.id}>{a.label}{a.forName ? ' (for ' + a.forName + ')' : ''}{a.id === main ? ' (main booking)' : ''} · {a.line.split(',').slice(0, 2).join(',')}</option>)}</select></div>
      {q && Number.isFinite(q.logisticsFixed) && <div className="xs muted" style={{ marginTop: 4 }} data-testid="day-address-price">Delivery for this day: {naira(q.logisticsFixed)}{q.dropKm == null ? ' (estimated until the address has a map point)' : ''}.</div>}
    </div>
  );
}
