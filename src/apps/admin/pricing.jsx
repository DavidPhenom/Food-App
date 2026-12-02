import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as PR from '../../data/pricing';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Field } from './ui';
import { FormAsk } from './docs';
import { dt } from './data';
import { naira } from '../../core/ui';
import { pl } from '../../core/format';

export default function Pricing() {
  const { s } = useAdmin(), [ask, setAsk] = useState(false), [g, setG] = useState(false), [v, setV] = useState({}), [ack, setAck] = useState(false), [why, setWhy] = useState(''), [eff, setEff] = useState(''), [msg, setMsg] = useState(null);
  const P = PR.pricingOf(s), c = { ...PR.CANCEL_DEF, ...s.admin.cfg }, patch = Object.fromEntries(Object.keys(PR.FIELDS).filter(k => v[k] !== undefined && v[k] !== '').map(k => [k, Number(v[k])])), bad = Object.entries(patch).find(([k, x]) => !Number.isFinite(x) || x < 0 || (PR.FIELDS[k].pct && x > 100)), pv = bad ? {} : PR.preview(s, patch);
  const send = () => { const r = A.pricing.propose(patch, why, ack, eff); if (r && r.error) { setMsg(r.error); toast(r.error, 'error'); return; } toast(r && r.pending ? 'Sent to a second admin for approval.' : 'Applied.'); setV({}); setWhy(''); setEff(''); setAck(false); setMsg(null); };
  return (<>
    <div className="av-kpis">{Object.keys(PR.FIELDS).slice(0, 4).map(k => <Kpi key={k} icon="scale" label={PR.FIELDS[k].label} value={k === 'deliveryFee' ? naira(c[k]) : c[k] + '%'} />)}</div>
    <div className="av-note">Fee changes are proposed here, checked against a guardrail (the largest one-step change in percent of the current value), and approved by a second admin. The preview is an estimate from orders already delivered, not a forecast. Confirm any tax or legal point with your accountant.</div>
    <Card title="Propose a change" sub="Fill in only what should change.">
      {Object.keys(PR.FIELDS).map(k => <Field key={k} label={PR.FIELDS[k].label + ' (now ' + c[k] + ')'}><input className="av-input" type="number" value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} /></Field>)}
      <Field label="Start date (optional)" hint="Leave blank to apply when approved. A start date must be after today."><input className="av-input" type="date" value={eff} onChange={e => setEff(e.target.value)} /></Field>
      <Field label="Why"><textarea className="av-input" rows={2} value={why} onChange={e => setWhy(e.target.value)} /></Field>
      {bad && <div className="av-note amber" role="alert">{PR.FIELDS[bad[0]].label}: enter {PR.FIELDS[bad[0]].pct ? 'a number from 0 to 100' : 'a number, 0 or more'}.</div>}
      {!bad && Object.keys(patch).length > 0 && <div className="av-note">Estimate on {pv.orders} delivered {pl(pv.orders, 'order')}: {pv.commission != null && <>commission income {pv.commission >= 0 ? '+' : ''}{naira(pv.commission)}. </>}{pv.delivery != null && <>delivery fees {pv.delivery >= 0 ? '+' : ''}{naira(pv.delivery)}.</>}{pv.week && <> At the pace of the last 14 days (about {Math.round(pv.week.orders)} orders a week): {pv.week.commission != null && <>commission {pv.week.commission >= 0 ? '+' : ''}{naira(pv.week.commission)} a week. </>}{pv.week.delivery != null && <>delivery fees {pv.week.delivery >= 0 ? '+' : ''}{naira(pv.week.delivery)} a week. </>}It assumes order numbers stay the same, which a price change can alter.</>}</div>}
      <label className="row" style={{ gap: 6, margin: '8px 0' }}><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} /> I know this may move a fee by more than the guardrail ({P.guard.maxStepPct}%)</label>
      {msg && <div className="av-note amber" role="alert">{msg}</div>}
      <Btn kind="pri" disabled={!Object.keys(patch).length || !!bad} onClick={send}>Send for approval</Btn></Card>
    <Card title="Guardrail" sub="Super admin only. 0 turns it off."><div className="row" style={{ gap: 8 }}><span className="sub">Largest one-step change</span><b>{P.guard.maxStepPct}%</b><Btn onClick={() => setG(true)}>Change</Btn></div><div className="sub">20% is a starting value.</div></Card>
    <Card title="Proposals" pad={false}><Table rows={P.proposals} empty="No proposals yet." cols={[{ k: 'i', h: 'Proposal', r: p => <><b className="mono">{p.id}</b><div className="sub">{dt(p.at)}</div></> }, { k: 'c', h: 'Change', r: p => Object.keys(p.patch).map(k => PR.FIELDS[k].label + ' to ' + p.patch[k]).join(', ') }, { k: 'w', h: 'Why', r: p => <>{p.reason}<div className="sub">{p.by}</div></> }, { k: 'x', h: 'Guardrail', r: p => p.exceeded.length ? <Badge kind="amber">Over, confirmed</Badge> : <Badge kind="ok">Within</Badge> }, { k: 'e', h: 'Starts', r: p => p.effective || 'on approval' }, { k: 'r', h: 'Result', r: p => <>{p.result}{['scheduled', 'waiting for approval'].includes(p.result) && <div><Btn sm onClick={() => { const r = A.pricing.cancel(p.id, 'Cancelled before it started'); if (r && r.error) toast(r.error, 'error'); else toast('Cancelled.'); }}>Cancel</Btn></div>}</> }]} /></Card>
    {g && <FormAsk title="Guardrail" label="Save" onNo={() => setG(false)} init={{ n: String(P.guard.maxStepPct) }} onYes={x => { const r = A.pricing.setGuard(x.n); if (r && r.error) toast(r.error, 'error'); else { toast('Saved.'); setG(false); } }} fields={[{ k: 'n', label: 'Percent', type: 'number', required: true }]} />}
  </>);
}
