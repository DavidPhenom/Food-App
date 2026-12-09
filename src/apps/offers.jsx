import React, { useState } from 'react';
import { useStore, A, offerState, restId, getState } from '../store';
import { Ic, toast, naira, Page, Pill, Toggle, Field, TextInput, Sheet, Confirm, Empty, Banner, Seg, DateInput } from '../core/ui';

const stateKind = st => ({ live: 'ok', paused: 'warn', ended: 'danger', scheduled: 'info' }[st] || '');
const stateLabel = { live: 'Live', paused: 'Paused', ended: 'Ended', scheduled: 'Scheduled' };
const dayEnd = iso => (iso ? new Date(iso + 'T23:59:59').getTime() : null);
const iso = ts => (ts ? new Date(ts).toISOString().slice(0, 10) : '');
const today = () => new Date().toISOString().slice(0, 10);

/* A provider's own discounts. `scopes` is what this provider can discount: food (restaurant menu), catering, or chef bookings.
   The provider pays for these: the customer pays less, the provider earns less, FoodVerse's fee is unchanged. */
export function OffersScreen({ scopes, title = 'Offers and discounts' }) {
  const s = useStore(), mine = (s.offers || []).filter(o => o.by !== 'admin' && scopes.some(sc => sc.id === o.scope && o.by === sc.by)), [ed, setEd] = useState(null), [del, setDel] = useState(null);
  const platform = (s.offers || []).filter(o => o.by === 'admin' && scopes.some(sc => sc.id === o.scope) && ['live', 'scheduled'].includes(offerState(o)));
  const blank = sc => ({ name: '', scope: sc.id, by: sc.by, pct: '10', cap: '', min: '', startsAt: null, endsAt: null, on: true });
  const save = () => { const r = A.offer.save({ ...ed, pct: ed.pct, cap: ed.cap, min: ed.min }); if (r.error) return toast(r.error, 'error'); toast(ed.id ? 'Offer updated' : 'Offer is live'); setEd(null); };
  return (
    <Page title={title} back sub="Customers see the lower price straight away">
      <div className="pad col" style={{ gap: 14 }}>
        <Banner icon="spark">You fund these offers. The customer pays less and you earn less; FoodVerse's fee follows the new price. Contracts already signed keep the price they were signed at.</Banner>
        {scopes.map(sc => <button key={sc.id} type="button" className="btn" onClick={() => setEd(blank(sc))}><Ic n="plus" s={18} /> New {sc.label} offer</button>)}
        {!mine.length && <Empty icon="tag" title="No offers yet" text="Create one to attract more customers. You can pause or remove it at any time." />}
        {mine.map(o => { const st = offerState(o); return (
          <div key={o.id} className="card col" style={{ padding: 14, gap: 8 }}>
            <div className="row between"><b>{o.name}</b><Pill kind={stateKind(st)}>{stateLabel[st]}</Pill></div>
            <div className="sm muted">{o.pct}% off {o.scope === 'food' ? 'your menu' : o.scope === 'chef' ? 'your chef fee' : 'catering food and add-ons'}{o.min ? ` · orders from ${naira(o.min)}` : ''}{o.cap ? ` · up to ${naira(o.cap)}` : ''}{o.newOnly ? ' · new customers only' : ''}</div>
            <div className="xs muted">{o.endsAt ? `Ends ${new Date(o.endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'No end date'} · used {o.used || 0} times · {naira(o.given || 0)} given</div>
            <div className="row between"><div className="row" style={{ gap: 10 }}><Toggle on={o.on} set={() => A.offer.toggle(o.id)} label={`${o.name} active`} /><span className="sm">{o.on ? 'On' : 'Paused'}</span></div>
              <div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" onClick={() => setEd({ ...o, pct: String(o.pct), cap: o.cap ? String(o.cap) : '', min: o.min ? String(o.min) : '' })}>Edit</button><button type="button" className="btn sm danger" onClick={() => setDel(o)}>Remove</button></div></div>
          </div>); })}
        {platform.length > 0 && <><h3 style={{ margin: '8px 0 0' }}>FoodVerse campaigns</h3>{platform.map(o => <div key={o.id} className="card" style={{ padding: 14 }}><div className="row between"><b>{o.name}</b><Pill kind="info">By FoodVerse</Pill></div><div className="xs muted" style={{ marginTop: 4 }}>{o.scope === 'food' ? `${o.pct}% off for customers, paid by FoodVerse. Your earnings are not reduced.` : `${o.pct}% of FoodVerse's fee waived for customers. Your fee is unaffected.`}</div></div>)}</>}
      </div>
      {ed && <Sheet close={() => setEd(null)} label="Offer"><div className="pad col" style={{ gap: 12 }}>
        <h3 style={{ margin: 0 }}>{ed.id ? 'Edit offer' : 'New offer'}</h3>
        <Field label="Name customers will see"><TextInput value={ed.name} maxLength={40} onChange={e => setEd({ ...ed, name: e.target.value })} aria-label="Offer name" placeholder="Lunch special" /></Field>
        <Field label="Discount (%)"><TextInput inputMode="numeric" value={ed.pct} onChange={e => setEd({ ...ed, pct: e.target.value.replace(/\D/g, '').slice(0, 2) })} aria-label="Discount percent" /></Field>
        <Field label="Minimum spend in naira (optional)"><TextInput inputMode="numeric" value={ed.min} onChange={e => setEd({ ...ed, min: e.target.value.replace(/\D/g, '') })} aria-label="Minimum spend" /></Field>
        <Field label="Maximum discount in naira (optional)"><TextInput inputMode="numeric" value={ed.cap} onChange={e => setEd({ ...ed, cap: e.target.value.replace(/\D/g, '') })} aria-label="Maximum discount" /></Field>
        <div className="row between"><span>New customers only</span><Toggle on={ed.newOnly} set={v => setEd({ ...ed, newOnly: v })} label="New customers only" /></div>
        <div className="row between"><span>End on a date</span><Toggle on={!!ed.endsAt} set={v => setEd({ ...ed, endsAt: v ? dayEnd(iso(Date.now() + 7 * 864e5)) : null })} label="Has an end date" /></div>
        {ed.endsAt && <DateInput label="Last day" value={iso(ed.endsAt)} min={today()} onChange={v => setEd({ ...ed, endsAt: dayEnd(v) })} />}
        <button type="button" className="btn pri" onClick={save}>{ed.id ? 'Save changes' : 'Start offer'}</button>
      </div></Sheet>}
      {del && <Confirm title={`Remove "${del.name}"?`} text="It stops applying immediately. Signed contracts are not changed." confirm="Remove" danger onConfirm={() => { A.offer.remove(del.id); setDel(null); toast('Offer removed'); }} onClose={() => setDel(null)} />}
    </Page>
  );
}
export const RestOffers = () => <OffersScreen title="Discounts" scopes={[{ id: 'food', by: 'rest:' + restId(getState()), label: 'menu' }, { id: 'catering', by: 'cat:royal', label: 'catering' }]} />;
export const ChefOffers = () => { const s = useStore(); return <OffersScreen title="Discounts" scopes={[{ id: 'chef', by: 'chef:' + s.chefAcct.id, label: 'chef booking' }]} />; };
