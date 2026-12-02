import React, { useMemo, useState } from 'react';
import { A } from '../../store';
import { Ic, toast, saveFile } from '../../core/ui';
import { naira, vatIn } from '../../core/format';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg, Search, Bars, Ask, Field, Sev, Row, Switch } from './ui';
import { TypeBadge, StatusBadge, DocBadge, DisputeBadge, disputeTone } from './drawers';
import * as D from './data';
import { Chargebacks } from './gov';
import { StatementImport } from './recon';
import { ChartBox, IdLookup, UrgentAlerts, DocViewer } from './extra';
import { AnalyticsLab, Gauges } from './charts2';

const csv = (name, head, rows) => { const esc = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; saveFile(name, head.join(',') + '\n' + rows.map(r => r.map(esc).join(',')).join('\n'), 'File saved'); };
const money = n => naira(n);
export const TONE = { ok: 'green', bad: 'red', gold: 'amber', blue: 'blue', orange: 'orange', slate: 'slate', grey: '' };
const TXS = { settled: 'ok', failed: 'bad', frozen: 'orange', refunded: 'blue', held: 'slate', pending: 'gold' };

/* ================= Overview ================= */
export function Overview() {
  const { s, go, open } = useAdmin(), tx = useMemo(() => D.transactions(s), [s]), q = D.queues(s), m = D.monitor(s), r = D.report(s, 7), rec = D.reconcile(s, tx);
  const held = D.sumKind(tx, ['hold']), fees = D.sumKind(tx, ['fee']);
  return (<div className="av-stack">
    <div className="av-kpis">
      <Kpi icon="trend" label="Gross volume" value={money(r.gmv)} sub={`Last 7 days · ${r.counts.orders} ${r.counts.orders === 1 ? 'order' : 'orders'}, ${r.counts.contracts} contracts`} tone="blue" onClick={() => go('reports')} />
      <Kpi icon="bank" label="Platform revenue" value={money(fees)} sub="Fees released to FoodVerse" tone="indigo" onClick={() => go('tx')} />
      <Kpi icon="lock" label="Held in escrow" value={money(held)} sub="Not yet released" tone="slate" onClick={() => go('tx')} />
      <Kpi icon="shield" label="Needs approval" value={q.total - q.disputes.length} sub="Applications, documents, reviews" tone={q.total - q.disputes.length ? 'gold' : ''} onClick={() => go('approvals')} />
      <Kpi icon="alert" label="Open disputes" value={q.disputes.length} sub={q.disputes.length ? money(q.disputes.reduce((t, d) => t + d.escrow.held, 0)) + ' frozen' : 'All clear'} tone={q.disputes.length ? 'bad' : ''} onClick={() => go('disputes')} />
      <Kpi icon="bag" label="Live orders" value={m.live.length} sub={`${m.alerts.filter(a => a.sev === 'high').length} urgent alerts`} tone={m.alerts.some(a => a.sev === 'high') ? 'gold' : ''} onClick={() => go('monitor')} />
    </div>
    <Card title="Health at a glance" sub="Last 30 days against targets: green is fine, amber is watch, red is act"><Gauges s={s} /></Card>
    <div className="av-grid2">
      <Card title="Volume, last 7 days" sub="Customer payments received"><ChartBox data={r.series.slice(-7).map(x => ({ l: x.l.split(' ')[0], v: x.gmv }))} fmt={v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'm' : Math.round(v / 1e3) + 'k'} aria="Volume per day" /></Card>
      <Card title="Needs attention" sub={m.alerts.length + q.total ? 'Most urgent first' : 'Nothing is waiting'} pad={false}>
        {!m.alerts.length && !q.total && <div className="av-empty">Nothing needs your attention.</div>}
        <ul className="av-list">{[...m.alerts.filter(a => a.sev !== 'info').slice(0, 4).map(a => ({ k: a.id, sev: a.sev, icon: a.icon, t: a.title, s: a.sub, f: () => open(...a.open) })), ...q.apps.map(a => ({ k: a.ref, sev: 'med', icon: 'store', t: `Application ${a.ref}: ${a.business || a.name}`, s: `${a.role} · waiting ${D.age(a.ts)}`, f: () => open('app', a.ref) })), ...(q.docs.length ? [{ k: 'docs', sev: 'med', icon: 'file', t: `${q.docs.length} document${q.docs.length > 1 ? 's' : ''} to verify or renew`, s: 'Verification queue', f: () => go('approvals') }] : [])].slice(0, 6).map(a => <li key={a.k}><button type="button" onClick={a.f}><Sev s={a.sev} /><span className="dot"><Ic n={a.icon} s={15} /></span><span className="grow"><b>{a.t}</b><em>{a.s}</em></span><Ic n="nav" s={15} /></button></li>)}</ul>
      </Card>
    </div>
    <ColourKey />
    <div className="av-grid2">
      <Card title="Money in the last transactions" pad={false} right={<Btn sm onClick={() => go('tx')}>All transactions</Btn>}>
        <Table rows={tx.slice(0, 6)} onRow={t => open('tx', t.id)} cols={[{ k: 'k', h: 'Type', r: t => <Badge kind={D.KIND[t.kind][1]}>{D.KIND[t.kind][0]}</Badge> }, { k: 'l', h: 'Who', r: t => <><b>{t.label}</b><div className="sub">{t.from} → {t.to}</div></> }, { k: 'a', h: 'Amount', right: true, r: t => <b>{money(t.amount)}</b> }]} />
      </Card>
      <Card title="Platform health" sub="Checks that run on every update">
        <ul className="av-plain">
          <li><span>Escrow reconciliation</span><Badge kind={rec.issues.length ? 'bad' : 'ok'} dot>{rec.issues.length ? rec.issues.length + ' mismatch' : 'Balanced'}</Badge></li>
          <li><span>Contract ledgers</span><Badge kind={D.contracts(s).filter(c => c.kind === 'chef').every(c => D.verifyOK(c)) ? 'ok' : 'bad'} dot>{D.contracts(s).filter(c => c.kind === 'chef').every(c => D.verifyOK(c)) ? 'All verified' : 'Tampering detected'}</Badge></li>
          <li><span>Dispute rate</span><b>{(r.disputeRate * 100).toFixed(1)}%</b></li>
          <li><span>Order cancel rate</span><b>{(r.orderCancelRate * 100).toFixed(1)}%</b></li>
          <li><span>Suspended accounts</span><b>{Object.keys(s.admin.suspended).filter(k => D.parties(s).some(p => p.key === k && p.suspended)).length}</b></li>
        </ul>
      </Card>
    </div>
  </div>);
}

/* ================= Transactions ================= */
export function Transactions() {
  const { s, open } = useAdmin(), all = useMemo(() => D.transactions(s), [s]), [kind, setKind] = useState('all'), [q, setQ] = useState(''), [range, setRange] = useState('all'), [imp, setImp] = useState(false);
  const since = range === 'all' ? 0 : Date.now() - (+range) * D.D;
  const rows = all.filter(t => (kind === 'all' || t.kind === kind) && t.ts >= since && (!q || (t.id + t.key + t.ref + t.from + t.to + t.label + (t.parties || []).map(p => p.name).join(' ')).toLowerCase().includes(q.toLowerCase())));
  const rec = D.reconcile(s, all);
  return (<div className="av-stack">
    {imp && <StatementImport onClose={() => setImp(false)} />}
    <IdLookup />
    <div className="av-kpis">
      <Kpi icon="download" label="Received from customers" value={money(rec.inflow)} tone="blue" />
      <Kpi icon="upload" label="Released and refunded" value={money(rec.out)} tone="green" sub={`Refunds ${money(D.sumKind(all, ['refund']))}`} />
      <Kpi icon="lock" label="Held in escrow" value={money(rec.held)} tone="slate" />
    </div>
    <Card title="Reconciliation" right={<Btn sm icon="upload" onClick={() => setImp(true)}>Reconcile a statement</Btn>} sub="Money in must equal money out plus money held" tone={Math.abs(rec.diff) < 1 && !rec.issues.length ? '' : 'warn'}>
      <ul className="av-plain"><li><span>Received − released − refunded − held</span><b className={Math.abs(rec.diff) < 1 ? 'okc' : 'badc'}>{money(rec.diff)}</b></li></ul>
      {rec.issues.map(i => <div key={i.id} className="av-note bad"><b>{i.id}</b>: {i.text}</div>)}
      {Math.abs(rec.diff) >= 1 && <p className="av-hint">A difference here usually means a food order with a custom delivery fee or a promo. Open the order to see its split.</p>}
    </Card>
    <div className="av-toolbar"><Seg value={kind} onChange={setKind} items={[['all', 'All'], ...Object.entries(D.KIND).map(([k, v]) => [k, v[0]])]} /><div className="row" style={{ gap: 8 }}><select className="av-select" value={range} onChange={e => setRange(e.target.value)} aria-label="Period"><option value="all">All time</option><option value="1">Last 24h</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select><Search value={q} onChange={setQ} placeholder="Search id, party, reference" /><Btn icon="download" onClick={() => csv('foodverse-transactions.csv', ['transaction_id', 'timestamp_iso', 'type', 'label', 'from', 'to', 'amount', 'status', 'reference'], rows.map(t => [t.id, new Date(t.ts).toISOString(), t.kind, t.label, t.from, t.to, t.amount, t.status, t.ref]))}>Export</Btn></div></div>
    <Card pad={false} title={`${rows.length} transaction${rows.length === 1 ? '' : 's'}`} sub={`Total ${money(rows.reduce((a, t) => a + t.amount, 0))}`}>
      <Table rows={rows.slice(0, 80)} onRow={t => open('tx', t.id)} empty="No transactions match." cols={[
        { k: 'i', h: 'Transaction ID', r: t => <><span className="mono txid">{t.id}</span><div className="sub">{D.dts(t.ts)}</div></> },
        { k: 'k', h: 'Type', r: t => <Badge kind={D.KIND[t.kind][1]}>{D.KIND[t.kind][0]}</Badge> },
        { k: 'f', h: 'From → To', r: t => <><b>{t.from}</b><div className="sub">→ {t.to}</div></> },
        { k: 'p', h: 'Parties', r: t => <div className="chips">{(t.parties || []).map((p, i) => <TypeBadge key={i} t={p.role} />)}</div> },
        { k: 'r', h: 'Reference', r: t => <><span className="mono">{t.ref}</span>{t.relNo > 0 && t.parties.length > 1 && <div className="sub">{D.ord(t.relNo)} of {t.relOf} between these two</div>}</> },
        { k: 's', h: 'Status', r: t => <Badge kind={TXS[t.status] || 'gold'} dot>{t.status}</Badge> },
        { k: 'a', h: 'Amount', right: true, r: t => <b>{money(t.amount)}</b> }]} tone={t => TONE[TXS[t.status]] || ''} />
      {rows.length > 80 && <p className="av-hint" style={{ padding: '0 18px 14px' }}>Showing the latest 80. Export for the full list.</p>}
    </Card>
  </div>);
}

/* ================= Approvals ================= */
export function Approvals() {
  const { s, open, can } = useAdmin(), q = D.queues(s), [tab, setTab] = useState('apps'), [ask, setAsk] = useState(null);
  const docs = q.docs;
  return (<div className="av-stack">
    <div className="av-toolbar"><Seg value={tab} onChange={setTab} items={[['apps', 'Applications', q.apps.length], ['docs', 'Documents', docs.length], ['big', 'High value', q.big.length], ['payouts', 'Payouts', q.payouts.length]]} />
      <p className="av-hint" style={{ margin: 0 }}>Waiting time turns amber after 12h and red after 24h.</p></div>
    {tab === 'apps' && <Card pad={false} title="Partner applications" sub="Restaurants and couriers asking to join"><Table rows={q.apps} empty="No applications waiting." onRow={a => open('app', a.ref)} cols={[
      { k: 'n', h: 'Applicant', r: a => <><b>{a.business || a.name}</b><div className="sub">{a.ref} · {a.email}</div></> }, { k: 'r', h: 'Role', r: a => <TypeBadge t={a.role} /> },
      { k: 'd', h: 'Documents', r: a => { const d = a.docs || [], ok = d.filter(x => x.status === 'verified').length; return <span>{ok}/{d.length} verified</span>; } },
      { k: 'w', h: 'Waiting', r: a => <span className={'sla ' + slaOf(a.ts)}>{D.age(a.ts)}</span> }, { k: 's', h: 'Status', r: a => <Badge kind={a.status === 'info' ? 'gold' : 'blue'} dot>{a.status === 'info' ? 'Awaiting applicant' : 'To review'}</Badge> }, { k: 'x', h: '', right: true, r: () => <Ic n="nav" s={15} /> }]} tone={a => a.status === 'info' ? 'amber' : 'blue'} /></Card>}
    {tab === 'docs' && <Card pad={false} title="Document verification" sub="Check the document, then verify or reject with a reason"><Table rows={docs} empty="All documents are verified." cols={[
      { k: 'n', h: 'Document', r: d => <><b>{d.name}</b><div className="sub">{d.subject}{d.prevExp && d.exp !== d.prevExp ? ' · renewal, was ' + d.prevExp : ''}</div><DocViewer d={d} /></> }, { k: 'r', h: 'Role', r: d => <TypeBadge t={d.owner === 'rest' ? 'restaurant' : d.owner} /> },
      { k: 'e', h: 'Expiry', r: d => d.exp || '–' }, { k: 's', h: 'Status', r: d => <DocBadge d={d} /> },
      { k: 'a', h: '', right: true, r: d => can('verify') ? <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><Btn sm kind="pri" onClick={() => A.adm.verifyDoc({ owner: d.owner, id: d.docId, status: 'verified', label: d.name })}>Verify</Btn><Btn sm kind="danger" onClick={() => setAsk(d)}>Reject</Btn></div> : null }]} /></Card>}
    {tab === 'big' && <Card pad={false} title="High-value contracts" sub={`At or above ${money(s.admin.cfg.reviewAbove)}. Review the terms, then mark reviewed.`}><Table rows={q.big} empty="Nothing above the threshold." onRow={c => open('contract', c.id)} cols={[
      { k: 'i', h: 'Contract', r: c => <><b>{c.id}</b><div className="sub">{c.kind === 'catering' ? 'Catering' : 'Chef'} · {D.providerName(s, c)}</div></> }, { k: 'c', h: 'Customer', r: c => c.alias }, { k: 's', h: 'Status', r: c => <StatusBadge c={c} /> }, { k: 'a', h: 'Value', right: true, r: c => <b>{money(c.price.total)}</b> },
      { k: 'x', h: '', right: true, r: c => can('approve') ? <Btn sm onClick={e => { e.stopPropagation(); A.adm.markReviewed(c.id, c.id); }}>Mark reviewed</Btn> : null }]} /></Card>}
    {tab === 'payouts' && <Card pad={false} title="Payouts in progress" sub="Withdrawals still processing"><Table rows={q.payouts} empty="No payouts are waiting." cols={[
      { k: 'n', h: 'Party', r: p => <><b>{p.subject}</b><div className="sub">{p.id}</div></> }, { k: 'w', h: 'Requested', r: p => D.dt(p.ts) }, { k: 'a', h: 'Amount', right: true, r: p => <b>{money(p.amount)}</b> },
      { k: 'x', h: '', right: true, r: p => can('payouts') ? <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><Btn sm kind="pri" onClick={() => A.adm.setPayout(p.owner, p.id, 'Paid')}>Mark paid</Btn><Btn sm kind="danger" onClick={() => A.adm.setPayout(p.owner, p.id, 'Failed')}>Mark failed</Btn></div> : null }]} /></Card>}
    {ask && <Ask title="Reject document" text={`${ask.name} for ${ask.subject}. They are told what to fix.`} field="Reason" required danger label="Reject" onNo={() => setAsk(null)} onYes={r => { A.adm.verifyDoc({ owner: ask.owner, id: ask.docId, status: 'rejected', reason: r, label: ask.name }); setAsk(null); }} />}
  </div>);
}
const slaOf = ts => { const h = D.hoursSince(ts); return h > 24 ? 'red' : h > 12 ? 'amber' : 'ok'; };

/* ================= Disputes ================= */
export function Disputes() {
  const { s, open } = useAdmin(), all = D.contracts(s).filter(c => c.dispute), [tab, setTab] = useState('open');
  const rows = all.filter(c => tab === 'open' ? c.status === 'disputed' : c.status !== 'disputed').sort((a, b) => b.dispute.ts - a.dispute.ts);
  const open_ = all.filter(c => c.status === 'disputed');
  return (<div className="av-stack">
    <div className="av-kpis"><Kpi icon="alert" label="Open disputes" value={open_.length} tone={open_.length ? 'gold' : ''} /><Kpi icon="lock" label="Funds frozen" value={money(open_.reduce((t, c) => t + c.escrow.held, 0))} tone="orange" /><Kpi icon="scale" label="Resolved" value={all.length - open_.length} tone="green" sub={`${all.filter(c => disputeTone(c)[1] === 'Dismissed').length} dismissed`} /></div>
    <div className="av-toolbar"><Seg value={tab} onChange={setTab} items={[['open', 'Open', open_.length], ['done', 'Resolved']]} /></div>
    <Chargebacks />
    <Card pad={false} title="Disputes" sub="Open one to see the evidence and decide"><Table rows={rows} empty={tab === 'open' ? 'No open disputes.' : 'Nothing resolved yet.'} onRow={c => open('contract', c.id)} cols={[
      { k: 'i', h: 'Case', r: c => <><b>{c.id}</b><div className="sub">{c.kind === 'catering' ? 'Catering' : 'Hire a Chef'} · {(s.admin.owners[c.id] || {}).name || 'Unassigned'}</div></> }, { k: 'r', h: 'Reason', r: c => <><b>{c.dispute.reason}</b><div className="sub clamp">{c.dispute.text}</div></> },
      { k: 'p', h: 'Between', r: c => <>{c.alias}<div className="sub">vs {D.providerName(s, c)}</div></> }, { k: 'o', h: 'Open', r: c => <span className={'sla ' + slaOf(c.dispute.ts)}>{D.age(c.dispute.ts)}</span> },
      { k: 'm', h: 'Amount', right: true, r: c => <b>{money(c.status === 'disputed' ? c.escrow.held : c.dispute.refundAmount != null ? c.dispute.refundAmount : c.escrow.refunded)}</b> }, { k: 's', h: 'Status', r: c => <DisputeBadge c={c} /> }]} tone={c => TONE[disputeTone(c)[0]]} /></Card>
  </div>);
}

/* ================= Live monitoring ================= */
export function Monitor() {
  const { s, open } = useAdmin(), m = D.monitor(s), cols = [['new', 'New', 'blue'], ['prep', 'Preparing', 'amber'], ['ready', 'Ready, no courier', 'red'], ['way', 'On the way', 'green']];
  return (<div className="av-stack">
    <div className="av-kpis"><Kpi icon="bag" label="Live orders" value={m.live.length} tone="blue" /><Kpi icon="bike" label="Couriers online" value={m.couriersOnline} tone="green" /><Kpi icon="store" label="Restaurants" value={m.restBusy ? 'Busy' : m.restOpen ? 'Open' : 'Closed'} sub="Royal Taste status" tone={m.restOpen ? '' : 'gold'} /></div>
    <Card title="Order board" sub="Updates live" pad={false}>
      <div className="av-board">{cols.map(([k, l, t]) => <section key={k} className={'col ' + t}><h4>{l}<em>{m.stage[k].length}</em></h4>{!m.stage[k].length && <p className="av-hint">None</p>}{m.stage[k].map(o => <button type="button" key={o.id} onClick={() => open('order', o.id)} className="tile"><b>{o.id}</b><span>{D.restName(o.rest)}</span><em>{money(o.total)} · {D.age(o.t0)}</em>{o.allergy && <Badge kind="bad">Allergy</Badge>}</button>)}</section>)}</div>
    </Card>
    <Card title="Alerts" sub="What could go wrong next" pad={false}>
      {!m.alerts.length && <div className="av-empty">No alerts. Everything is on track.</div>}
      <ul className="av-list">{m.alerts.map(a => <li key={a.id}><button type="button" onClick={() => open(...a.open)}><Sev s={a.sev} /><span className="dot"><Ic n={a.icon} s={15} /></span><span className="grow"><b>{a.title}</b><em>{a.sub}</em></span><Ic n="nav" s={15} /></button></li>)}</ul>
    </Card>
  </div>);
}

/* ================= Orders and bookings ================= */
export function Orders() {
  const { s, open } = useAdmin(), [f, setF] = useState('all'), [q, setQ] = useState('');
  const rows = s.orders.filter(o => o.kind !== 'chef').filter(o => (f === 'all' || (f === 'live' ? !D.CLOSED.includes(o.status) : f === 'flag' ? s.admin.flags[o.id] : f === 'allergy' ? o.allergy : D.CLOSED.includes(o.status))) && (!q || (o.id + (o.cust || '') + D.restName(o.rest)).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.t0 - a.t0);
  return (<div className="av-stack"><div className="av-toolbar"><Seg value={f} onChange={setF} items={[['all', 'All'], ['live', 'Live'], ['done', 'Closed'], ['allergy', 'Allergy'], ['flag', 'Flagged']]} /><Search value={q} onChange={setQ} placeholder="Search orders" /></div>
    <Card pad={false}><Table rows={rows} empty="No orders." onRow={o => open('order', o.id)} cols={[{ k: 'i', h: 'Order', r: o => <b className="mono">{o.id}</b> }, { k: 'r', h: 'Restaurant', r: o => D.restName(o.rest) }, { k: 'c', h: 'Customer', r: o => o.cust || 'Customer' }, { k: 'w', h: 'Placed', r: o => D.dt(o.t0) },
      { k: 'f', h: '', r: o => <>{o.allergy && <Badge kind="bad">Allergy</Badge>} {s.admin.flags[o.id] && <Badge kind="gold">Flagged</Badge>}</> }, { k: 's', h: 'Status', r: o => <Badge kind={o.status === 'delivered' ? 'ok' : D.CLOSED.includes(o.status) ? 'bad' : 'blue'} dot>{o.status}</Badge> }, { k: 't', h: 'Total', right: true, r: o => <b>{money(o.total)}</b> }]} tone={o => o.status === 'delivered' ? 'green' : D.CLOSED.includes(o.status) ? 'red' : s.admin.flags[o.id] ? 'amber' : 'blue'} /></Card></div>);
}
export function Bookings({ kind }) {
  const { s, open } = useAdmin(), [f, setF] = useState('all'), rows = D.contracts(s).filter(c => c.kind === kind && (f === 'all' || (f === 'live' ? !['completed', 'cancelled', 'declined', 'expired'].includes(c.status) : f === 'disp' ? c.status === 'disputed' : ['completed', 'cancelled', 'declined', 'expired'].includes(c.status)))).sort((a, b) => b.createdAt - a.createdAt);
  return (<div className="av-stack"><div className="av-toolbar"><Seg value={f} onChange={setF} items={[['all', 'All'], ['live', 'Active'], ['disp', 'Disputed'], ['done', 'Closed']]} /></div>
    <Card pad={false}><Table rows={rows} empty="Nothing here." onRow={c => open('contract', c.id)} cols={[{ k: 'i', h: 'Contract', r: c => <b className="mono">{c.id}</b> }, { k: 'p', h: kind === 'chef' ? 'Chef' : 'Caterer', r: c => D.providerName(s, c) }, { k: 'c', h: 'Customer', r: c => c.alias }, { k: 'd', h: 'Date', r: c => c.date || D.dd(c.createdAt) }, { k: 's', h: 'Status', r: c => <StatusBadge c={c} /> },
      { k: 'e', h: 'In escrow', right: true, r: c => money(c.escrow.held) }, { k: 't', h: 'Total', right: true, r: c => <b>{money(c.price.total)}</b> }]} tone={c => c.status === 'disputed' ? 'amber' : ['declined', 'cancelled', 'expired'].includes(c.status) ? 'red' : c.status === 'completed' ? 'green' : 'blue'} /></Card></div>);
}

/* ================= People ================= */
export function People() {
  const { s, open } = useAdmin(), all = useMemo(() => D.parties(s), [s]), [t, setT] = useState('all'), [q, setQ] = useState(''), [sus, setSus] = useState(false);
  const rows = all.filter(p => (t === 'all' || p.type === t) && (!sus || p.suspended) && (!q || (p.name + (p.email || '')).toLowerCase().includes(q.toLowerCase())));
  const n = k => all.filter(p => p.type === k).length;
  return (<div className="av-stack">
    <div className="av-kpis"><Kpi icon="users" label="Accounts and partners" value={all.length} /><Kpi icon="ban" label="Suspended" value={all.filter(p => p.suspended).length} tone={all.some(p => p.suspended) ? 'orange' : ''} /><Kpi icon="alert" label="High risk" value={all.filter(p => p.riskLevel === 'high').length} tone={all.some(p => p.riskLevel === 'high') ? 'gold' : ''} /></div>
    <div className="av-toolbar"><Seg value={t} onChange={setT} items={[['all', 'All'], ['customer', 'Customers', n('customer')], ['restaurant', 'Restaurants', n('restaurant')], ['chef', 'Chefs', n('chef')], ['caterer', 'Caterers', n('caterer')], ['courier', 'Couriers', n('courier')]]} />
      <div className="row" style={{ gap: 8 }}><button type="button" className="av-btn" aria-pressed={sus} onClick={() => setSus(!sus)}><Ic n="ban" s={15} />Suspended only</button><Search value={q} onChange={setQ} placeholder="Search name or email" /><Btn icon="download" onClick={() => csv('foodverse-people.csv', ['name', 'type', 'email', 'status', 'risk', 'jobs', 'value'], rows.map(p => [p.name, p.type, p.email, p.suspended ? 'suspended' : 'active', p.riskLevel, p.orders, p.value]))}>Export</Btn></div></div>
    <Card pad={false}><Table rows={rows} empty="No one matches." onRow={p => open('party', p.id)} cols={[
      { k: 'n', h: 'Name', r: p => <><b>{p.name}</b><div className="sub">{p.email || p.area || ''}</div></> }, { k: 't', h: 'Type', r: p => <TypeBadge t={p.type} /> },
      { k: 'r', h: 'Rating', r: p => p.rating ? p.rating + ' ★' : '–' }, { k: 'o', h: 'Jobs', right: true, r: p => p.orders }, { k: 'v', h: 'Value', right: true, r: p => money(p.value) },
      { k: 'k', h: 'Risk', r: p => <Badge kind={p.riskLevel === 'high' ? 'bad' : p.riskLevel === 'medium' ? 'gold' : 'ok'}>{p.riskLevel}</Badge> }, { k: 's', h: 'Status', r: p => <Badge kind={p.suspended ? 'orange' : 'ok'} dot>{p.suspended ? 'Suspended' : 'Active'}</Badge> }]} tone={p => p.suspended ? 'orange' : p.riskLevel === 'high' ? 'red' : ''} /></Card></div>);
}

/* ================= Payouts ================= */
export function Payouts() {
  const { s, open, can } = useAdmin(), tx = D.transactions(s).filter(t => t.kind === 'payout'), holds = s.admin.payoutHold;
  const owners = [['rest', s.rest.profile.name, 'Restaurant'], ['courier', s.courier.name, 'Courier'], ['chef', 'Chef Amaka Obi', 'Chef'], ['cater', ((s.catAcct && s.catAcct.name) || 'Caterer'), 'Caterer']];
  return (<div className="av-stack">
    <div className="av-note warn" role="note"><b>Records, not bank transfers.</b> "Paid out" here means the platform recorded the withdrawal. FoodVerse does not send money to a bank yet, so a recorded payout is not proof that anyone received it. Match each one against your payment provider or bank statement.</div>
    <div className="av-kpis"><Kpi icon="bank" label="Paid out" value={money(D.sumKind(tx, ['payout'], 'settled'))} tone="teal" /><Kpi icon="clock" label="Processing" value={money(D.sumKind(tx, ['payout'], 'pending'))} tone="gold" /><Kpi icon="lock" label="Parties on hold" value={Object.keys(holds).length} tone={Object.keys(holds).length ? 'orange' : ''} /></div>
    <Card title="Payout controls" sub="Hold a party's withdrawals while you investigate. Escrow is not affected." pad={false}>
      <Table rows={owners.map(o => ({ id: o[0], name: o[1], role: o[2], hold: holds['payout:' + o[0]] }))} cols={[{ k: 'n', h: 'Party', r: o => <b>{o.name}</b> }, { k: 'r', h: 'Role', r: o => <TypeBadge t={o.role.toLowerCase()} /> }, { k: 's', h: 'Withdrawals', r: o => <Badge kind={o.hold ? 'orange' : 'ok'} dot>{o.hold ? 'On hold' : 'Allowed'}</Badge> }, { k: 'x', h: '', right: true, r: o => can('payouts') ? (o.hold ? <Btn sm onClick={() => A.adm.setPayoutHold('payout:' + o.id, o.name, false)}>Release</Btn> : <Btn sm onClick={() => A.adm.setPayoutHold('payout:' + o.id, o.name, true, 'Held by admin for review')}>Hold</Btn>) : null }]} /></Card>
    <Card title="Withdrawal history" pad={false}><Table rows={tx} empty="No withdrawals yet." onRow={t => open('tx', t.id)} cols={[{ k: 'w', h: 'When', r: t => D.dt(t.ts) }, { k: 'n', h: 'Party', r: t => t.to }, { k: 'r', h: 'Role', r: t => <TypeBadge t={t.parties[0].role} /> }, { k: 's', h: 'Status', r: t => <Badge kind={t.status === 'settled' ? 'ok' : t.status === 'failed' ? 'bad' : 'gold'} dot>{t.payoutStatus}</Badge> }, { k: 'a', h: 'Amount', right: true, r: t => <b>{money(t.amount)}</b> }]} /></Card>
  </div>);
}

/* ================= Reports ================= */
export function Reports() {
  const { s } = useAdmin(), [days, setDays] = useState('30'), r = useMemo(() => D.report(s, +days), [s, days]);
  const mix = [['Food orders', r.food, 'amber'], ['Chef bookings', r.chef, 'teal'], ['Catering', r.cat, 'indigo']];
  return (<div className="av-stack">
    <div className="av-toolbar"><Seg value={days} onChange={setDays} items={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /><Btn icon="download" onClick={() => csv('foodverse-report.csv', ['metric', 'value'], [['Gross volume', r.gmv], ['Food orders', r.food], ['Chef bookings', r.chef], ['Catering', r.cat], ['Platform fees', r.fees], ['Refunds', r.refunds], ['Dispute rate', r.disputeRate], ['Contract cancel rate', r.cancelRate], ['Order cancel rate', r.orderCancelRate]])}>Export CSV</Btn></div>
    <div className="av-kpis"><Kpi icon="trend" label="Gross volume" value={money(r.gmv)} tone="blue" /><Kpi icon="bank" label="Platform fees" value={money(r.fees)} sub={'incl. ' + money(vatIn(r.fees)) + ' VAT'} tone="indigo" /><Kpi icon="refresh" label="Refunds" value={money(r.refunds)} tone="amber" /></div>
    <div className="av-grid2"><Card title="Daily volume" sub="Customer payments"><ChartBox data={r.series.map(x => ({ l: x.l, v: x.gmv }))} fmt={v => '₦' + (v >= 1e6 ? (v / 1e6).toFixed(1) + 'm' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : Math.round(v))} aria="Daily volume" what="Customer payments" item="Day" /></Card>
      <Card title="Where the money comes from" sub="Pick the view that suits you"><ChartBox data={mix.map(m => ({ l: m[0], v: m[1] }))} fmt={v => money(v)} aria="Where the money comes from" types={['donut', 'bars', 'table']} start="donut" what="Gross volume" item="Source" /></Card></div>
    <div className="av-grid2"><Card title="Top restaurants" pad={false}><Table rows={r.topRest.map((x, i) => ({ ...x, id: i }))} empty="No delivered orders in this period." cols={[{ k: 'n', h: 'Restaurant', r: x => x.name }, { k: 'c', h: 'Orders', right: true, r: x => x.n }, { k: 'v', h: 'Sales', right: true, r: x => <b>{money(x.v)}</b> }]} /></Card>
      <Card title="Top chefs and caterers" pad={false}><Table rows={r.topProv.map((x, i) => ({ ...x, id: i }))} empty="No bookings in this period." cols={[{ k: 'n', h: 'Provider', r: x => x.name }, { k: 'c', h: 'Jobs', right: true, r: x => x.n }, { k: 'v', h: 'Value', right: true, r: x => <b>{money(x.v)}</b> }]} /></Card></div>
    <Card title="What these numbers mean" sub="They are different measures. Do not swap one for another.">
      <ul className="av-plain"><li><span><b>Gross volume</b></span><span className="sub" style={{ textAlign: 'right' }}>What customers paid, including food, delivery and fees. Not FoodVerse's income.</span></li>
        <li><span><b>Platform fees</b></span><span className="sub" style={{ textAlign: 'right' }}>What FoodVerse keeps once an order or contract completes, VAT included.</span></li>
        <li><span><b>Held in escrow</b></span><span className="sub" style={{ textAlign: 'right' }}>Customer money not yet released. It belongs to the contract, not to FoodVerse.</span></li>
        <li><span><b>Settled payout</b></span><span className="sub" style={{ textAlign: 'right' }}>Only a payout confirmed against a bank or provider reference. Approved or sent is not settled.</span></li>
        <li><span><b>Period and currency</b></span><span className="sub" style={{ textAlign: 'right' }}>The days chosen above, in naira, in Lagos time. Cancelled and refunded items are left out of volume.</span></li></ul></Card>
 <AnalyticsLab s={s} />
    <Card title="Customer ratings" sub="Average stars out of 5, from delivered orders. Each part is rated separately."><ul className="av-plain">{(() => { const rs = s.orders.map(o => o.rating).filter(x => x && typeof x === 'object'); const avg = f => { const v = rs.map(f).filter(n => typeof n === 'number' && n > 0); return v.length ? [(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), v.length] : null; }; return [['Restaurants and kitchens', avg(x => x.stars)], ['Couriers', avg(x => x.courier && x.courier.stars)], ['FoodVerse (app, fees, support)', avg(x => x.platform && x.platform.stars)]].map(([l, a]) => <li key={l}><span>{l}</span><b>{a ? a[0] + ' ★ · ' + a[1] + ' rating' + (a[1] === 1 ? '' : 's') : 'No ratings yet'}</b></li>); })()}</ul></Card>
    <Card title="Quality" sub="Lower is better"><ul className="av-plain"><li><span>Contract dispute rate</span><b>{(r.disputeRate * 100).toFixed(1)}%</b></li><li><span>Contract cancel rate</span><b>{(r.cancelRate * 100).toFixed(1)}%</b></li><li><span>Food order cancel rate</span><b>{(r.orderCancelRate * 100).toFixed(1)}%</b></li></ul></Card>
  </div>);
}

/* ================= Team ================= */
export function Team() {
  const { s, can } = useAdmin(), [e, setE] = useState(null), [rm, setRm] = useState(null), [block, setBlock] = useState(''), me = s.session.email, sup = can('*');
  const pend = s.admin.approvals.filter(x => x.status === 'pending' && ['addAdmin', 'removeAdmin', 'setAdminRole'].includes(x.type));
  const add = () => { if (!/^\S+@\S+\.\S+$/.test(e.email) || e.name.trim().length < 2) return toast('Enter a name and a valid email', 'error'); const r = A.adm.addAdmin(e); if (r && r.error) { setBlock(r.error); setE(null); return; } toast(r && r.pending ? 'Not added yet: a second admin must approve it first. See "Waiting for approval" above.' : 'Admin added. Password: foodverse (change it on first sign-in)'); setE(null); };
  return (<div className="av-stack">
    {block && <div className="av-note bad" role="alert"><b>Not added.</b> {block}<br /><button type="button" className="link" onClick={() => setBlock('')}>Dismiss</button></div>}
    {pend.length > 0 && <Card title="Waiting for approval" sub="Team changes need a second admin. Nothing has changed yet."><ul className="av-list tight">{pend.map(x => <li key={x.id}><div className="row-static"><span className="grow"><b>{x.summary}</b><em>Asked by {x.by === me ? 'you' : x.by} · {D.age(x.ts)} ago</em></span><Badge kind="gold" dot>Pending</Badge>{x.by === me ? <Btn sm onClick={() => { A.gov.withdraw(x.id); }}>Withdraw</Btn> : <><Btn sm kind="pri" onClick={() => { const r = A.gov.decide(x.id, true); toast(r && r.error ? r.error : 'Approved. The change is now live.', r && r.error ? 'error' : undefined); }}>Approve</Btn><Btn sm onClick={() => { A.gov.decide(x.id, false, 'Declined'); }}>Decline</Btn></>}</div></li>)}</ul>{pend.some(x => x.by === me) && <p className="av-hint">You asked for these, so a different admin has to approve them. Sign in as that admin, or use Governance.</p>}</Card>}
    {s.accounts.filter(a => a.role === 'admin').length < 2 && <div className="av-note amber"><b>Only one admin.</b> Fees, settings, team changes and partner terms are blocked until a second admin is added, because nobody could approve them independently.</div>}
    <Card title="Admin team" sub="Everyone with access to this console" right={sup && <Btn kind="pri" icon="plus" onClick={() => setE({ email: '', name: '', role: 'support' })}>Add admin</Btn>} pad={false}>
      <Table rows={s.admin.team} cols={[{ k: 'n', h: 'Name', r: m => <><b>{m.name}</b><div className="sub">{m.email}</div></> }, { k: 'r', h: 'Role', r: m => sup && m.email !== me ? <select className="av-select" value={m.role} onChange={ev => A.adm.setAdminRole(m.id, ev.target.value)} aria-label={'Role for ' + m.name}>{Object.entries(D.ROLE_PERMS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select> : <Badge kind="indigo">{D.ROLE_PERMS[m.role].label}</Badge> }, { k: 'c', h: 'Chat and calls', r: m => { const on = m.role === 'super' || !!(s.admin.chatAccess || {})[m.email]; return m.role === 'super' ? <Badge kind="ok">Always on</Badge> : sup ? <Switch on={on} onChange={v => A.adm.setChatAccess(m.email, v)} label={'Chat access for ' + m.name} /> : <Badge kind={on ? 'ok' : 'grey'}>{on ? 'On' : 'Off'}</Badge>; } }, { k: 'x', h: '', right: true, r: m => sup && m.email !== me ? <Btn sm kind="danger" onClick={() => setRm(m)}>Remove</Btn> : <span className="av-hint">You</span> }]} /></Card>
    <UrgentAlerts />
    <Card title="What each role can do"><div className="av-roles">{Object.entries(D.ROLE_PERMS).map(([k, v]) => <div key={k}><b>{v.label}</b><p>{v.blurb}</p></div>)}</div></Card>
    {e && <Ask title="Add an admin" text="They sign in at the same screen with this email." label="Add" onNo={() => setE(null)} onYes={add} extra={<><Field label="Name"><input className="av-input" value={e.name} onChange={x => setE({ ...e, name: x.target.value })} aria-label="Name" /></Field><Field label="Email"><input className="av-input" value={e.email} onChange={x => setE({ ...e, email: x.target.value })} aria-label="Email" /></Field><Field label="Role"><select className="av-input" value={e.role} onChange={x => setE({ ...e, role: x.target.value })} aria-label="Role">{Object.entries(D.ROLE_PERMS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field></>} />}
    {rm && <Ask title={'Remove ' + rm.name + '?'} text="They lose access immediately." danger label="Remove" onNo={() => setRm(null)} onYes={() => { const r = A.adm.removeAdmin(rm.id); setRm(null); toast(r && r.error ? r.error : r && r.pending ? 'Sent for a second admin to approve' : 'Admin removed', r && r.error ? 'error' : undefined); }} />}
  </div>);
}

export function ColourKey() {
  const items = [['green', 'Verified, cleared, completed, settled'], ['blue', 'In progress, submitted, in review'], ['amber', 'Needs a decision, pending, expiring'], ['orange', 'Suspended, restricted, frozen or on hold'], ['red', 'Dismissed, rejected, failed, cancelled'], ['slate', 'Held in escrow, closed, neutral']];
  return (<section className="av-key" aria-label="Colour key"><b>Colour key</b>{items.map(([t, l]) => <span key={t}><i className={t} />{l}</span>)}</section>);
}
