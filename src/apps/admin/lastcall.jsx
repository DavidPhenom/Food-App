import React, { useState } from 'react';
import { A } from '../../store';
import { toast, naira } from '../../core/ui';
import * as LC from '../../data/lastcall';
import { useAdmin, Badge, Btn, Card, Kpi, Table } from './ui';
import { FormAsk } from './docs';

const TONE = { open: 'green', closed: 'grey', reserved: 'blue', collected: 'green', refunded: 'amber', noshow: 'red' };
const LABEL = { open: 'Open', closed: 'Closed', reserved: 'Waiting for pickup', collected: 'Collected', refunded: 'Refunded', noshow: 'Not collected' };
const when = ts => new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/* Admin view of Last Call: every bag and reservation, where the money is, and the actions FoodVerse support may take. Every action needs a reason and is audited. */
export default function LastCallAdmin() {
  const { s, can } = useAdmin(), L = s.lastcall || LC.empty(), [ask, setAsk] = useState(null), [tab, setTab] = useState('bags'), [feeIn, setFeeIn] = useState(''), mayAct = can('*') || can('resolve');
  const claims = L.claims, sum = st => claims.filter(c => c.status === st).reduce((t, c) => t + c.total, 0);
  const bagOf = id => L.bags.find(b => b.id === id) || {};
  const audit = (s.admin.audit || []).filter(a => /^lastcall\./.test(a.action));
  const done = async v => { if (ask.kind === 'fee') { const r = await A.lastcall.setFee(ask.pct, v.why); if (r.error) return toast(r.error, 'error'); toast('Fee set to ' + ask.pct + '%'); setAsk(null); return; } const r = await (ask.kind === 'bag' ? A.lastcall.admClose(ask.id, v.why) : A.lastcall.admRefund(ask.id, v.why)); if (r.error) return toast(r.error, 'error'); toast(ask.kind === 'bag' ? 'Bag closed. ' + r.refunded + ' reservation(s) refunded.' : 'Refunded ' + naira(r.refunded)); setAsk(null); };
  return (<div className="av-stack">
    <div className="av-note blue"><b>Last Call is a demo-build feature for now.</b> With the live server on, customer wallets are held by the server, so reserving there is not offered yet.</div>
    <Card title="FoodVerse fee on bags" sub="A percent of each bag sold, taken when the bag is collected or missed. Starts at 0."><div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span className="num" data-testid="lc-fee" style={{ fontSize: 22, fontWeight: 800 }}>{A.lastcall.fee()}%</span>{mayAct && <><input className="input" style={{ width: 110 }} inputMode="decimal" placeholder="New %" aria-label="New fee percent" value={feeIn} onChange={e => setFeeIn(e.target.value)} /><Btn sm onClick={() => { const p = Number(feeIn); if (feeIn === '' || Number.isNaN(p)) return toast('Enter a percent from 0 to 30.', 'error'); setAsk({ kind: 'fee', pct: p }); }}>Change fee</Btn></>}<span className="xs muted">Only bags collected or missed after a change use the new rate. Every change needs a reason and is in the audit trail.</span></div></Card>
    <div className="av-kpis"><Kpi icon="bag" label="Open bags" value={L.bags.filter(b => b.status === 'open').length} /><Kpi icon="clock" label="Waiting for pickup" value={claims.filter(c => c.status === 'reserved').length} sub={naira(sum('reserved')) + ' held'} /><Kpi icon="check" label="Collected" value={naira(sum('collected'))} /><Kpi icon="wallet" label="Refunded" value={naira(sum('refunded'))} /><Kpi icon="wallet" label="FoodVerse fees" value={naira(claims.reduce((t, c) => t + (c.fee || 0), 0))} /><Kpi icon="alert" label="Not collected" value={naira(sum('noshow'))} sub="paid to the restaurant" /></div>
    <div className="row" style={{ gap: 8 }} role="tablist">{[['bags', 'Bags (' + L.bags.length + ')'], ['claims', 'Reservations (' + claims.length + ')'], ['audit', 'Audit trail (' + audit.length + ')']].map(([k, l]) => <Btn key={k} kind={tab === k ? 'pri' : ''} sm onClick={() => setTab(k)} role="tab" aria-selected={tab === k}>{l}</Btn>)}</div>
    {tab === 'bags' && <Card title="Bags" sub="Closing a bag refunds everyone who is still waiting" pad={false}><Table rows={L.bags} empty="No bags posted yet." cols={[
      { k: 'r', h: 'Restaurant', r: b => <b>{b.restName}</b> }, { k: 't', h: 'Bag', r: b => b.title + (b.kind === 'surprise' ? ' (surprise)' : '') }, { k: 'p', h: 'Price', r: b => naira(b.price) + ' (was ' + naira(b.value || b.price) + ')' },
      { k: 'q', h: 'Left', r: b => b.left + ' of ' + b.qty }, { k: 'w', h: 'Pickup', r: b => when(b.from) + ' to ' + LC.hhmm(b.to) }, { k: 'a', h: 'Allergens', r: b => (b.allergens || []).join(', ') || 'None listed' },
      { k: 's', h: 'Status', r: b => <Badge kind={TONE[b.status]}>{LABEL[b.status]}</Badge> }, { k: 'x', h: '', r: b => mayAct && b.status === 'open' && <Btn sm kind="danger" onClick={() => setAsk({ kind: 'bag', id: b.id })}>Close bag</Btn> }]} /></Card>}
    {tab === 'claims' && <Card title="Reservations" sub="Money is paid to the restaurant only when the code is accepted, or when the window ends uncollected" pad={false}><Table rows={claims} empty="No reservations yet." cols={[
      { k: 'i', h: 'Reservation', r: c => <b>{c.id}</b> }, { k: 'c', h: 'Customer', r: c => c.name }, { k: 'b', h: 'Bag', r: c => bagOf(c.bag).title + ' · ' + (bagOf(c.bag).restName || '') }, { k: 'q', h: 'Qty', r: c => c.qty }, { k: 'm', h: 'Paid', r: c => naira(c.total) },
      { k: 's', h: 'Status', r: c => <Badge kind={TONE[c.status]}>{LABEL[c.status] || c.status}</Badge> }, { k: 'x', h: '', r: c => mayAct && c.status === 'reserved' && <Btn sm onClick={() => setAsk({ kind: 'claim', id: c.id })}>Refund</Btn> }]} /></Card>}
    {tab === 'audit' && <Card title="Audit trail" sub="Every Last Call action, newest first" pad={false}><Table rows={audit} empty="Nothing yet." cols={[{ k: 'ts', h: 'When', r: a => when(a.ts) }, { k: 'w', h: 'Who', r: a => a.who }, { k: 'a', h: 'Action', r: a => <b>{a.action.replace('lastcall.', '')}</b> }, { k: 't', h: 'Target', r: a => a.target }, { k: 'd', h: 'Detail', r: a => a.detail }]} /></Card>}
    {ask && <FormAsk title={ask.kind === 'fee' ? 'Change the fee to ' + ask.pct + '%' : ask.kind === 'bag' ? 'Close this bag' : 'Refund this reservation'} label={ask.kind === 'fee' ? 'Change fee' : ask.kind === 'bag' ? 'Close and refund' : 'Refund'} onNo={() => setAsk(null)} onYes={done} text={ask.kind === 'fee' ? 'Restaurants will see the new rate. Your reason is written to the audit log.' : 'The customer is told and refunded in full. Your reason is written to the audit log.'} fields={[{ k: 'why', label: 'Reason (at least 10 characters)', required: true }]} />}
  </div>);
}
