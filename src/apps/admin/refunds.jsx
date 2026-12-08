import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as RF from '../../data/refunds';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { dt } from './data';
import { naira } from '../../core/ui';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(r && r.solo ? ok + ' You held two keys here because no one else could, and this is recorded.' : ok); return true; };
const optionsOf = o => Object.entries(o);

export default function Refunds() {
  const { s } = useAdmin(), [tab, setTab] = useState('queue'), [ask, setAsk] = useState(null);
  const R = RF.refundsOf(s), checks = RF.moneyChecks(s), od = RF.overdue(s), me = s.session.email;
  const wait = R.list.filter(r => r.status === 'requested'), appr = R.list.filter(r => r.status === 'approved'), today = RF.todayKey(), closed = R.closes.find(c => c.day === today);
  const acts = r => <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
    {r.status === 'requested' && <><Btn kind="pri" onClick={() => setAsk({ t: 'approve', r })}>Approve</Btn><Btn onClick={() => setAsk({ t: 'decline', r })}>Decline</Btn></>}
    {r.status === 'approved' && <Btn kind="pri" onClick={() => setAsk({ t: 'execute', r })}>Pay out</Btn>}
    {r.status === 'executed' && <><Btn onClick={() => setAsk({ t: 'reverse', r })}>Reverse</Btn>{r.bearer !== 'platform' && !r.settled && <Btn onClick={() => setAsk({ t: 'settle', r })}>Mark recovered</Btn>}</>}
  </div>;
  const cols = [
    { k: 'i', h: 'Refund', r: r => <><b className="mono">{r.id}</b><div className="sub">{r.order}</div></> },
    { k: 'a', h: 'Amount', right: true, r: r => naira(r.amount) },
    { k: 'w', h: 'Why', r: r => <>{RF.REASONS[r.reason]}<div className="sub">{r.note}</div></> },
    { k: 'b', h: 'Cost borne by', r: r => RF.BEARERS[r.bearer] },
    { k: 'k', h: 'Keys', r: r => <div className="sub">Asked: {r.requestedBy}{r.approvedBy && <><br />Approved: {r.approvedBy}</>}{r.executedBy && <><br />Paid: {r.executedBy}</>}{(r.soloApprove || r.soloExecute) && <><br /><Badge kind="amber">one person, two keys</Badge></>}</div> },
    { k: 's', h: 'Status', r: r => <><Badge kind={RF.TONE[r.status]}>{RF.STATUS[r.status]}</Badge>{(r.status === 'requested' || r.status === 'approved') && R.cfg.slaHours > 0 && RF.stageAge(r) >= R.cfg.slaHours && <div className="sub">Past target</div>}</> },
    { k: 'x', h: '', r: acts }];
  return (<>
    <div className="av-kpis"><Kpi icon="clock" label="Waiting for approval" value={wait.length} tone={od.length ? 'amber' : ''} /><Kpi icon="check" label="Approved, to pay out" value={appr.length} /><Kpi icon="wallet" label="Paid out" value={naira(R.list.filter(r => r.status === 'executed').reduce((n, r) => n + r.amount, 0))} /><Kpi icon="alert" label="Money checks" value={checks.length} tone={checks.some(c => c.sev === 'red') ? 'red' : ''} /></div>
    <div className="av-note">Refunds on delivered food orders use three keys: one person asks, a different person approves, and a third pays out. If no one else can hold a key, the same person may, and it is flagged. Amounts at or above the approval limit need a Super admin. This screen records decisions; it does not send money to any bank.</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '8px 0' }}><Seg value={tab} onChange={setTab} items={[['queue', 'Queue', wait.length + appr.length], ['all', 'All refunds'], ['checks', 'Money checks', checks.length], ['close', 'Daily close']]} /><div className="grow" /><Btn kind="pri" icon="wallet" onClick={() => setAsk({ t: 'new' })}>Ask for a refund</Btn></div>
    {tab === 'queue' && <Card pad={false}><Table rows={[...wait, ...appr]} empty="Nothing waiting." cols={cols} /></Card>}
    {tab === 'all' && <Card pad={false}><Table rows={R.list} empty="No refunds yet." cols={cols} /></Card>}
    {tab === 'checks' && <Card title="Checks to look at" sub="Red items stop the day from being closed.">{checks.length ? checks.map((c, i) => <div key={i} className={'av-note ' + (c.sev === 'red' ? '' : 'amber')} role="status">{c.text}</div>) : <div className="av-empty">All clear.</div>}
      <div className="row" style={{ gap: 8, marginTop: 10 }}><span className="sub">Target time per step (hours)</span><b>{R.cfg.slaHours}</b><Btn onClick={() => setAsk({ t: 'sla' })}>Change</Btn></div><div className="sub">24 is a starting value. Set what suits you. Super admin only.</div></Card>}
    {tab === 'close' && <Card title="Close the day" sub="Closing records that the day’s refunds were checked. A different admin countersigns.">
      <div className="row" style={{ gap: 8, marginBottom: 10 }}>{closed ? <Badge kind="ok">Today is closed</Badge> : <Btn kind="pri" icon="check" onClick={() => setAsk({ t: 'close' })}>Close today</Btn>}</div>
      <Table rows={R.closes.map(c => ({ ...c, id: c.day }))} empty="No days closed yet." cols={[{ k: 'd', h: 'Day', r: c => c.day }, { k: 'b', h: 'Closed by', r: c => <>{c.by}<div className="sub">{dt(c.at)}{c.note ? ' · ' + c.note : ''}</div></> }, { k: 'p', h: 'Paid that day', r: c => c.paid },
        { k: 'c', h: 'Countersigned', r: c => c.countersign ? <>{c.countersign.by}{c.countersign.solo && <div className="sub">same person (no one else could)</div>}</> : <Btn onClick={() => run(A.refunds.countersign(c.day), 'Countersigned.')}>Countersign</Btn> }]} /></Card>}
    {ask && ask.t === 'new' && <FormAsk title="Ask for a refund" text="Only delivered orders can be refunded here." label="Send for approval" onNo={() => setAsk(null)} init={{ reason: 'missing', bearer: 'platform', method: 'original' }} onYes={v => { if (run(A.refunds.request(v), 'Refund requested.')) setAsk(null); }} fields={[
      { k: 'order', label: 'Order', type: 'select', required: true, options: [['', 'Choose an order'], ...RF.eligibleOrders(s).map(o => [o.id, o.id + ' · ' + (o.cust || 'Customer') + ' · ' + naira(RF.refundable(s, o)) + ' left'])] },
      { k: 'amount', label: 'Amount', type: 'number', required: true }, { k: 'reason', label: 'Reason', type: 'select', options: optionsOf(RF.REASONS) },
      { k: 'bearer', label: 'Who bears the cost', type: 'select', options: optionsOf(RF.BEARERS) }, { k: 'method', label: 'Refund as', type: 'select', options: optionsOf(RF.METHODS) }, { k: 'note', label: 'What happened', type: 'area', required: true }]} />}
    {ask && ask.t === 'approve' && <FormAsk title={'Approve ' + ask.r.id} text={naira(ask.r.amount) + ' on ' + ask.r.order} label="Approve" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.approve(ask.r.id, v.note), 'Approved.')) setAsk(null); }} fields={[{ k: 'note', label: 'Note (optional)', type: 'area' }]} />}
    {ask && ask.t === 'decline' && <FormAsk title={'Decline ' + ask.r.id} label="Decline" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.decline(ask.r.id, v.reason), 'Declined.')) setAsk(null); }} fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }]} />}
    {ask && ask.t === 'execute' && <FormAsk title={'Pay out ' + ask.r.id} text={naira(ask.r.amount) + ' ' + (ask.r.method === 'credit' ? 'as credit' : 'to the original payment') + '. Enter the payment provider’s reference if you have one. Paying twice is blocked.'} label="Record payout" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.execute(ask.r.id, v.ref), 'Payout recorded.')) setAsk(null); }} fields={[{ k: 'ref', label: 'Payment reference (optional)' }]} />}
    {ask && ask.t === 'reverse' && <FormAsk title={'Reverse ' + ask.r.id} label="Reverse" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.reverse(ask.r.id, v.reason), 'Reversed.')) setAsk(null); }} fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }]} />}
    {ask && ask.t === 'settle' && <FormAsk title={'Recovered for ' + ask.r.id} text="Record that the restaurant, courier or sharing agreement has covered its share." label="Save" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.settle(ask.r.id, v.note), 'Recorded.')) setAsk(null); }} fields={[{ k: 'note', label: 'How (optional)' }]} />}
    {ask && ask.t === 'sla' && <FormAsk title="Target time per step" text="Hours. 0 turns it off." label="Save" onNo={() => setAsk(null)} init={{ h: String(R.cfg.slaHours) }} onYes={v => { if (run(A.refunds.setSla(v.h), 'Saved.')) setAsk(null); }} fields={[{ k: 'h', label: 'Hours', type: 'number', required: true }]} />}
    {ask && ask.t === 'close' && <FormAsk title="Close today" text="Records that you checked today’s refunds." label="Close the day" onNo={() => setAsk(null)} onYes={v => { if (run(A.refunds.closeDay(v.note), 'Day closed.')) setAsk(null); }} fields={[{ k: 'note', label: 'Note (optional)' }]} />}
  </>);
}
