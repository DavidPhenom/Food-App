import React, { useState, useEffect } from 'react';
import { useStore, A } from '../store';
import { Field, TextInput, Banner, toast, Ic } from '../core/ui';
import { fmtTime } from '../core/format';
import { slots } from './hirekit';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const num = v => String(v == null ? '' : v).replace(/[^\d]/g, '');

/* The chef's own terms: what they charge, the hours customers can book, and (for a restaurant kitchen) the working days.
   Used by a chef account and by a restaurant kitchen that has turned chef jobs on, so both set the same things. */
export function ChefTerms({ id, ownDays }) {
  const s = useStore(), c = (s.chefs || []).find(x => x.id === id);
  const [f, setF] = useState({ portion: '', hour: '', travel: '', from: '08:00', to: '20:00' }), [er, setEr] = useState('');
  useEffect(() => { if (!c) return; setF({ portion: c.rate && c.rate.portion ? String(c.rate.portion) : '', hour: c.rate && c.rate.hour ? String(c.rate.hour) : '', travel: c.travel != null ? String(c.travel) : '', from: (c.hours && c.hours.from) || '08:00', to: (c.hours && c.hours.to) || '20:00' }); }, [id]); // eslint-disable-line
  if (!c) return null;
  const days = ownDays ? s.chefAcct.days : (c.days || []), onsite = (c.modes || []).includes('onsite'), live = !c.hidden;
  const save = () => { setEr(''); const r = A.setChefRates({ id, portion: num(f.portion), hour: num(f.hour) || (c.rate && c.rate.hour) || 0, travel: onsite ? num(f.travel) : null }); if (r.error) return setEr(r.error);
    const h = A.setChefHours({ id, from: f.from, to: f.to }); if (h.error) return setEr(h.error); toast('Saved. Customers see these rates and hours.'); };
  return (
    <div className="card col" style={{ padding: 16, gap: 12 }} data-testid="chef-terms">
      <b style={{ fontSize: 17 }}>Rates and hours</b>
      {!c.ratesSet && !(c.rate && c.rate.portion > 0 && c.kit) && <Banner kind="gold" icon="alert">Set your rates to appear under Hire a chef. Customers cannot book you until you do.</Banner>}
      {c.kit && !c.ratesSet && <Banner kind="info" icon="info">These started as FoodVerse's standard kitchen rates. Change them to what you really charge.</Banner>}
      <div className="row" style={{ gap: 10 }}>
        <div className="grow" style={{ minWidth: 0 }}><Field label="Price per portion (₦)"><TextInput inputMode="numeric" value={f.portion} onChange={e => setF({ ...f, portion: num(e.target.value) })} placeholder="e.g. 4000" aria-label="Price per portion" /></Field></div>
        <div className="grow" style={{ minWidth: 0 }}><Field label="Per hour, in the customer's home (₦)"><TextInput inputMode="numeric" value={f.hour} onChange={e => setF({ ...f, hour: num(e.target.value) })} placeholder="e.g. 12000" aria-label="Price per hour" /></Field></div>
      </div>
      {onsite && <Field label="Travel to the customer (₦)"><TextInput inputMode="numeric" value={f.travel} onChange={e => setF({ ...f, travel: num(e.target.value) })} placeholder="e.g. 3500" aria-label="Travel charge" /></Field>}
      <div className="row" style={{ gap: 10 }}>
        <div className="grow"><Field label="Can start from"><div className="input"><select value={f.from} onChange={e => setF({ ...f, from: e.target.value })} aria-label="Earliest time">{slots.map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></Field></div>
        <div className="grow"><Field label="Last delivery by"><div className="input"><select value={f.to} onChange={e => setF({ ...f, to: e.target.value })} aria-label="Latest time">{slots.map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></Field></div>
      </div>
      {!ownDays && <div><div className="xs muted" style={{ marginBottom: 6 }}>Days you cook</div><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{DAYS.map(([d, l]) => <button type="button" key={d} className="chip-btn" aria-pressed={days.includes(d)} style={days.includes(d) ? { background: 'var(--brand2)', color: '#fff' } : undefined} onClick={() => A.setKitchenDay(id, d)}>{l}</button>)}</div></div>}
      <label className="row" style={{ gap: 10, alignItems: 'center' }}><input type="checkbox" checked={(s.coverPool || []).includes(id)} onChange={e => A.setCover(id, e.target.checked)} data-testid="cover-toggle" style={{ width: 20, height: 20 }} /><span className="sm">Available as cover: other chefs can name me as a replacement when a helper does not show up.</span></label>
      {er && <Banner kind="danger" role="alert">{er}</Banner>}
      <button type="button" className="btn" data-testid="save-terms" onClick={save}><Ic n="check" s={18} />Save rates and hours</button>
      <div className="xs muted">{live ? 'You are listed to customers.' : 'You are hidden from customers until the rates are saved.'}</div>
    </div>
  );
}
