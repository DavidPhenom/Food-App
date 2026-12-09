import React, { useState } from 'react';
import { useStore, A } from '../store';
import { Page, Pill, Field, TextInput, Section, Empty, Banner, Seg, toast, naira, saveFile } from '../core/ui';
import * as FL from '../data/fleets';
import * as G from '../data/grades';
import StandingCard from './standing';
import { fleetServer } from '../store/fleets';
import { req, tokenOf, srvSync } from '../store/server';

const hm = ts => (ts ? new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'none yet');
const EMPTY = { name: '', phone: '', email: '', vehicle: 'Motorbike', plate: '' };

/* A fleet's riders: who they are, their rider ID, how they are doing, and every delivery they made. Used on the fleet
   manager's phone and in the admin console, so both see the same facts. */
export function FleetEarnings({ fleet }) {
  const s = useStore(), e = FL.earnings(s, fleet), csv = () => saveFile('fleet-earnings-' + fleet.code + '.csv', 'rider id,name,status,deliveries,today,last 7 days,all time\n' + e.rows.map(r => [r.id, r.name, r.status, r.drops, r.today, r.week, r.all].join(',')).join('\n'));
  return (<div className="card col" style={{ padding: 14, gap: 8 }} data-testid="fleet-earnings">
    <div className="row between"><b>Earnings from deliveries</b><button type="button" className="btn sm" onClick={csv}>Download statement</button></div>
    <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}><div><div className="xs muted">Today</div><b className="num">{naira(e.today)}</b></div><div><div className="xs muted">Last 7 days</div><b className="num">{naira(e.week)}</b></div><div><div className="xs muted">All time</div><b className="num">{naira(e.all)}</b></div><div><div className="xs muted">Deliveries</div><b className="num">{e.drops}</b></div></div>
    {e.rows.filter(r => r.all > 0).length > 0 && <div className="col" style={{ gap: 3 }}>{e.rows.filter(r => r.all > 0).sort((a, b) => b.week - a.week).map(r => <div key={r.id} className="row between xs"><span>{r.name} <span className="muted num">{r.id}</span></span><span className="num">{naira(r.week)} this week · {naira(r.all)} all time</span></div>)}</div>}
    <div className="row" style={{ gap: 14, flexWrap: 'wrap' }} data-testid="fleet-split"><div><div className="xs muted">Delivery pay</div><b className="num">{naira(e.pay)}</b></div><div><div className="xs muted">Bonus</div><b className="num">{naira(e.bonus)}</b></div><div><div className="xs muted">Tips</div><b className="num">{naira(e.tip)}</b></div></div>
    <div className="xs muted">These are the delivery fees riders earned on orders marked delivered. They are not a bank statement: payouts to the fleet go through its wallet.</div>
  </div>);
}

/* People the fleet can send in place of a rider. Each gets an ID like SWF-S01, so a delivery made by a stand-in is still traceable to a named person. */
function StandIns({ fleet, admin }) {
  const [f, setF] = useState({ name: '', phone: '', idRef: '' }), [err, setErr] = useState(''), list = A.fl.standins(fleet.id);
  const add = () => { const r = A.fl.addStandin(fleet.id, f); if (r.error) return setErr(r.error); setErr(''); setF({ name: '', phone: '', idRef: '' }); toast(r.pending ? 'Adding on the live server…' : 'Stand-in added: ' + r.id); };
  return (<div className="card col" style={{ padding: 14, gap: 8 }} data-testid="standins"><b>Stand-ins</b>
    <div className="xs muted">If a rider hands a delivery to someone else, that person is stamped on the delivery. Listing them here gives them an ID. Anyone not listed is flagged.</div>
    {list.length ? list.map(x => <div key={x.id} className="row between sm"><span><b className="num">{x.id}</b> · {x.name}</span><span className="muted">{x.phone}</span></div>) : <div className="xs muted">None listed yet.</div>}
    {!admin && fleet.status === 'active' && <><Field label="Stand-in's full name" htmlFor="sn"><TextInput id="sn" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field><Field label="Phone" htmlFor="sp"><TextInput id="sp" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field><Field label="ID reference (optional)" htmlFor="si"><TextInput id="si" value={f.idRef} onChange={e => setF({ ...f, idRef: e.target.value })} /></Field>
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}<button type="button" className="btn" data-testid="add-standin" onClick={add}>Add stand-in</button></>}</div>);
}
export function RiderBoard({ fleet, admin }) {
  const s = useStore(), [add, setAdd] = useState(false), [f, setF] = useState(EMPTY), [err, setErr] = useState(''), [ask, setAsk] = useState(null), [why, setWhy] = useState(''), [trace, setTrace] = useState(null);
  const live = (fleet.riders || []).filter(r => r.status !== 'removed'), gone = (fleet.riders || []).filter(r => r.status === 'removed');
  const save = () => { const r = A.fl.addRider(fleet.id, f); if (r.error) return setErr(r.error); (r.pending ? toast('Adding the rider on the live server…') : toast('Rider added. Their rider ID is ' + r.id)); setAdd(false); setF(EMPTY); setErr(''); };
  const change = () => { const r = A.fl.setStatus(fleet.id, ask.r.id, ask.to, why); if (r.error) return toast(r.error, 'error'); toast(ask.to === 'active' ? ask.r.name + ' reinstated' : ask.r.name + (ask.to === 'removed' ? ' removed from the fleet' : ' suspended')); setAsk(null); setWhy(''); };
  const tr = trace ? A.fl.trace(fleet.id, trace) : [];
  const cr = fleetServer.creds, [, bump] = useState(0);
  const [q, setQ] = useState(''), [flt, setFlt] = useState('all'), shown = live.filter(r => (flt === 'all' || r.status === flt) && (!q || (r.name + r.id + (r.plate || '')).toLowerCase().includes(q.toLowerCase())));
  return (<div className="col" style={{ gap: 12 }} data-testid="rider-board">
    <FleetEarnings fleet={fleet} />
    <StandIns fleet={fleet} admin={admin} />
    {cr && <div className="card col" role="status" style={{ padding: 14, gap: 4 }} data-testid="rider-creds">{cr.error ? <b style={{ color: 'var(--danger)' }}>{cr.error}</b> : <><b>Rider created on the live server</b><div className="sm">Rider ID <b className="num">{cr.riderId}</b></div><div className="sm">Sign-in email <b>{cr.email}</b></div><div className="sm">Password <b className="num">{cr.password}</b></div><div className="xs muted">Give these to the rider now. The password is not shown again.</div></>}<button type="button" className="btn sm sec" style={{ width: 'auto' }} onClick={() => { fleetServer.creds = null; bump(x => x + 1); }}>Done</button></div>}
    <div className="row between"><b>{live.length} rider{live.length === 1 ? '' : 's'}</b>{fleet.status === 'active' && <button type="button" className="btn sm pri" onClick={() => { setAdd(!add); setErr(''); }} data-testid="add-rider">Add a rider</button>}</div>
    {add && <div className="card col" style={{ padding: 14, gap: 8 }}>
      <Field label="Full name" htmlFor="rn"><TextInput id="rn" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Phone" htmlFor="rp"><TextInput id="rp" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label="Email the rider signs in with" htmlFor="re"><TextInput id="re" inputMode="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Vehicle"><Seg options={['Motorbike', 'Bicycle', 'Car', 'Tricycle'].map(v => ({ v, label: v }))} value={f.vehicle} onChange={v => setF({ ...f, vehicle: v })} /></Field>
      {f.vehicle !== 'Bicycle' && <Field label="Plate number" htmlFor="rl"><TextInput id="rl" value={f.plate} onChange={e => setF({ ...f, plate: e.target.value })} /></Field>}
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}
      <button type="button" className="btn pri" onClick={save} data-testid="save-rider">Save rider</button></div>}
    {live.length > 4 && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><div className="input" style={{ flex: 1, minWidth: 140 }}><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, ID or plate" aria-label="Search riders" /></div>{['all', 'active', 'suspended'].map(x => <button key={x} type="button" className={'btn sm' + (flt === x ? ' pri' : '')} aria-pressed={flt === x} onClick={() => setFlt(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div>}
    {!live.length ? <Empty icon="bike" title="No riders yet" text="Add the riders who work under this fleet. Each gets a rider ID that appears on every delivery." /> : shown.map(r => { const st = A.fl.stats(fleet.id, r.id) || {}, [lbl, tone] = FL.RSTATUS[r.status] || ['', '']; return (
      <div key={r.id} className="card col" style={{ padding: 14, gap: 6 }} data-testid="rider-row">
        <div className="row between"><div><b>{r.name}</b><div className="xs muted num">{r.id} · {r.vehicle}{r.plate && r.plate !== 'No plate' ? ' · ' + r.plate : ''}</div></div><Pill kind={tone}>{lbl}</Pill></div>
        <div className="xs">{st.total} deliveries · {st.today} today · {st.open} on now{st.avg != null ? ' · ' + st.avg + ' min average' : ''}{st.lost ? ' · ' + st.lost + ' lost' : ''}</div>
        <div className="xs muted">Last delivery: {hm(st.last)} · {r.phone}</div>
        {r.status === 'suspended' && r.reason && <div className="xs" style={{ color: 'var(--danger)' }}>Reason: {r.reason}</div>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sm" onClick={() => setTrace(trace === r.id ? null : r.id)}>{trace === r.id ? 'Hide deliveries' : 'Deliveries'}</button>
          {r.status === 'active' && <button type="button" className="btn sm" onClick={() => { setAsk({ r, to: 'suspended' }); setWhy(''); }}>Suspend</button>}{r.status === 'suspended' && <button type="button" className="btn sm pri" onClick={() => { setAsk({ r, to: 'active' }); setWhy(''); }}>Reinstate</button>}<button type="button" className="btn sm" onClick={() => { setAsk({ r, to: 'removed' }); setWhy(''); }}>Remove</button></div>
        {trace === r.id && <div className="col" style={{ gap: 4, borderTop: '1px solid var(--line, #0001)', paddingTop: 8 }} data-testid="trace">{!tr.length ? <div className="xs muted">No deliveries recorded.</div> : tr.slice(0, 40).map(o => <div key={o.id} className="row between xs"><span><b className="num">{o.id}</b> · {o.drop || 'Pickup'}</span><span className="muted">{o.status}{o.tDone ? ' · ' + hm(o.tDone) : ''}</span>{o.courier && o.courier.sub && <span className="xs" style={{ flexBasis: '100%', color: o.courier.sub.registered ? 'inherit' : 'var(--danger)' }} data-testid="standin-stamp">Stand-in: {FL.standinLine(o.courier)}</span>}</div>)}</div>}
      </div>); })}
    {ask && <div className="card col" style={{ padding: 14, gap: 8, boxShadow: 'inset 0 0 0 2px var(--brand2)' }} role="dialog" aria-label="Confirm rider change"><b>{ask.to === 'active' ? 'Reinstate ' : ask.to === 'removed' ? 'Remove ' : 'Suspend '}{ask.r.name}?</b>
      <Field label={ask.to === 'active' ? 'Note (optional)' : 'Reason (the rider and FoodVerse can see it)'} htmlFor="why"><TextInput id="why" value={why} onChange={e => setWhy(e.target.value)} /></Field>
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => setAsk(null)}>Cancel</button><button type="button" className="btn pri" onClick={change} data-testid="confirm-rider">Confirm</button></div></div>}
    {gone.length > 0 && <div className="xs muted">Removed: {gone.map(r => r.name + ' (' + r.id + ')').join(', ')}. Their past deliveries stay on record.</div>}
  </div>);
}

/* Fleet manager's phone screen */
export function Riders() {
  const s = useStore(), fleet = A.fl.mine(); if (!fleet) return <Page title="Riders" back><Empty icon="bike" title="No fleet on this account" text="Riders are managed by fleet services." /></Page>;
  return (<Page title="Riders and standing" sub={fleet.name} back><div className="pad col" style={{ gap: 12 }}>
    {fleet.status === 'active' && <StandingCard pick={() => G.providers(s, [], [fleet]).find(x => x.key === 'fleet:' + fleet.id)} />}
    <Banner kind="info">Every rider has a rider ID. It is stamped on each delivery they accept, so FoodVerse and you can trace who delivered what. Suspending a rider takes them offline at once.</Banner>
    <RiderBoard fleet={fleet} /></div></Page>);
}

/* Admin: every fleet and its riders, with delivery tracing */
export function AdminFleets() {
  const s = useStore(), list = FL.fleets(s), [sel, setSel] = useState(''), f = list.find(x => x.id === sel) || list[0];
  const sf = s.fleetAdmin || [];
  if (!list.length && !sf.length) return <div className="av-stack"><div className="card" style={{ padding: 18 }}>No fleet services yet. Add one under Partners.</div></div>;
  if (!list.length) return <div className="av-stack"><ServerFleets rows={sf} /></div>;
  const tot = list.reduce((t, x) => { const r = (x.riders || []).filter(y => y.status !== 'removed'); return { riders: t.riders + r.length, active: t.active + r.filter(y => y.status === 'active').length, susp: t.susp + r.filter(y => y.status === 'suspended').length }; }, { riders: 0, active: 0, susp: 0 });
  return (<div className="av-stack" data-testid="admin-fleets">
    {sf.length > 0 && <ServerFleets rows={sf} />}
    <div className="av-note" role="status"><b>{list.length} fleet service{list.length > 1 ? 's' : ''}</b> · {tot.riders} riders · {tot.active} active · {tot.susp} suspended. Every delivery a fleet rider accepts is stamped with the fleet and the rider ID.</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Fleet">{list.map(x => <button key={x.id} type="button" className={'chip' + (f.id === x.id ? ' on' : '')} aria-pressed={f.id === x.id} onClick={() => setSel(x.id)}>{x.name} ({x.code})</button>)}</div>
    <div className="card" style={{ padding: 16, maxWidth: 560 }}><div className="row between" style={{ marginBottom: 8 }}><div><b>{f.name}</b><div className="xs muted">{f.email} · {f.contact}</div></div><Pill kind={f.status === 'active' ? 'ok' : 'warn'}>{f.status}</Pill></div><RiderBoard fleet={f} admin /></div>
  </div>);
}

/* Fleets registered on the live server: what the server knows, and the power to suspend a whole fleet. */
function ServerFleets({ rows }) {
  const [ask, setAsk] = useState(null), [why, setWhy] = useState(''), [err, setErr] = useState('');
  const go = async () => { try { await req('POST', `/admin/fleets/${ask.code}/status`, { status: ask.to, reason: why }, 'admin'); setAsk(null); setWhy(''); setErr(''); srvSync(); } catch (e) { setErr(e.message); } };
  return (<div className="card col" style={{ padding: 14, gap: 8 }} data-testid="server-fleets"><b>Fleets on the live server</b>
    {rows.map(f => <div key={f.code} className="row between" style={{ gap: 8 }}><div><b>{f.name}</b> <span className="xs muted">{f.code}</span><div className="xs muted">{f.riders} riders · {f.suspended} suspended · {f.trips} deliveries</div></div>
      <div className="row" style={{ gap: 6 }}><Pill kind={f.status === 'active' ? 'ok' : 'warn'}>{f.status}</Pill><button type="button" className="btn sm sec" style={{ width: 'auto' }} onClick={() => { setAsk({ code: f.code, to: f.status === 'active' ? 'suspended' : 'active' }); setErr(''); }}>{f.status === 'active' ? 'Suspend' : 'Reinstate'}</button></div></div>)}
    {ask && <div className="col" style={{ gap: 6 }}><label className="xs muted" htmlFor="sf-why">Reason for {ask.to === 'suspended' ? 'suspending' : 'reinstating'} {ask.code} (at least 8 characters)</label><input id="sf-why" className="av-input" value={why} onChange={e => setWhy(e.target.value)} />{err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}<div className="row" style={{ gap: 6 }}><button type="button" className="btn sm" style={{ width: 'auto' }} disabled={why.trim().length < 8} onClick={go}>Confirm</button><button type="button" className="btn sm sec" style={{ width: 'auto' }} onClick={() => setAsk(null)}>Cancel</button></div></div>}
  </div>);
}
