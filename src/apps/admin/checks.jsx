import React, { useState } from 'react';
import { A, recallFind, fraudSignals } from '../../store';
import { toast } from '../../core/ui';
import { Badge, Btn, Card, Table, Field, Seg } from './ui';
import { dt } from './data';
import { askText } from '../../core/asktext';
import { pl } from '../../core/format';

/* Two tools for spotting trouble early. They find things to look at; they do not decide anything. */
export function Checks({ s }) {
  const [srvRes, setSrvRes] = useState(null), [dish, setDish] = useState(''), [days, setDays] = useState(7), [note, setNote] = useState(''), [run, setRun] = useState(false), [by, setBy] = useState('dish');
  const found = run ? recallFind(s, dish, days, by) : [], sig = fraudSignals(s), review = async (f, st) => { const why = await askText(st === 'reopen' ? 'Why is this being reopened?' : st === 'confirmed' ? 'What did you find? (at least 8 characters)' : 'Why is this fine? (at least 8 characters)'); if (!why) return; const r = A.adm.fraudCase(f.id, st, why, f.count); toast(r.error || (st === 'reopen' ? 'Reopened' : st === 'confirmed' ? 'Confirmed' : 'Dismissed for 30 days'), r.error ? 'error' : undefined); };
  const matching = s.menu.filter(d => dish.trim().length >= 3 && d.name.toLowerCase().includes(dish.trim().toLowerCase()));
  const live = !!(s.srv && s.srv.on);
  const askServer = async text => { const r = await A.srvPost('/admin/recall', { ...(by === 'batch' ? { lot: dish } : { dish }), days, ...(text ? { text } : {}) }); if (r.error) { toast(r.error, 'error'); return; } setSrvRes(r); if (text) toast(`${r.found.length} order${r.found.length === 1 ? '' : 's'} found. ${r.pushed} of ${r.customers} ${r.customers === 1 ? 'customer' : 'customers'} reached on their phones.`); };
  const notify = () => { const r = A.adm.recallNotice(found.map(f => f.id), note, dish); if (r && r.error) return toast(r.error, 'error'); toast(`${r.found} order${r.found === 1 ? '' : 's'} found. ${r.reached} customer${r.reached === 1 ? '' : 's'} told in the app.`); };
  return (<div className="av-stack">
    <Card title="Recall finder" sub="Type a dish and see every recent order that contained it, so the people who ate it can be reached. Only orders this app holds are found.">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <Seg value={by} onChange={v => { setBy(v); setRun(false); setSrvRes(null); }} items={[['dish', 'By dish'], ['batch', 'By lot or ingredient']]} />
        <Field label={by === 'batch' ? 'Lot number or ingredient' : 'Dish name'}><input className="av-input" value={dish} onChange={e => { setDish(e.target.value); setRun(false); }} aria-label="Dish name" placeholder="for example suya" /></Field>
        <Field label="Days back"><select className="av-input" value={days} onChange={e => { setDays(+e.target.value); setRun(false); }} aria-label="Days back">{[1, 3, 7, 14, 30, 90].map(n => <option key={n} value={n}>{n}</option>)}</select></Field>
        <Btn onClick={() => { setRun(true); setSrvRes(null); if (live) askServer(); }} disabled={dish.trim().length < (by === 'batch' ? 2 : 3)}>Find orders</Btn>
      </div>
      {live && srvRes && <div className="av-note" style={{ marginTop: 10 }}><b>Live server: {srvRes.found.length} {pl(srvRes.found.length, 'order')} from every phone.</b>{srvRes.notReached && srvRes.notReached.length > 0 ? <> {srvRes.notReached.length} {pl(srvRes.notReached.length, 'customer')} {srvRes.notReached.length === 1 ? 'has' : 'have'} no phone notification and must be contacted another way: <ul>{srvRes.notReached.map(n => <li key={n.id}>{n.id} · {n.cust} · {n.email}</li>)}</ul></> : srvRes.pushed === undefined ? <> Write a notice below to tell them.</> : null}</div>}
      {run && <>
        <p className="av-hint" style={{ marginTop: 10 }}>{found.length} order{found.length === 1 ? '' : 's'} in the last {days} day{days === 1 ? '' : 's'}.</p>
        <Table rows={found} empty="No orders contained that dish." cols={[{ k: 'i', h: 'Order', r: f => <b>{f.id}</b> }, { k: 'c', h: 'Customer', r: f => f.cust }, { k: 'w', h: 'When', r: f => dt(f.t0) }, { k: 's', h: 'Status', r: f => f.status }, { k: 'a', h: 'Allergy noted', r: f => f.allergy || '' }, { k: 'm', h: 'Reachable in app', r: f => f.mine ? <Badge kind="ok">Yes</Badge> : <Badge kind="amber">Contact another way</Badge> }]} />
        {found.length > 0 && <div style={{ marginTop: 12 }}>
          <Field label="Notice to customers" hint="Say what happened and what to do. Only customers using this app on this device are told. Everyone else must be contacted another way."><textarea className="av-input" rows={3} value={note} onChange={e => setNote(e.target.value)} aria-label="Notice to customers" /></Field>
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <Btn onClick={notify} disabled={note.trim().length < 10}>Tell these customers</Btn>{live && <Btn onClick={() => askServer(note)} disabled={note.trim().length < 10}>Tell customers on the live server</Btn>}
            {matching.filter(d => d.on).map(d => <Btn key={d.id} sm kind="danger" onClick={() => { const r = A.toggleDish(d.id, false); toast(r && r.error ? r.error : d.name + ' is off the menu', r && r.error ? 'error' : undefined); }}>Take "{d.name}" off the menu</Btn>)}
          </div>
        </div>}
      </>}
    </Card>
    <Card title="Fraud signals" sub="Reasons to take a closer look. A family can share an address and a good customer can cancel, so none of these proves anything. Confirm or dismiss each one with a reason; both are logged." pad={false}>
      <Table rows={sig} empty="No unusual patterns in the orders this app holds." cols={[{ k: 'k', h: 'Signal', r: f => <b>{f.kind}</b> }, { k: 'w', h: 'Who or what', r: f => f.who }, { k: 'y', h: 'Why it shows', r: f => f.why }, { k: 'o', h: 'Orders', r: f => f.orders.slice(0, 4).join(', ') + (f.orders.length > 4 ? ' …' : '') }, { k: 'c', h: 'Review', r: f => <span className="col" style={{ gap: 4 }}>{f.case && <span className="xs muted">{f.case.status === 'confirmed' ? 'Confirmed' : 'Dismissed'} by {f.case.by}: {f.case.reason}</span>}<span className="row" style={{ gap: 6 }}>{(!f.case || f.case.status !== 'confirmed') && <Btn sm onClick={() => review(f, 'confirmed')}>Confirm</Btn>}{!f.case && <Btn sm onClick={() => review(f, 'dismissed')}>Dismiss 30 days</Btn>}{f.case && <Btn sm onClick={() => review(f, 'reopen')}>Reopen</Btn>}</span></span> }]} />
    </Card>
  </div>);
}
