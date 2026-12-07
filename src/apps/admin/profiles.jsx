import React, { useEffect, useMemo, useState } from 'react';
import { A } from '../../store';
import { Badge, Btn, Card, Table, Seg } from './ui';
import { restName, dt } from './data';
import * as PF from '../../data/profiles';
import { saveFile } from '../../core/ui';

const nd = <span className="sub">not enough data</span>, v = (x, u = '') => (x == null ? nd : x + u);

export function Profiles({ s }) {
  const [tab, setTab] = useState('rest'), orders = s.orders;
  const rests = useMemo(() => [...new Set(orders.filter(o => o.kind !== 'chef').map(o => o.rest))], [orders]);
  const cour = useMemo(() => [...new Set(orders.map(o => o.courier && o.courier.name).filter(Boolean))], [orders]);
  const custs = useMemo(() => PF.customerNames(orders), [orders]);
  const [sh, setSh] = useState(null); useEffect(() => { A.srvRead('/admin/shifts').then(r => r && setSh(r.couriers)); }, [tab]);
  const hours = n => { const c = sh && sh.find(x => x.name === n); if (!c) return null; const w = Date.now() - 7 * 864e5, m = c.shifts.filter(x => x.start > w).reduce((t, x) => t + ((x.end || Date.now()) - x.start) / 60000, 0); return Math.round(m / 6) / 10; };
  return (<div className="av-stack">
    <Seg value={tab} onChange={setTab} items={[['rest', 'Restaurants'], ['cour', 'Couriers'], ['cust', 'Customer behaviour']]} />
    <div className="av-note"><b>How these are worked out.</b> {PF.METHOD[tab === 'rest' ? 'restaurant' : tab === 'cour' ? 'courier' : 'customer']} Fewer than {PF.MIN_N} orders is shown as “not enough data”, never as a score. A restaurant or courier who disagrees with a figure can ask for it to be checked: record that in Record books, “Partner performance”.</div>
    {tab === 'rest' && <Card pad={false}><Table rows={rests.map(id => ({ id, p: PF.restaurantProfile(orders, id) }))} empty="No restaurants yet." cols={[{ k: 'n', h: 'Restaurant', r: r => <b>{restName(r.id)}</b> }, { k: 'o', h: 'Orders', r: r => r.p.n }, { k: 'd', h: 'Delivered', r: r => r.p.delivered }, { k: 'a', h: 'Avg accept (min)', r: r => r.p.enough ? v(r.p.avgAccept) : nd }, { k: 'p', h: 'Prep overrun (min)', r: r => r.p.enough ? v(r.p.prepOverrun) : nd }, { k: 'x', h: 'Declined', r: r => r.p.enough ? v(r.p.declinedPct, '%') : nd }, { k: 'c', h: 'Cancelled', r: r => r.p.enough ? v(r.p.cancelledPct, '%') : nd }, { k: 'r', h: 'Rating', r: r => r.p.ratings >= PF.MIN_N ? r.p.rating + ' (' + r.p.ratings + ')' : nd }]} /></Card>}
    {tab === 'cour' && <Card pad={false}><Table rows={cour.map(id => ({ id, p: PF.courierProfile(orders, id) }))} empty="No couriers with jobs yet." cols={[{ k: 'n', h: 'Courier', r: r => <b>{r.id}</b> }, { k: 'j', h: 'Jobs', r: r => r.p.jobs }, { k: 'd', h: 'Delivered', r: r => r.p.delivered }, { k: 'f', h: 'Failed', r: r => r.p.failed }, { k: 'l', h: 'Released', r: r => r.p.released }, { k: 'fp', h: 'Failure rate', r: r => r.p.enough ? v(r.p.failurePct, '%') : nd }, { k: 't', h: 'Avg delivery (min)', r: r => r.p.enough ? v(r.p.avgDelivery) : nd }, { k: 'h', h: 'Hours online, 7 days', r: r => sh ? v(hours(r.id)) : <span className="sub">server not connected</span> }, { k: 'r', h: 'Rating', r: r => r.p.ratings >= PF.MIN_N ? r.p.rating + ' (' + r.p.ratings + ')' : nd }]} /></Card>}
    {tab === 'cust' && <Card pad={false}><Table rows={custs.map(id => ({ id, p: PF.customerBehaviour(orders, id, restName) }))} empty="No customers yet." cols={[{ k: 'n', h: 'Customer', r: r => <b>{r.id}</b> }, { k: 'o', h: 'Orders', r: r => r.p.n }, { k: 'sp', h: 'Spent', r: r => '₦' + r.p.spend.toLocaleString() }, { k: 'b', h: 'Avg basket', r: r => r.p.avgBasket == null ? nd : '₦' + r.p.avgBasket.toLocaleString() }, { k: 'fr', h: 'Favourite', r: r => r.p.enough ? v(r.p.favRest) : nd }, { k: 'h', h: 'Usual hour', r: r => r.p.enough ? v(r.p.peakHour) : nd }, { k: 'cx', h: 'Cancelled', r: r => r.p.cancelled }, { k: 'l', h: 'Last order', r: r => r.p.lastAt ? dt(r.p.lastAt) : '–' }]} /></Card>}
  </div>);
}

export function CommLog({ s }) {
  const [q, setQ] = useState(''), [k, setK] = useState('all'), [srv, setSrv] = useState([]); useEffect(() => { A.srvRead('/admin/commlog').then(r => r && setSrv(r.log)); }, []);
  const all = (srv.length ? srv.map(x => ({ ...x, id: 'S' + x.id })) : (s.commLog || [])).sort((a, b) => b.at - a.at);
  const rows = all.filter(x => (k === 'all' || x.kind === k) && (!q || (x.trigger + x.category + x.to).toLowerCase().includes(q.toLowerCase())));
  const csv = () => { const e = t => '"' + String(t == null ? '' : t).replace(/"/g, '""') + '"'; saveFile('foodverse-communication-log.csv', 'id,time,to,channel,category,kind,trigger,status\n' + rows.map(x => [x.id, new Date(x.at).toISOString(), x.to, x.channel, x.category, x.kind, x.trigger, x.status].map(e).join(',')).join('\n')); };
  return (<div className="av-stack"><div className="av-note"><b>What this is.</b> Every notice the app sends is listed here with who it went to (a role, never a name), why it was sent and whether it was a service message or marketing. When a server is connected this shows the server’s log: push notices about live orders and notices phones reported (marked device-reported). Without a server it shows this device’s own notices. There is no SMS or email sending, so none is logged.</div>
    <div className="av-toolbar"><label className="av-search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search the log" aria-label="Search communications" /></label><Seg value={k} onChange={setK} items={[['all', 'All'], ['transactional', 'Service'], ['marketing', 'Marketing']]} /><Btn onClick={csv}>Download CSV</Btn></div>
    <Card pad={false}><Table rows={rows.slice(0, 200)} empty="Nothing sent yet." cols={[{ k: 'i', h: 'ID', r: x => <span className="mono">{x.id}</span> }, { k: 't', h: 'When', r: x => dt(x.at) }, { k: 'to', h: 'To', r: x => x.to }, { k: 'c', h: 'Category', r: x => x.category }, { k: 'k', h: 'Kind', r: x => <Badge kind={x.kind === 'marketing' ? 'amber' : 'blue'}>{x.kind === 'marketing' ? 'Marketing' : 'Service'}</Badge> }, { k: 'g', h: 'Why it was sent', r: x => x.trigger }, { k: 's', h: 'Status', r: x => x.status + (x.src === 'device' ? ' · device-reported' : '') }]} /></Card></div>);
}
