import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as AD from '../../data/autodispatch';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Field, Switch } from './ui';

const STATE = { offering: ['blue', 'Offered'], pool: ['amber', 'Open to all riders'], escalated: ['red', 'Needs a person'], taken: ['green', 'Taken'] };
function VehLimits({ edit }) {
  const cur = A.autoOffer.vehLimits(), [l, setL] = useState(null), c = l || cur;
  const save = () => { const r = A.autoOffer.setVehLimits(l); if (r && r.error) return toast(r.error, 'error'); setL(null); toast('Vehicle limits saved'); };
  const F = (k, label) => <Field label={label} hint="Whole number, 1 to 200"><input className="av-input" type="number" data-testid={'vl-' + k} value={c[k]} disabled={!edit} onChange={e => setL({ ...c, [k]: e.target.value })} /></Field>;
  return (<div><div className="av-grid2">{F('Any', 'Bicycle can carry up to')}{F('Motorbike', 'Motorbike can carry up to')}{F('Tricycle', 'Tricycle can carry up to')}</div>
    <div className="xs muted" style={{ margin: '6px 0' }}>Anything above the tricycle limit needs a car.</div>
    {edit && l && <Btn kind="pri" onClick={save}>Save limits</Btn>}</div>);
}
export default function AutoOffer() {
  const { s, can } = useAdmin(), saved = AD.cfgOf(s.admin && s.admin.dispatch), [f, setF] = useState(null), c = f || saved, edit = can('*') || can('orders'), now = Date.now();
  const board = A.autoOffer.board(), resp = A.autoOffer.responses(), names = Object.keys(resp);
  const up = (k, v) => setF({ ...c, [k]: v }), upW = (k, v) => setF({ ...c, weights: { ...c.weights, [k]: v } });
  const save = () => { const r = A.autoOffer.setCfg(f); if (r && r.error) return toast(r.error, 'error'); setF(null); toast('Auto-dispatch saved'); };
  const tot = Object.values(c.weights).reduce((t, v) => t + (Number(v) || 0), 0) || 1;
  const live = board.filter(b => b.state !== 'taken');
  return (<div className="av-stack">
    <div className={'av-note ' + (saved.on ? 'blue' : 'amber')}><b>{saved.on ? 'Automatic offers are on.' : 'Automatic offers are off.'}</b> {saved.on ? `Each waiting order is offered to one rider at a time, best merit first. The rider has ${saved.secs} seconds to accept, then it goes to the next rider. After ${saved.maxOffers} riders it ${saved.fallback === 'pool' ? 'opens to every online rider' : 'comes to a person here'}.` : 'Orders are open to every online rider at once, as before.'}</div>
    <div className="av-kpis"><Kpi icon="bike" label="Being offered now" value={board.filter(b => b.state === 'offering').length} /><Kpi icon="users" label="Open to all riders" value={board.filter(b => b.state === 'pool').length} /><Kpi icon="alert" label="Need a person" value={board.filter(b => b.state === 'escalated').length} tone={board.some(b => b.state === 'escalated') ? 'red' : ''} /></div>
    <Card title="Live offers" sub="Orders waiting for a rider and who has been asked" pad={false}><Table rows={live} empty="No order is waiting for a rider." cols={[
      { k: 'id', h: 'Order', r: r => <b>{r.id}</b> }, { k: 'rest', h: 'Kitchen', r: r => r.rest },
      { k: 's', h: 'State', r: r => <Badge kind={STATE[r.state][0]}>{STATE[r.state][1]}</Badge> },
      { k: 'to', h: 'Offered to', r: r => r.to ? <span>{r.to.name} <span className="xs muted">try {r.n}{r.until ? ', ' + Math.max(0, Math.ceil((r.until - now) / 1000)) + 's left' : ''}</span></span> : '—' },
      { k: 't', h: 'Already tried', r: r => (r.tried || []).length ? r.tried.map(t => t.name + ' (' + (t.res === 'timeout' ? 'no answer' : 'declined') + ')').join(', ') : '—' },
      { k: 'a', h: '', r: r => edit && <div className="row" style={{ gap: 6 }}><Btn onClick={() => { Promise.resolve(A.autoOffer.openPool(r.id)).then(x => x && x.error ? toast(x.error, 'error') : toast('Open to every online rider')); }}>Open to all</Btn><Btn onClick={() => { Promise.resolve(A.autoOffer.reoffer(r.id)).then(x => x && x.error ? toast(x.error, 'error') : toast('Sent back through the merit order')); }}>Offer again</Btn></div> }]} /></Card>
    <Card title="The rules" sub="Starting values are yours to set. None is a legal figure." right={edit && f && <Btn kind="pri" onClick={save}>Save</Btn>}>
      <div className="row between" style={{ marginBottom: 10 }}><b>Automatic offers</b><Switch on={c.on} onChange={v => edit && up('on', v)} label="Automatic offers" /></div>
      <div className="av-grid2">
        <Field label="Seconds to accept" hint="15 to 180"><input className="av-input" type="number" value={c.secs} disabled={!edit} onChange={e => up('secs', e.target.value)} /></Field>
        <Field label="Riders to try before the fallback" hint="1 to 10"><input className="av-input" type="number" value={c.maxOffers} disabled={!edit} onChange={e => up('maxOffers', e.target.value)} /></Field>
        <Field label="Start offering this many minutes before the food is ready" hint="So the rider is already on the way. 0 means when it is ready."><input className="av-input" type="number" value={c.leadMins} disabled={!edit} onChange={e => up('leadMins', e.target.value)} /></Field>
        <Field label="If nobody accepts"><select className="av-select" value={c.fallback} disabled={!edit} onChange={e => up('fallback', e.target.value)}><option value="pool">Open to every online rider</option><option value="supervisor">Send to a person here</option></select></Field>
        <Field label="Lowest customer rating to be offered (0 = no limit)" hint="Riders with fewer than 3 ratings are not filtered"><input className="av-input" type="number" step="0.1" value={c.minRating} disabled={!edit} onChange={e => up('minRating', e.target.value)} /></Field>
        <Field label="Furthest rider to be offered, in km (0 = no limit)" hint="Only applies when the rider's distance is known"><input className="av-input" type="number" value={c.maxKm} disabled={!edit} onChange={e => up('maxKm', e.target.value)} /></Field>
      </div>
      <div className="row" style={{ gap: 8, margin: '10px 0' }}><Switch on={c.allowBusy} onChange={v => edit && up('allowBusy', v)} label="Offer to riders already on a job" /><span className="sm">Offer to riders who are already on a delivery</span></div>
      <b className="sm">How much each factor counts</b><div className="xs muted" style={{ marginBottom: 6 }}>Any numbers work: they are shared out as percentages.</div>
      <div className="av-grid2">{AD.WEIGHTS.map(([k, label]) => <Field key={k} label={label + ' (' + Math.round((Number(c.weights[k]) || 0) / tot * 100) + '%)'}><input className="av-input" type="number" value={c.weights[k]} disabled={!edit} onChange={e => upW(k, e.target.value)} /></Field>)}</div>
      <div className="av-note" style={{ marginTop: 10 }}>Distance uses the rider's last shared position when the kitchen has a location. Otherwise it uses the place grouping from Dispatch places. A rider who refuses or lets the timer run out is not asked again for that order.</div>
    </Card>
    <Card title="Which vehicle carries how much" sub="How many items a size usually carries. Orders above a limit are only shown to riders on the next size up. A kitchen can still choose differently.">
      <VehLimits edit={edit} />
    </Card>
    <Card title="How riders answer offers" sub="Offers made, taken, declined and not answered. A figure needs 3 offers." pad={false}><Table rows={names.map(n => ({ id: n, ...resp[n] }))} empty="No offers have been answered yet." cols={[{ k: 'n', h: 'Rider', r: r => <b>{r.id}</b> }, { k: 'o', h: 'Offered', r: r => r.offered }, { k: 't', h: 'Taken', r: r => r.taken }, { k: 'd', h: 'Declined', r: r => r.declined }, { k: 'x', h: 'No answer', r: r => r.timeout }, { k: 'p', h: 'Answer rate', r: r => r.pct == null ? '—' : r.pct + '%' }]} /></Card>
  </div>);
}
