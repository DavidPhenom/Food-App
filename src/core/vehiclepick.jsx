import React from 'react';
import { NEEDS, suggestNeed, limitsOf } from '../data/vehicle';
import { useStore } from '../store';

const LABEL = { Any: 'Any rider, even a bicycle', Motorbike: 'Motorbike or bigger', Tricycle: 'Tricycle or car', Car: 'Car only' };
/* The smallest vehicle that can carry this order. Only riders who can carry it will see or be offered the job; the server enforces that. */
export function VehiclePick({ value, units, onChange, disabled, testId = 'vehicle-pick' }) {
  const sug = suggestNeed(units, limitsOf(useStore().admin.cfg)), id = 'vp-' + testId;
  return (
    <div className="col" style={{ gap: 4 }}>
      <label htmlFor={id} className="xs" style={{ fontWeight: 700 }}>Vehicle needed for delivery</label>
      <div className="input"><select id={id} data-testid={testId} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>{NEEDS.map(n => <option key={n} value={n}>{LABEL[n]}</option>)}</select></div>
      <div className="xs muted">{value !== sug ? `For ${units} ${units === 1 ? 'item' : 'items'} we suggest: ${LABEL[sug]}. ` : ''}Only riders who can carry this will see the job.</div>
    </div>
  );
}
export const needLabel = n => LABEL[n] || LABEL.Any;
