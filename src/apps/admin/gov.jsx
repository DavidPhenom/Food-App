import { OwnerControl } from './team';
import { PlaybookBadge, PlaybookModal } from './playbook';
import React, { useState } from 'react';
import { A, dualOn } from '../../store';
import { toast } from '../../core/ui';
import { useAdmin, Badge, Btn, Card, Table, Seg, Ask, Field } from './ui';
import { dt } from './data';

const apTone = { pending: 'amber', approved: 'ok', declined: 'red', withdrawn: 'grey' };
const apLabel = { pending: 'Waiting for a second admin', approved: 'Approved', declined: 'Declined', withdrawn: 'Withdrawn' };
const sevTone = { high: 'red', medium: 'amber', low: 'blue' };
const stTone = { open: 'amber', investigating: 'blue', closed: 'ok' };
const aplTone = { open: 'amber', upheld: 'red', overturned: 'ok' };
const aplLabel = { open: 'Open', upheld: 'Decision stands', overturned: 'Overturned' };

export const OwnerChip = ({ id }) => { const { s } = useAdmin(), o = s.admin.owners[id]; return <OwnerControl kind="gov" id={id} owner={o && o.email} who={o && o.name} since={o && o.ts} />; };

/* Everything a reviewer needs to decide: what was asked, by whom, the facts behind it, and one tap to open each order, booking or case it refers to. */
const REFS = [[/\b(FV-\d{3,}|ORD-[A-Z0-9-]+)\b/g, 'order', 'Order'], [/\b((?:HC|CT)-\d{3,})\b/g, 'contract', 'Booking'], [/\b(CASE-[A-Z0-9-]+)\b/g, 'case', 'Case']];
const nice = k => String(k).replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
const flat = (o, pre = '') => Object.entries(o || {}).flatMap(([k, v]) => v && typeof v === 'object' ? flat(v, nice(k) + ' · ') : [[pre + nice(k), String(v)]]);
function ApprovalInfo({ r, onClose, onDecide, me }) {
  const { go, open } = useAdmin(), text = r.summary + ' ' + JSON.stringify(r.payload || {}), found = [];
  for (const [re, kind, lab] of REFS) for (const m of text.matchAll(re)) if (!found.some(f => f.id === m[1])) found.push({ kind, id: m[1], lab });
  const jump = f => { if (f.kind === 'case') { try { sessionStorage.setItem('fv.openCase', f.id); } catch (e) { /* ignore */ } onClose(); go('cases'); } else { onClose(); open(f.kind, f.id); } };
  const facts = flat(r.payload).filter(([, v]) => v !== '' && v !== 'undefined').slice(0, 14);
  return (<><div className="av-scrim hi" onClick={onClose} /><div className="av-modal" role="dialog" aria-label={'Request ' + r.id} data-testid="approval-info">
    <h3>{r.id}</h3><p>{r.summary}</p>
    <ul className="av-rows"><li><span>Requested by</span><b>{r.by}</b></li><li><span>When</span><b>{dt(r.ts)}</b></li><li><span>Kind</span><b>{nice(r.type)}</b></li><li><span>Status</span><b>{apLabel[r.status] || r.status}</b></li>{r.by2 && <li><span>Decided by</span><b>{r.by2}</b></li>}{r.note && <li><span>Note</span><b>{r.note}</b></li>}{facts.map(([k, v]) => <li key={k}><span>{k}</span><b>{v.length > 80 ? v.slice(0, 80) + '…' : v}</b></li>)}</ul>
    {found.length > 0 && <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>{found.map(f => <Btn key={f.id} sm onClick={() => jump(f)}>Open {f.lab.toLowerCase()} {f.id}</Btn>)}</div>}
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}><Btn onClick={onClose}>Close</Btn>{r.status === 'pending' && r.by !== me && <><Btn kind="danger" onClick={() => onDecide(false)}>Decline</Btn><Btn kind="pri" onClick={() => onDecide(true)}>Approve</Btn></>}</div></div></>);
}
export function Governance() {
  const { s, can, open } = useAdmin(), [tab, setTab] = useState('ap'), [ask, setAsk] = useState(null), [inc, setInc] = useState(false), [pb, setPb] = useState(null), [f, setF] = useState({ kind: 'allergen', severity: 'high', ref: '', text: '' });
  const me = s.session.email, ap = s.admin.approvals, apl = s.admin.appeals, ic = s.admin.incidents;
  const run = (r, ok) => { if (r && r.error) return toast(r.error, 'error'); toast(ok); };
  return (<>
    {s.accounts.filter(x => x.role === 'admin').length < 2 && <div className="av-note amber"><b>Sensitive actions are blocked.</b> Only one admin account exists, so nobody can approve changes to fees, settings, the admin team or partner terms independently. Add a second admin. Refunds, chargeback losses and payouts can never use emergency access.</div>}
    {tab === 'fs' && <div className="av-note"><b>How claiming and investigating fit together.</b> <b>Claiming</b> says who is accountable. <b>Investigating</b> says where the incident is. They are tied so they cannot disagree: claiming an open incident starts the investigation, starting an investigation claims it for you, and releasing it (with a note) puts it back to open. Only the holder, or a super admin, can close it. Every claim, release and close shows the admin's name in the log.</div>}
    <div className="av-note">Two-person rule: refunds and splits of {(s.admin.cfg.dualAbove || 0) ? '₦' + s.admin.cfg.dualAbove.toLocaleString('en-NG') + ' or more' : 'any size (limit off)'}, fee and settings changes, and adding, removing or re-roling admins need a second admin. You cannot approve your own request.</div>
    <Seg value={tab} onChange={setTab} items={[['ap', 'Approvals', ap.filter(x => x.status === 'pending').length], ['apl', 'Appeals', apl.filter(x => x.status === 'open').length], ['fs', 'Food safety', ic.filter(x => x.status !== 'closed').length], ['em', 'Emergency access', (s.admin.reviews || []).filter(x => x.status === 'open').length]]} />
    {tab === 'ap' && <Card title="Approval requests" sub="Newest first" pad={false}><Table rows={ap} empty="No requests yet." tone={r => ({ pending: 'amber', approved: 'green', declined: 'red' }[r.status])}
      cols={[{ k: 'id', h: 'Request', r: r => <><button type="button" className="av-link mono" data-testid="ap-open" onClick={() => setAsk({ info: r })}><b>{r.id}</b></button><div className="sub">{dt(r.ts)}</div></> }, { k: 's', h: 'What', r: r => <>{r.summary}<div className="sub">Requested by {r.by}</div></> }, { k: 'st', h: 'Status', r: r => <><Badge kind={apTone[r.status]} dot>{apLabel[r.status]}</Badge>{r.by2 && <div className="sub">{r.by2} · {dt(r.ts2)}{r.note ? ' · ' + r.note : ''}</div>}</> },
        { k: 'a', h: '', r: r => r.status === 'pending' ? (r.by === me ? <Btn sm onClick={() => run(A.gov.withdraw(r.id), 'Withdrawn')}>Withdraw</Btn> : <span className="row" style={{ gap: 6 }}><Btn sm kind="pri" onClick={() => setAsk({ r, ok: true })}>Approve</Btn><Btn sm kind="danger" onClick={() => setAsk({ r, ok: false })}>Decline</Btn></span>) : null }]} /></Card>}
    {tab === 'apl' && <Card title="Appeals" sub="A different admin from the one who decided must review" pad={false}><Table rows={apl} empty="No appeals. Log one from a person's profile when they contest a suspension." tone={r => ({ open: 'amber', overturned: 'green', upheld: 'red' }[r.status])}
      cols={[{ k: 'id', h: 'Appeal', r: r => <><b className="mono">{r.id}</b><div className="sub">{dt(r.ts)}</div><OwnerChip id={r.id} /></> }, { k: 'p', h: 'Party', r: r => <><b>{r.label}</b><div className="sub">Was: {r.reasonWas || '–'}</div></> }, { k: 't', h: 'Their case', r: r => r.text }, { k: 'st', h: 'Status', r: r => <><Badge kind={aplTone[r.status]} dot>{aplLabel[r.status]}</Badge>{r.note && <div className="sub">{r.note}</div>}</> },
        { k: 'a', h: '', r: r => r.status === 'open' && can('suspend') ? <span className="row" style={{ gap: 6 }}><Btn sm kind="pri" onClick={() => setAsk({ a: r, outcome: 'overturn' })}>Overturn</Btn><Btn sm onClick={() => setAsk({ a: r, outcome: 'uphold' })}>Uphold</Btn></span> : null }]} /></Card>}
    {tab === 'em' && <Emergency />}
    {tab === 'fs' && <Card title="Food-safety incidents" sub="Allergen exposure, illness, hygiene and foreign objects" right={can('resolve') && <Btn kind="pri" sm icon="plus" onClick={() => setInc(true)}>Open incident</Btn>} pad={false}><Table rows={ic} empty="No incidents." tone={r => ({ open: 'amber', investigating: 'blue', closed: 'green' }[r.status])}
      cols={[{ k: 'id', h: 'Incident', r: r => <><b className="mono">{r.id}</b><div className="sub">{dt(r.ts)}</div><OwnerChip id={r.id} /></> }, { k: 'k', h: 'Type', r: r => <><Badge kind={sevTone[r.severity]}>{r.severity}</Badge> <b>{r.kind}</b><div className="sub">{r.partyLabel || '–'}{r.ref ? ' · ' + r.ref : ''}</div></> }, { k: 't', h: 'What happened', r: r => <>{r.text}{r.log.map((l, i) => <div key={i} className="sub"><b>{l.name || l.who || 'System'}</b> · {dt(l.ts)} · {l.status}{l.note ? ': ' + l.note : ''}</div>)}</> }, { k: 'st', h: 'Status', r: r => { const ow = (s.admin.owners || {})[r.id], cl = r.log[r.log.length - 1]; return <><Badge kind={stTone[r.status]} dot>{r.status}</Badge>{r.status === 'closed' && cl ? <div className="sub">Closed by <b>{cl.name || cl.who}</b></div> : <div className="sub">{ow ? <>Held by <b>{ow.name}</b></> : 'Nobody holds it'}</div>}</>; } },
        { k: 'a', h: '', r: r => r.status !== 'closed' && (can('resolve') || can('foodsafety')) ? <span className="row" style={{ gap: 6 }}><Btn sm onClick={() => setPb(r)}>Playbook <PlaybookBadge inc={r} /></Btn>{r.status === 'open' && <Btn sm onClick={() => A.gov.incident.update(r.id, 'investigating', 'Investigation started')}>Investigate</Btn>}<Btn sm kind="pri" onClick={() => setAsk({ i: r })}>Close</Btn></span> : null }]} /></Card>}
    {pb && <PlaybookModal inc={pb} onClose={() => setPb(null)} />}
    {ask && ask.info && <ApprovalInfo r={ask.info} me={me} onClose={() => setAsk(null)} onDecide={ok => setAsk({ r: ask.info, ok })} />}
    {ask && ask.r && <Ask title={(ask.ok ? 'Approve ' : 'Decline ') + ask.r.id + '?'} text={ask.r.summary} field="Note (optional)" label={ask.ok ? 'Approve and apply' : 'Decline'} danger={!ask.ok} onNo={() => setAsk(null)} onYes={n => { const r = A.gov.decide(ask.r.id, ask.ok, n); setAsk(null); run(r, ask.ok ? 'Approved and applied' : 'Declined'); }} />}
    {ask && ask.a && <Ask title={(ask.outcome === 'overturn' ? 'Overturn' : 'Uphold') + ' this appeal?'} text={ask.outcome === 'overturn' ? 'Access is restored and the party is told.' : 'The suspension stays and the party is told.'} field="Reason (shown to the party)" required label="Record decision" onNo={() => setAsk(null)} onYes={n => { const r = A.gov.appeal.decide(ask.a.id, ask.outcome, n); setAsk(null); run(r, 'Decision recorded'); }} />}
    {ask && ask.i && <Ask title={'Close ' + ask.i.id + '?'} text="Record the finding. It stays in the audit log." field="Finding" required label="Close incident" onNo={() => setAsk(null)} onYes={n => { const r = A.gov.incident.update(ask.i.id, 'closed', n); setAsk(null); run(r, 'Incident closed'); }} />}
    {inc && <><div className="av-scrim hi" onClick={() => setInc(false)} /><div className="av-modal" role="dialog" aria-label="Open incident"><h3>Open a food-safety incident</h3>
      <Field label="Type"><select className="av-input" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })} aria-label="Type">{['allergen', 'illness', 'hygiene', 'foreign object', 'other'].map(k => <option key={k}>{k}</option>)}</select></Field>
      <Field label="Severity"><select className="av-input" value={f.severity} onChange={e => setF({ ...f, severity: e.target.value })} aria-label="Severity">{['high', 'medium', 'low'].map(k => <option key={k}>{k}</option>)}</select></Field>
      <Field label="Order or contract ID (optional)"><input className="av-input" value={f.ref} onChange={e => setF({ ...f, ref: e.target.value })} aria-label="Reference" /></Field>
      <Field label="What happened"><textarea className="av-input" rows={3} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} aria-label="What happened" /></Field>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><Btn onClick={() => setInc(false)}>Cancel</Btn><Btn kind="pri" onClick={() => { const r = A.gov.incident.open({ ...f, partyLabel: f.ref }); if (r.error) return toast(r.error, 'error'); setInc(false); setF({ kind: 'allergen', severity: 'high', ref: '', text: '' }); toast('Incident opened'); }}>Open incident</Btn></div></div></>}
  </>);
}

const cbTone = { open: 'orange', won: 'ok', lost: 'red' };
const cbLabel = { open: 'Open: funds frozen', won: 'Won', lost: 'Lost' };
export function ChargebackBtn({ kind, refId }) {
  const { s, can } = useAdmin(), [ask, setAsk] = useState(false), kk = kind === 'catering' ? 'cater' : kind;
  if (!can('refund') || s.admin.chargebacks.some(x => x.ref === refId && x.state === 'open')) return null;
  return (<><Btn icon="alert" onClick={() => setAsk(true)}>Record chargeback</Btn>
    {ask && <Ask title={'Record a chargeback on ' + refId} text="The customer's bank reversed this payment. Any money still held is frozen until you decide." field="Reason the bank gave" required label="Record chargeback" danger onNo={() => setAsk(false)} onYes={async r => { const x = await A.gov.chargeback.open({ kind: kk, ref: refId, reason: r }); setAsk(false); toast(x.error || 'Chargeback recorded. Open it under Disputes.', x.error ? 'error' : undefined); }} />}</>);
}
export function Chargebacks() {
  const { s, can, open } = useAdmin(), [ask, setAsk] = useState(null), cbs = s.admin.chargebacks;
  return (<Card title="Chargebacks" sub="A customer's bank reversed a payment. Win it back with evidence or accept the loss." pad={false}>
    <Table rows={cbs} empty="No chargebacks." tone={r => ({ open: 'orange', won: 'green', lost: 'red' }[r.state])} onRow={r => open(r.kind === 'order' ? 'order' : 'contract', r.ref)}
      cols={[{ k: 'id', h: 'Chargeback', r: r => <><b className="mono">{r.id}</b><div className="sub">{dt(r.ts)} · {r.ref}</div></> }, { k: 'r', h: 'Bank reason', r: r => <>{r.reason}{r.note && <div className="sub">Decision: {r.note}</div>}</> }, { k: 'a', h: 'Amount', right: true, r: r => <b>₦{r.amount.toLocaleString('en-NG')}</b> },
        { k: 's', h: 'Status', r: r => <><Badge kind={cbTone[r.state]} dot>{cbLabel[r.state]}</Badge>{r.loss > 0 && <div className="sub">Unrecovered ₦{r.loss.toLocaleString('en-NG')}</div>}</> },
        { k: 'x', h: '', r: r => r.state === 'open' && can('refund') ? <span className="row" style={{ gap: 6 }} onClick={e => e.stopPropagation()}><Btn sm kind="pri" onClick={() => setAsk({ r, o: 'won' })}>Won</Btn><Btn sm kind="danger" onClick={() => setAsk({ r, o: 'lost' })}>Lost</Btn></span> : null }]} />
    {ask && <Ask title={(ask.o === 'won' ? 'Mark won: ' : 'Accept the loss: ') + ask.r.id} text={ask.o === 'won' ? 'Frozen money is released back to the normal flow.' : 'Money still held goes back to the customer. Anything already paid out is recorded as an unrecovered loss.'} field="Note" required label="Record decision" danger={ask.o === 'lost'} onNo={() => setAsk(null)} onYes={async n => { const x = await A.gov.chargeback.decide(ask.r.id, ask.o, n); setAsk(null); toast(x.error || (x.pending ? 'Sent for a second admin to approve' : 'Chargeback ' + ask.o), x.error ? 'error' : undefined); }} />}
  </Card>);
}

function Emergency() {
  const { s, can } = useAdmin(), [why, setWhy] = useState(''), [ask, setAsk] = useState(null), g = s.admin.glass, live = g && g.until > Date.now(), me = s.session.email, reviews = s.admin.reviews || [];
  const others = s.accounts.some(a => a.role === 'admin' && a.email !== me);
  const run = (r, ok) => { if (r && r.error) return toast(r.error, 'error'); toast(ok); };
  return (<div className="av-stack">
    <Card title="Emergency access" sub="For the rare moment when an urgent change is needed and no other admin can approve it. It lasts 15 minutes, only the super admin can open it, and a different admin must review everything done under it.">
      {live ? <><div className="av-note amber"><b>Open until {new Date(g.until).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}.</b> Opened by {g.by}. Reason: {g.reason}</div>{g.by === me && <Btn kind="danger" onClick={() => run(A.gov.glass.close(), 'Closed')}>Close it now</Btn>}</>
        : others ? <p className="av-hint">Other admins exist, so ask one of them to approve instead. Emergency access only opens when nobody else can approve.</p>
        : can('*') ? <><label className="av-field"><span>What is the emergency?</span><textarea className="av-input" rows={3} value={why} onChange={e => setWhy(e.target.value)} aria-label="Emergency reason" /></label><Btn kind="danger" icon="alert" disabled={why.trim().length < 12} onClick={() => run(A.gov.glass.open(why), 'Emergency access open for 15 minutes')}>Open emergency access</Btn></>
        : <p className="av-hint">Only the super admin can open emergency access.</p>}
      <p className="av-hint">It never covers refunds, dispute payouts, chargeback losses or partner payouts. Those wait for a second admin.</p>
    </Card>
    <Card title="Actions taken under emergency access" sub="Each one needs review by a different admin" pad={false}>
      <Table rows={reviews} empty="None. Nothing has been done under emergency access." tone={r => (r.status === 'open' ? 'amber' : 'green')} cols={[
        { k: 'id', h: 'Action', r: r => <><b className="mono">{r.id}</b><div className="sub">{dt(r.ts)} · {r.by}</div></> },
        { k: 's', h: 'What and why', r: r => <>{r.summary}<div className="sub">{r.reason}</div></> },
        { k: 'st', h: 'Review', r: r => (r.status === 'open' ? <Badge kind="amber" dot>Waiting</Badge> : <><Badge kind="ok" dot>Reviewed</Badge><div className="sub">{r.by2}: {r.note}</div></>) },
        { k: 'x', h: '', right: true, r: r => (r.status === 'open' && r.by !== me ? <Btn sm kind="pri" onClick={() => setAsk(r)}>Review</Btn> : null) }]} /></Card>
    {ask && <Ask title={'Review ' + ask.id} text={ask.summary} field="Your finding" required label="Record review" onNo={() => setAsk(null)} onYes={n => { const r = A.gov.glass.review(ask.id, n); if (r && r.error) toast(r.error, 'error'); else { toast('Reviewed'); setAsk(null); } }} />}
  </div>);
}
