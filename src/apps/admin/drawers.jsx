import React, { useState } from 'react';
import { A } from '../../store';
import { Ic, toast } from '../../core/ui';
import { naira } from '../../core/format';
import * as C from '../../engine/contract';
import { useAdmin, Badge, Btn, Drawer, Ask, Row, Field, Flow, Split, Seg } from './ui';
import { OwnerChip, ChargebackBtn } from './gov';
import { FormAsk } from './docs';
import { orderTimeline } from '../../data/opsrec';
import { DocViewer, Notes, DirectMessage, UserIdLine, Compose, REPLY_TYPES } from './extra';
import { dt, dd, dts, ord, age, transactions, contracts, providerName, providerKey, paidField, contractStatus, restName, parties, KIND, adminRoleOf, ROLE_PERMS, mask } from './data';

const tone = { customer: 'blue', restaurant: 'amber', chef: 'teal', caterer: 'indigo', courier: 'slate', catering: 'indigo' };
export const TypeBadge = ({ t }) => <Badge kind={tone[t] || 'grey'}>{t}</Badge>;
export const StatusBadge = ({ c }) => { const st = c.status, k = st === 'disputed' ? 'gold' : ['declined', 'cancelled', 'expired'].includes(st) ? 'bad' : st === 'completed' ? 'ok' : 'blue'; return <Badge kind={k} dot>{contractStatus(c)}</Badge>; };
/* Dispute outcome colours: under review = amber, upheld (customer refunded) = green, split = blue, dismissed (provider paid) = red. */
export const disputeTone = c => { const d = c.dispute; if (!d) return ['grey', '–']; if (c.status === 'disputed') return ['gold', 'Under review']; if (d.state === 'upheld') return ['ok', 'Upheld · refunded']; if (d.state === 'split') return ['blue', 'Split decision']; if (d.state === 'rejected') return ['bad', 'Dismissed']; return ['grey', d.state || 'Resolved']; };
export const DisputeBadge = ({ c }) => { const [k, l] = disputeTone(c); return <Badge kind={k} dot>{l}</Badge>; };
export const DocBadge = ({ d }) => <Badge kind={d.status === 'verified' ? 'ok' : d.status === 'rejected' ? 'bad' : d.status === 'expiring' ? 'gold' : 'blue'} dot>{d.status === 'review' ? 'In review' : d.status}</Badge>;
const actorRole = { customer: 'customer', chef: 'chef', caterer: 'caterer', system: 'system' };

/* ---------- transaction: who paid whom, and where the money sits ---------- */
export function TxDrawer({ id, onClose }) {
  const { s, open } = useAdmin(), all = transactions(s), t = all.find(x => x.id === id); if (!t) return null;
  const k = KIND[t.kind], same = all.filter(x => x.ref === t.ref).sort((a, b) => a.ts - b.ts);
  const hist = t.pair ? Object.values(all.filter(x => x.pair === t.pair).reduce((m, x) => { const e = m[x.ref] || (m[x.ref] = { ref: x.ref, kind: x.refKind, first: x.ts, paid: 0, n: 0 }); e.first = Math.min(e.first, x.ts); e.n++; if (x.kind === 'payment') e.paid += x.amount; return m; }, {})).sort((a, b) => a.first - b.first) : [];
  return (<Drawer title={naira(t.amount)} sub={t.label} onClose={onClose} foot={t.kind === 'payment' && t.refKind !== 'payout' ? <ChargebackBtn kind={t.refKind} refId={t.ref} /> : null} badge={<><Badge kind={k[1]}>{k[0]}</Badge><Badge kind={t.status === 'settled' ? 'ok' : t.status === 'failed' ? 'bad' : t.status === 'frozen' ? 'orange' : t.status === 'refunded' ? 'blue' : t.status === 'held' ? 'slate' : 'gold'} dot>{t.status}</Badge></>}>
    <div className="av-note blue" style={{ marginTop: 0 }}><b>What the people involved see:</b> <span className="mono">{t.code}</span> (short code only). The full ID below is for admins.</div>
    <ul className="av-plain"><Row k="Full transaction ID" v={t.fullId} mono /><Row k="Short code" v={t.code} mono /><Row k="Payer user ID" v={t.uids[0]} mono /><Row k="Payee user ID" v={t.uids[1]} mono /><Row k="Dealing no. between them" v={'#' + t.seqN} /></ul>
    <div className="av-txid"><span>Transaction ID</span><b className="mono">{t.id}</b><button type="button" className="av-btn sm" onClick={() => { navigator.clipboard && Promise.resolve(navigator.clipboard.writeText(t.id)).catch(() => {}); toast('ID copied'); }}>Copy</button></div>
    <Flow steps={[{ k: 'From', v: t.from, tone: 'blue' }, { k: t.label, v: naira(t.amount), tone: k[1] }, { k: 'To', v: t.to, tone: 'green' }]} />
    <h4>Details</h4>
    <ul className="av-plain"><Row k="Timestamp" v={dts(t.ts)} /><Row k="Reference" v={t.ref} mono /><Row k="Source record" v={t.refKind} /><Row k="Internal key" v={t.key} mono /><Row k="Status" v={t.payoutStatus || t.status} /></ul>
    <h4>Parties involved</h4>
    <ul className="av-list tight">{(t.parties || []).map((p, i) => <li key={i}><button type="button" disabled={!p.key} onClick={() => p.key && open('party', p.key)}><span className="dot"><Ic n="user" s={15} /></span><span className="grow"><b>{p.name}</b><em>{p.role}</em></span>{p.key && <Ic n="nav" s={15} />}</button></li>)}</ul>
    {same.length > 1 && <><h4>Every movement on {t.ref}</h4><ul className="av-list tight">{same.map(x => <li key={x.id}><button type="button" className={x.id === t.id ? 'cur' : ''} onClick={() => open('tx', x.id)}><span className="grow"><b>{x.label}</b><em className="mono">{x.id} · {dts(x.ts)}</em></span><Badge kind={KIND[x.kind][1]}>{naira(x.amount)}</Badge></button></li>)}</ul></>}
    {hist.length > 1 && <><h4>Other dealings between {t.pair.replace(' + ', ' and ')}</h4><p className="av-hint" style={{ marginTop: 0 }}>This is the {ord(t.relNo)} of {t.relOf}. Each has its own reference and its own transaction IDs.</p><ul className="av-list tight">{hist.map(h => <li key={h.ref}><button type="button" className={h.ref === t.ref ? 'cur' : ''} onClick={() => open(h.kind === 'order' ? 'order' : 'contract', h.ref)}><span className="grow"><b>{h.ref}</b><em>{dts(h.first)} · {h.n} movement{h.n > 1 ? 's' : ''}</em></span><span>{naira(h.paid)}</span></button></li>)}</ul></>}
    {t.refKind !== 'payout' && <Btn icon="file" onClick={() => open(t.refKind === 'order' ? 'order' : 'contract', t.ref)}>Open {t.ref}</Btn>}
  </Drawer>);
}

/* ---------- food order ---------- */
export function OrderDrawer({ id, onClose }) {
  const { s, can, open } = useAdmin(), o = s.orders.find(x => x.id === id), [ask, setAsk] = useState(false), [decl, setDecl] = useState(false), [fx, setFx] = useState(false), [flagAsk, setFlag] = useState(false); if (!o) return null;
  const tx = transactions(s).filter(x => x.ref === id), flagged = s.admin.flags[id], closed = ['delivered', 'cancelled', 'declined', 'rejected'].includes(o.status);
  const lines = o.items || o.lines || [];
  return (<Drawer title={o.id} sub={`${restName(o.rest)} · ${dt(o.t0)}`} onClose={onClose} badge={<><Badge kind={o.status === 'delivered' ? 'ok' : closed ? 'bad' : 'blue'} dot>{o.status}</Badge>{o.allergy && <Badge kind="bad">Allergy: {o.allergy}</Badge>}{flagged && <Badge kind="gold">Flagged</Badge>}</>}
    foot={<><Btn icon="flag" aria-pressed={!!flagged} onClick={() => (flagged ? A.adm.flag(id, false) : setFlag(true))}>{flagged ? 'Unflag' : 'Flag'}</Btn>{!closed && can('resolve') && <Btn kind="danger" onClick={() => setAsk(true)}>Cancel and refund</Btn>}</>}>
    {o.server && o.rest !== 'royal' && ['new', 'prep'].includes(o.status) && can('resolve') && <div className="av-note blue" role="group" aria-label="Act for the restaurant"><b>This restaurant has no app of its own.</b> You are acting for it, and what you do is recorded under your name.
      <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>{o.status === 'new' && <><Btn kind="pri" sm onClick={() => A.adm.orderAct(o.id, 'accept', { mins: 20 }).then(r => r.error ? toast(r.error, 'error') : toast('Accepted for the restaurant'))}>Accept (20 min)</Btn><Btn sm kind="danger" onClick={() => setDecl(true)}>Decline</Btn></>}{o.status === 'prep' && <Btn kind="pri" sm onClick={() => A.adm.orderAct(o.id, 'ready').then(r => r.error ? toast(r.error, 'error') : toast('Marked ready'))}>Mark ready</Btn>}</div></div>}
    {flagged && flagged.reason && <div className="av-note" data-testid="flag-reason"><b>Flagged:</b> {flagged.reason}<span className="sub"> · {flagged.by} · {dt(flagged.at)}</span></div>}
    {flagAsk && <FormAsk title={'Flag order ' + o.id} text="A flag is a concern for someone to look at. Say what you saw so the next person does not have to guess." label="Flag order" fields={[{ k: 'reason', label: 'Why are you flagging it?', type: 'area', required: true, hint: 'At least 5 characters. This is recorded under your name.' }]} onNo={() => setFlag(false)} onYes={v => { const r = A.adm.flag(id, true, v.reason); if (r.error) return toast(r.error, 'error'); setFlag(false); toast('Flagged'); }} />}
    <Flow steps={[{ k: 'Customer', v: o.cust || 'Customer', tone: 'blue' }, { k: 'Restaurant', v: restName(o.rest), tone: 'amber' }, { k: 'Courier', v: (o.courier && o.courier.name) || 'Not assigned', tone: 'slate' }]} />
    {o.failed && <div className="av-note bad" role="group" aria-label="Failed delivery"><b>Not delivered: {o.failed.label}</b><div>Reported by {o.failed.by} · {dt(o.failed.at)}{o.failed.note ? ' · ' + o.failed.note : ''}{o.failed.photo ? ' · photo kept' : ' · no photo'}</div>
      {o.failed.resolved ? <div>Resolved by {o.failed.resolved.by}: {o.failed.resolved.note}</div> : can('orders') && <div style={{ marginTop: 8 }}><Btn sm onClick={() => setFx(true)}>Mark resolved</Btn></div>}</div>}
    {o.pod && o.pod.img && can('orders') && <><h4>Delivery photo</h4><img src={o.pod.img} alt="Delivery photo" style={{ maxWidth: '100%', borderRadius: 8, maxHeight: 200 }} /></>}
    {orderTimeline(o).length > 0 && <><h4>Timeline</h4><ul className="av-plain">{orderTimeline(o).map((t, i) => <Row key={i} k={t.what} v={dt(t.at)} />)}</ul></>}
    {fx && <Ask title="Mark this failed delivery resolved?" text="Say what was done: refund, redelivery, or customer contacted." field="How it was resolved" required label="Mark resolved" onNo={() => setFx(false)} onYes={v => { Promise.resolve(A.delivery.resolve(id, v)).then(r => { setFx(false); if (r && r.error) toast(r.error, 'error'); else toast('Marked resolved.'); }); }} />}
    {lines.length > 0 && <><h4>Items</h4><ul className="av-plain">{lines.map((l, i) => <li key={i}><span>{l.q || 1} × {l.name || l.id}</span><b>{l.price ? naira(l.price * (l.q || 1)) : ''}</b></li>)}</ul></>}
    <h4>Money</h4><ul className="av-plain"><Row k="Food" v={naira(o.sub || 0)} /><Row k="Delivery" v={naira(o.courierFee || s.admin.cfg.deliveryFee)} /><Row k="Total charged" v={naira(o.total)} /></ul>
    {tx.length > 0 && <><h4>Transactions</h4><ul className="av-list tight">{tx.map(t => <li key={t.id}><button type="button" onClick={() => open('tx', t.id)}><span className="grow"><b>{t.label}</b><em>{t.from} → {t.to}</em></span><Badge kind={KIND[t.kind][1]}>{naira(t.amount)}</Badge></button></li>)}</ul></>}
    <h4>Contact parties</h4><Compose id={id} parties={[{ role: 'customer', label: o.cust || 'Customer', ok: !!o.mine, why: 'sample customer, no app login in this demo' }, { role: 'restaurant', label: restName(o.rest), ok: o.rest === 'royal', why: 'sample restaurant, no app login in this demo' }, { role: 'courier', label: (o.courier && o.courier.name) || 'Courier', ok: !!(o.courier && o.mine), why: o.courier ? 'sample courier, no app login in this demo' : 'not assigned yet' }]} />
    {decl && <Ask title="Decline for the restaurant?" text="The customer is refunded in full and told why. Give the reason the restaurant gave you." field="Reason" required danger label="Decline order" onNo={() => setDecl(false)} onYes={t => { A.adm.orderAct(o.id, 'decline', { reason: t }).then(r => r.error ? toast(r.error, 'error') : toast('Declined for the restaurant')); setDecl(false); }} />}
    {ask && <Ask title="Cancel this order?" text="The customer is refunded in full and the restaurant and courier are told." label="Cancel and refund" danger onNo={() => setAsk(false)} onYes={() => { A.adm.cancelOrder(id); setAsk(false); toast('Order cancelled'); }} />}
  </Drawer>);
}

/* ---------- chef / catering contract, including the dispute workspace ---------- */
/* Explains the contract hash in plain words and lets an admin check it on the spot. */
function HashHelp({ c }) {
  const [res, setRes] = useState(null);
  const check = () => { const now = C.fingerprint(c), chain = C.verifyLedger(c.ledger || []); setRes({ now, same: now === c.hash, chain }); };
  return (<details className="av-explain" data-testid="hash-help"><summary>What is the contract hash and how does it work?</summary>
    <p><b>A hash is a short fingerprint of text.</b> Feed the same terms in and you always get the same 64-character code (SHA-256). Change a single letter or digit anywhere and the code changes completely. Nobody can work backwards from the code to the terms, and nobody can build different terms that give the same code.</p>
    <p><b>The contract hash</b> is that fingerprint taken over the agreed terms: who the chef is, the date and time, portions or guests, hours, the menu, the safety rules, the price and the cancellation policy. It is worked out when the customer books and again whenever both sides agree a change (for example an accepted counter-offer). Each signature records the hash it signed, so a signature always points to exact terms.</p>
    <p><b>The timeline codes</b> are a second layer. Every event (booked, signed, paid, arrived, disputed) is stored with the code of the event before it, like links in a chain: its code is the fingerprint of its own content plus the previous code. Editing or deleting an old event breaks every code after it.</p>
    <p><b>Checking:</b> the button below recomputes the terms fingerprint and walks the whole chain. If the terms fingerprint differs from the recorded hash, the terms changed after that hash was taken: that is normal only if a counter-offer or reschedule was accepted (it shows in the timeline). If the chain is broken, the history was altered.</p>
    <p className="av-hint">What it proves and does not: it shows the terms and history are the same as when recorded. It does not prove a person was who they said, and it is not a legal signature on its own. Fingerprints are worked out in this app on this device.</p>
    <div><Btn sm onClick={check}>Check this contract now</Btn></div>
    {res && <ul className="av-rows" style={{ marginTop: 8 }} data-testid="hash-result"><li><span>Recorded hash</span><b className="mono">{(c.hash || '').slice(0, 24)}…</b></li><li><span>Terms fingerprint now</span><b className="mono">{res.now.slice(0, 24)}…</b></li><li><span>Terms</span><b>{res.same ? 'Unchanged since the hash was recorded' : 'Differ from the recorded hash (check the timeline for an accepted change)'}</b></li><li><span>Event chain</span><b>{res.chain.ok ? 'Intact: ' + res.chain.n + ' events, none altered' : 'BROKEN at event ' + res.chain.at}</b></li></ul>}
  </details>);
}
export function ContractDrawer({ id, onClose }) {
  const { s, can, open } = useAdmin(), c = contracts(s).find(x => x.id === id), [tab, setTab] = useState(null), [outcome, setOutcome] = useState('split'), [amt, setAmt] = useState(''), [note, setNote] = useState(''), [msg, setMsg] = useState(''), [cn, setCn] = useState(''), [ask, setAsk] = useState(false);
  if (!c) return null;
  const chef = c.kind === 'chef', disputed = c.status === 'disputed', e = c.escrow, paid = e[paidField(c)] || 0, prov = providerName(s, c), pk = providerKey(c);
  const t = tab || (disputed ? 'dispute' : 'overview'), v = chef ? C.verifyLedger(c.ledger) : { ok: true }, tx = transactions(s).filter(x => x.ref === id);
  const chk = chef && c.rules && c.ingredients.list.length ? C.checkIngredients(c.ingredients.list, c.rules) : null;
  const held = e.held, ref = outcome === 'refund' ? held : outcome === 'pay' ? 0 : Math.min(held, Math.max(0, Math.round(+amt || 0)));
  const notes = s.admin.caseNotes[id] || [];
  const tabs = [['overview', 'Overview'], ['money', 'Money'], ['timeline', 'Timeline', c.ledger.length], ['evidence', 'Evidence', (c.evidence || []).length], ...(c.dispute ? [['dispute', 'Dispute']] : [])];
  const done = () => { const r = A.adm.resolve(chef ? 'chef' : 'cater', id, { outcome, amount: ref, note }); setAsk(false); if (r && r.error) return toast(r.error, 'error'); toast(r && r.pending ? 'Sent for a second admin to approve (' + r.id + ')' : 'Dispute resolved'); };
  return (<Drawer wide title={c.id} sub={`${chef ? 'Hire a Chef' : 'Catering'} · ${prov}`} onClose={onClose} tabs={tabs} tab={t} setTab={setTab} badge={<><StatusBadge c={c} />{chef && <Badge kind={v.ok ? 'ok' : 'bad'}>{v.ok ? 'Ledger verified' : 'Ledger broken'}</Badge>}{e.frozen && <Badge kind="orange">Funds frozen</Badge>}{c.price.total >= s.admin.cfg.reviewAbove && <Badge kind="gold">High value</Badge>}</>}>
    {t === 'overview' && <>
      {c.dispute && <div style={{ marginBottom: 10 }}><OwnerChip id={c.id} /></div>}
      <Flow steps={[{ k: 'Customer', v: c.alias, tone: 'blue' }, { k: 'Escrow', v: naira(held), sub: e.frozen ? 'frozen' : 'held', tone: e.frozen ? 'red' : 'slate' }, { k: chef ? 'Chef' : 'Caterer', v: prov, tone: 'teal' }]} />
      <h4>Booking</h4><ul className="av-plain"><Row k="Event" v={`${c.date || ''} ${c.time || ''}`} /><Row k="Where" v={c.mode === 'online' ? 'Online session' : c.area || '–'} /><Row k="Guests" v={c.guests || c.portions || '–'} /><Row k="Created" v={dt(c.createdAt)} /><Row k="Contract hash" v={(c.hash || '').slice(0, 18) + '…'} mono /></ul>
      {chef && <HashHelp c={c} />}
      {chef && c.rules && <><h4>Customer rules</h4><div className="row wrap" style={{ gap: 6 }}>{(c.rules.allergens || []).map(a => <Badge key={a.name} kind="bad">{a.name} · {a.severity}</Badge>)}{!(c.rules.allergens || []).length && <span className="av-hint">No allergens declared.</span>}</div></>}
      <h4>Parties</h4><ul className="av-list tight"><li><button type="button" onClick={() => open('party', pk)}><span className="dot"><Ic n="chef" s={15} /></span><span className="grow"><b>{prov}</b><em>{chef ? 'Chef' : 'Caterer'}</em></span><Ic n="nav" s={15} /></button></li></ul>
      <h4>Contact parties</h4><Compose id={id} parties={[{ role: 'customer', label: 'Customer', ok: c.mine !== false, why: 'sample account, no app login in this demo' }, chef ? { role: 'chef', label: prov, ok: c.chefId === 'amaka' || c.mine !== false && !c.chefId, why: 'sample provider, no app login in this demo' } : { role: 'restaurant', label: prov, ok: c.catererId === 'royal', why: 'sample provider, no app login in this demo' }]} hint={c.price.total >= s.admin.cfg.reviewAbove && !s.admin.reviewed[id] && can('approve') ? <Btn sm icon="shield" onClick={() => A.adm.markReviewed(id, c.id)}>Mark reviewed</Btn> : null} />
    </>}
    {t === 'evidence' && <>
      <h4>Photos from both sides</h4>
      {!(c.evidence || []).length ? <div className="av-note">No photos were added to this job. Ask both parties for any they have, and check the chat and timeline.</div> : <ul className="av-list tight">{[...c.evidence].reverse().map(x => <li key={x.id}><div className="row-static" style={{ alignItems: 'flex-start', gap: 12 }}><a href={x.photo} target="_blank" rel="noreferrer"><img src={x.photo} alt={x.stage} style={{ width: 96, height: 76, objectFit: 'cover', borderRadius: 10 }} /></a><span className="grow"><b>{x.stage}</b><em>{x.by} · {dt(x.ts)}</em>{x.note && <em>{x.note}</em>}<em className="mono">sha {x.sha.slice(0, 16)}…</em></span></div></li>)}</ul>}
      <div className="av-note">Each photo's fingerprint is also in the contract timeline, so a photo cannot be swapped later without the chain showing it.</div>
    </>}
    {t === 'money' && <>
      <Split total={c.price.total} parts={[{ k: 'Held in escrow', v: held, tone: 'slate', f: naira }, { k: chef ? 'Paid to chef' : 'Paid to caterer', v: paid, tone: 'green', f: naira }, { k: 'Refunded', v: e.refunded || 0, tone: 'amber', f: naira }, { k: 'Platform fee', v: e.platform || 0, tone: 'indigo', f: naira }]} />
      <h4>Price breakdown</h4><ul className="av-plain">{Object.entries(c.price).filter(([k, x]) => typeof x === 'number').map(([k, x]) => <Row key={k} k={k.replace(/([A-Z])/g, ' $1').replace(/^./, m => m.toUpperCase())} v={naira(x)} />)}</ul>
      <h4>Transactions</h4><ul className="av-list tight">{tx.map(x => <li key={x.id}><button type="button" onClick={() => open('tx', x.id)}><span className="grow"><b>{x.label}</b><em>{dt(x.ts)}</em></span><Badge kind={KIND[x.kind][1]}>{naira(x.amount)}</Badge></button></li>)}</ul>
    </>}
    {t === 'timeline' && <ol className="av-ledger">{c.ledger.map(l => <li key={l.i}><b>{(C.EVENT_LABEL && (C.EVENT_LABEL[l.type] || '').toString()) || l.type}</b><em>{actorRole[l.actor] || l.actor} · {dt(l.ts)}</em><code>{(l.hash || '').slice(0, 20)}…</code></li>)}</ol>}
    {t === 'dispute' && c.dispute && <>
      {c.suppliesContest && <ContestPanel c={c} />}
      <div className="av-note gold"><b>{c.dispute.reason}</b><br />{c.dispute.text}<br /><small>Opened {dt(c.dispute.ts)} · {naira(held)} frozen</small></div>
      {chk && <><h4>Evidence: ingredient list against customer rules</h4>
        <ul className="av-plain">{c.ingredients.list.map((i, k) => <li key={k}><span>{i.name}{i.packaged && <small className="mono"> · packaged</small>}</span><span>{i.allergens && i.allergens.length ? <Badge kind="gold">{i.allergens.join(', ')}</Badge> : <Badge>none declared</Badge>}</span></li>)}</ul>
        {chk.conflicts.length ? <div className="av-note bad">{chk.conflicts.map((x, i) => <div key={i}>{x.text}</div>)}</div> : (c.ingredients.list.some(i => i.packaged && !(i.allergens || []).length) ? <div className="av-note">The declared list does not conflict with the customer's rules, but {c.ingredients.list.filter(i => i.packaged && !(i.allergens || []).length).map(i => i.name).join(', ')} {'is packaged and declares no allergens'}. Packaged items are where undeclared allergens usually hide, so check the label.</div> : <div className="av-note ok">The declared ingredient list does not conflict with the customer's rules.</div>)}
        {c.labels > 0 && <p className="av-hint">{c.labels} packaging label photo{c.labels > 1 ? 's were' : ' was'} uploaded by the chef. Compare the printed label with the declared list.</p>}</>}
      <Notes id={id} />
      {disputed && (can('resolve') ? <><h4>Decision</h4>
        <div className="av-choice" role="radiogroup" aria-label="Outcome">{[['refund', 'Refund customer', 'Return all ' + naira(held)], ['split', 'Split', 'Refund part, pay the rest'], ['pay', 'Pay provider', 'Dispute not upheld']].map(([k, l, d]) => <button key={k} type="button" role="radio" aria-checked={outcome === k} onClick={() => setOutcome(k)}><b>{l}</b><em>{d}</em></button>)}</div>
        {outcome === 'split' && <Field label="Refund to customer (₦)" hint={`The remaining ${naira(held - ref)} is released to ${prov} and the platform per fee settings.`}><input className="av-input" inputMode="numeric" value={amt} onChange={e => setAmt(e.target.value.replace(/\D/g, ''))} placeholder={String(Math.round(held / 2))} aria-label="Refund amount" /></Field>}
        <Field label="Reason for the decision" hint="Shown to both parties and saved in the audit log."><textarea className="av-input" rows={3} value={note} onChange={e => setNote(e.target.value)} aria-label="Reason for the decision" /></Field>
        <Btn kind="pri" disabled={!note.trim() || (outcome === 'split' && !(+amt > 0))} onClick={() => setAsk(true)}>Apply decision</Btn></> : <div className="av-note">Your role ({ROLE_PERMS[adminRoleOf(s)].label}) cannot resolve disputes.</div>)}
      {!disputed && c.dispute.state && <div className={'av-note ' + (disputeTone(c)[0] === 'bad' ? 'bad' : disputeTone(c)[0] === 'blue' ? 'blue' : 'ok')}>Resolved: {disputeTone(c)[1]}{c.dispute.refundAmount != null ? ' · ' + naira(c.dispute.refundAmount) + ' refunded' : ''}</div>}
      <h4>Contact parties</h4><Compose id={id} parties={[{ role: 'customer', label: 'Customer', ok: c.mine !== false, why: 'sample account, no app login in this demo' }, chef ? { role: 'chef', label: prov, ok: c.chefId === 'amaka' || c.mine !== false && !c.chefId, why: 'sample provider, no app login in this demo' } : { role: 'restaurant', label: prov, ok: c.catererId === 'royal', why: 'sample provider, no app login in this demo' }]} hint={c.price.total >= s.admin.cfg.reviewAbove && !s.admin.reviewed[id] && can('approve') ? <Btn sm icon="shield" onClick={() => A.adm.markReviewed(id, c.id)}>Mark reviewed</Btn> : null} />
    </>}
    {ask && <Ask title="Apply this decision?" text={`${outcome === 'refund' ? 'Refund ' + naira(held) + ' to ' + c.alias : outcome === 'pay' ? 'Release ' + naira(held) + ' to ' + prov : 'Refund ' + naira(ref) + ' to ' + c.alias + ' and release ' + naira(held - ref) + ' to ' + prov}. This writes to the contract ledger and cannot be undone.`} label="Apply" onNo={() => setAsk(false)} onYes={done} />}
  </Drawer>);
}

/* ---------- party 360 ---------- */
export function PartyDrawer({ id, onClose }) {
  const [wk, setWk] = useState('notice');
  const { s, can, open } = useAdmin(), p = parties(s).find(x => x.id === id), [tab, setTab] = useState('overview'), [ask, setAsk] = useState(null), [days, setDays] = useState('0'), [note, setNote] = useState(s.admin.notes[id] || ''); if (!p) return null;
  const role = { customer: 'customer', restaurant: 'restaurant', chef: 'chef', courier: 'courier' }[p.type], hasAcct = !!p.email;
  const tx = transactions(s).filter(t => (t.parties || []).some(x => x.key === p.key)), cons = contracts(s).filter(c => providerKey(c) === p.key || (p.type === 'customer' && c.mine));
  const docs = p.docs || [], hold = p.owner && s.admin.payoutHold['payout:' + p.owner];
  const tabs = [['overview', 'Overview'], ['tx', 'Transactions', tx.length], ['jobs', 'Contracts', cons.length], ...(p.docs ? [['docs', 'Documents', p.docIssues]] : []), ['service', 'Service'], ['risk', 'Risk and notes']];
  return (<Drawer wide title={p.name} sub={(can('pii') ? p.email : mask(p.email)) || p.area || ''} onClose={onClose} tabs={tabs} tab={tab} setTab={setTab} badge={<><TypeBadge t={p.type} /><Badge kind={p.suspended ? 'orange' : 'ok'} dot>{p.suspended ? 'Suspended' + (p.susp && p.susp.until ? ' until ' + dd(p.susp.until) : '') : 'Active'}</Badge><Badge kind={p.riskLevel === 'high' ? 'bad' : p.riskLevel === 'medium' ? 'gold' : 'ok'}>{p.riskLevel} risk</Badge>{hold && <Badge kind="orange">Payouts on hold</Badge>}</>}
    foot={can('suspend') && (p.suspended ? <Btn kind="pri" icon="unlock" onClick={() => { A.adm.restore(p.key, p.name); toast(p.name + ' restored'); }}>Restore access</Btn> : <Btn kind="danger" icon="ban" onClick={() => setAsk('susp')}>Suspend</Btn>)}>
    {tab === 'overview' && <>
      <ul className="av-plain" style={{ marginBottom: 8 }}><UserIdLine p={p} /></ul>
      <div className="av-facts"><div><span>Joined</span><b>{dd(p.joined)}</b></div><div><span>{p.type === 'customer' ? 'Orders and bookings' : 'Jobs'}</span><b>{p.orders}</b></div><div><span>Lifetime value</span><b>{naira(p.value)}</b></div><div><span>{p.rating ? 'Rating' : 'Disputes'}</span><b>{p.rating ? p.rating + ' ★' : p.disputes || 0}</b></div></div>
      {p.suspended && p.susp && <div className="av-note orange"><b>Suspended</b>: {p.susp.reason}<br /><small>{dt(p.susp.ts)} by {p.susp.by}</small></div>}
      <h4>Actions</h4><div className="row wrap" style={{ gap: 8 }}>
        {role && hasAcct && can('warn') && <Btn icon="alert" onClick={() => setAsk('warn')}>Send warning</Btn>}{role && hasAcct && can('warn') && <Btn icon="msg" onClick={() => setAsk('dm')}>Message</Btn>}{!hasAcct && can('warn') && <span className="av-hint">No app account in this demo, so a message cannot be delivered. Only the demo restaurant, courier, chef and customer have phones.</span>}
        {p.owner && can('payouts') && <Btn icon={hold ? 'unlock' : 'lock'} onClick={() => hold ? A.adm.setPayoutHold('payout:' + p.owner, p.name, false) : setAsk('hold')}>{hold ? 'Release payout hold' : 'Hold payouts'}</Btn>}
      </div>
      {hold && <p className="av-hint">Hold reason: {hold.reason}</p>}
      {p.suspended && can('suspend') && <><h4>Appeal</h4><Btn icon="scale" onClick={() => setAsk('appeal')}>Log an appeal from this party</Btn></>}
    </>}
    {tab === 'tx' && (tx.length ? <ul className="av-list tight">{tx.map(t => <li key={t.id}><button type="button" onClick={() => open('tx', t.id)}><span className="grow"><b>{t.label}</b><em>{t.ref} · {dt(t.ts)}</em></span><Badge kind={KIND[t.kind][1]}>{naira(t.amount)}</Badge></button></li>)}</ul> : <div className="av-empty">No transactions yet.</div>)}
    {tab === 'jobs' && (cons.length ? <ul className="av-list tight">{cons.map(c => <li key={c.id}><button type="button" onClick={() => open('contract', c.id)}><span className="grow"><b>{c.id}</b><em>{c.kind === 'catering' ? 'Catering' : 'Chef'} · {c.alias}</em></span><StatusBadge c={c} /></button></li>)}</ul> : <div className="av-empty">No contracts.</div>)}
    {tab === 'docs' && <ul className="av-list tight">{docs.map(d => <li key={d.id}><div className="row-static"><span className="grow"><b>{d.name}</b><em>{d.exp ? 'Expires ' + d.exp : 'No expiry'}{d.reason ? ' · ' + d.reason : ''}</em></span><DocBadge d={d} />{can('verify') && p.owner && d.status !== 'verified' && <Btn sm onClick={() => A.adm.verifyDoc({ owner: p.owner, id: d.id, status: 'verified', label: d.name })}>Verify</Btn>}</div><DocViewer d={d} /></li>)}</ul>}
    {tab === 'service' && (() => { const tks = (s.admin.tickets || []).filter(t => t.who === p.name), msgs = (s.admin.msgs || []).filter(m => m.label === p.name && !/^T:/.test(m.thread)), tags = (s.admin.ptags || {})[p.key] || [], rated = tks.filter(t => t.csat), avg = rated.length ? (rated.reduce((a, t) => a + t.csat.stars, 0) / rated.length).toFixed(1) : null, ms = ((s.admin.meet || {}).meetings || []).filter(m => (m.audience.people || []).some(x => x.key === p.key || x.name === p.name));
      return (<>
        <h4>Service tags</h4><div className="row wrap" style={{ gap: 6 }}>{['VIP', 'High value', 'At risk', 'Allergy-sensitive', 'Needs extra care', 'Repeat complaints'].map(g => { const on = tags.includes(g); return <button key={g} type="button" className="av-chip" aria-pressed={on} disabled={!can('resolve')} style={on ? { background: 'var(--brand2)', color: '#fff' } : undefined} onClick={() => A.desk.tagParty(p.key, g, !on)}>{g}</button>; })}</div>
        <h4>At a glance</h4><ul className="av-plain"><Row k="Support tickets" v={tks.length} /><Row k="Open now" v={tks.filter(t => t.status !== 'solved').length} /><Row k="Satisfaction" v={avg ? avg + ' / 5 from ' + rated.length : 'Not rated yet'} /><Row k="Messages from the team" v={msgs.filter(m => m.dir === 'out').length} /><Row k="Replies from them" v={msgs.filter(m => m.dir === 'in').length} /><Row k="Disputes" v={p.disputes || 0} /><Row k="Meetings with them" v={ms.length} /></ul>
        <h4>Tickets</h4>{!tks.length ? <p className="av-hint">No tickets from this person.</p> : <ul className="av-list tight">{tks.map(t => <li key={t.id}><div className="row-static"><span className="grow"><b>{t.topic}</b><em>{t.id} · {t.text.slice(0, 80)}</em></span><Badge kind={t.status === 'solved' ? 'ok' : t.status === 'waiting' ? 'gold' : 'blue'}>{t.status}</Badge></div></li>)}</ul>}
        <h4>Messages</h4>{!msgs.length ? <p className="av-hint">No messages yet.</p> : <ul className="av-list tight">{msgs.slice(-6).reverse().map(m => <li key={m.id}><div className="row-static"><span className="grow"><b>{m.text.slice(0, 90)}</b><em>{m.dir === 'in' ? 'They wrote' : 'Sent by ' + m.by}{m.noReply ? ' · notice only' : ''}</em></span><time>{dt(m.ts)}</time></div></li>)}</ul>}
        {can('warn') && p.email && <div className="row" style={{ gap: 8, marginTop: 10 }}><Btn icon="msg" onClick={() => setAsk('dm')}>Message them</Btn></div>}
      </>); })()}
    {tab === 'risk' && <>
      <ul className="av-plain"><Row k="Risk score" v={p.risk} /><Row k="Open disputes" v={p.disputes || 0} /><Row k="Documents needing action" v={p.docIssues} /><Row k="Suspended now" v={p.suspended ? 'Yes' : 'No'} /></ul>
      <Notes id={id} legacy={s.admin.notes[id]} />
    </>}
    {ask === 'appeal' && <Ask title={'Log appeal from ' + p.name} text="Record what they say. A different admin from the one who suspended them must review it." field="Their appeal" required label="Log appeal" onNo={() => setAsk(null)} onYes={t => { const r = A.gov.appeal.log({ key: p.key, label: p.name, text: t }); setAsk(null); toast(r.error || 'Appeal logged. Review it under Governance.', r.error ? 'error' : undefined); }} />}
    {ask === 'susp' && <Ask title={'Suspend ' + p.name + '?'} text="They are blocked from new activity, hidden from customers and told why." field="Reason" required danger label="Suspend" onNo={() => setAsk(null)} onYes={r => { A.adm.suspend(p.key, p.name, r, +days || 0); setAsk(null); toast('Suspended'); }}
      extra={<Field label="Duration"><select className="av-input" value={days} onChange={e => setDays(e.target.value)} aria-label="Duration"><option value="0">Until I restore</option><option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option></select></Field>} />}
    {ask === 'dm' && <DirectMessage role={role} label={p.name} onClose={() => setAsk(null)} />}
    {ask === 'warn' && <Ask title="Send a warning" text="They see this in their notifications." field="Message" required label="Send" extra={<Seg value={wk} onChange={setWk} items={REPLY_TYPES} />} onNo={() => setAsk(null)} onYes={r => { A.adm.warn(role, p.name, r, wk === 'reply'); setAsk(null); toast(wk === 'reply' ? 'Warning sent' : 'Warning sent (no reply)'); }} />}
    {ask === 'hold' && <Ask title="Hold payouts?" text="Withdrawals are blocked until you release the hold. Escrow is unaffected." field="Reason" required label="Hold" onNo={() => setAsk(null)} onYes={r => { A.adm.setPayoutHold('payout:' + p.owner, p.name, true, r); setAsk(null); }} />}
  </Drawer>);
}

/* ---------- application ---------- */
export function AppDrawer({ id, onClose }) {
  const { s, can } = useAdmin(), a = s.applications.find(x => x.ref === id), [ask, setAsk] = useState(null), [chk, setChk] = useState({}), [cred, setCred] = useState(null); if (!a) return null;
  const docs = a.docs || [], allOk = docs.length > 0 && docs.every(d => d.status === 'verified'), done = ['approved', 'rejected'].includes(a.status);
  const checks = ['Identity matches documents', 'Contact details confirmed', 'Bank name matches business'], ticked = checks.every(c => chk[c]);
  return (<Drawer wide title={a.business || a.name} sub={`${a.ref} · applied ${age(a.ts)} ago`} onClose={onClose} badge={<><TypeBadge t={a.role} /><Badge kind={a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : a.status === 'info' ? 'gold' : 'blue'} dot>{a.status === 'info' ? 'Awaiting applicant' : a.status === 'approved' ? 'Cleared' : a.status === 'rejected' ? 'Dismissed' : a.status}</Badge></>}
    foot={!done && can('approve') && <><Btn onClick={() => setAsk('info')}>Request info</Btn><Btn kind="danger" onClick={() => setAsk('rej')}>Reject</Btn><Btn kind="pri" disabled={!allOk || !ticked} title={!allOk ? 'Verify every document first' : !ticked ? 'Complete the checklist' : ''} onClick={() => { setCred(A.adm.approve(a.ref, checks)); toast('Approved: account created'); }}>Approve</Btn></>}>
    {cred && <div className="av-note amber"><b>Account created.</b> An approval email with a link to choose their own password goes to {a.email}. No password is shared with anyone.{cred.server && <> A live-server login was created for the restaurant too; the applicant's chosen password applies in this app only until live password sync is connected.</>}</div>}
    <ul className="av-plain"><Row k="Applicant" v={a.name} /><Row k="Email" v={can('pii') ? a.email : mask(a.email)} /><Row k="Phone" v={can('pii') ? a.phone : mask(a.phone)} /><Row k="Area" v={a.area || '–'} /></ul>{(a.lines || []).length > 0 && <><h4>Submitted details</h4><ul className="av-plain">{a.lines.map((l, i) => <li key={i}><span>{l}</span></li>)}</ul></>}
    {a.ask && <div className="av-note">Asked applicant: {a.ask}</div>}{a.reason && <div className="av-note bad">Rejected: {a.reason}</div>}
    <h4>Documents</h4><ul className="av-list tight">{docs.map(d => <li key={d.id}><div className="row-static"><span className="grow"><b>{d.name}</b><em>{d.reason || 'Uploaded by applicant'}</em></span><DocBadge d={d} />{!done && can('verify') && d.status !== 'verified' && <><Btn sm onClick={() => A.adm.verifyDoc({ owner: 'app:' + a.ref, id: d.id, status: 'verified', label: d.name })}>Verify</Btn><Btn sm kind="danger" onClick={() => setAsk('doc:' + d.id)}>Reject</Btn></>}</div><DocViewer d={d} /></li>)}</ul>
    {!done && <><h4>Checklist</h4>{checks.map(c => <label key={c} className="av-check"><input type="checkbox" checked={!!chk[c]} onChange={e => setChk({ ...chk, [c]: e.target.checked })} />{c}</label>)}{!allOk && <p className="av-hint">Approve unlocks once every document is verified.</p>}</>}
    {ask === 'rej' && <Ask title="Reject application?" text="The applicant is told the reason." field="Reason" required danger label="Reject" onNo={() => setAsk(null)} onYes={r => { A.adm.reject(a.ref, r); setAsk(null); onClose(); }} />}
    {ask === 'info' && <Ask title="Request more information" text="The application stays open." field="What do you need?" required label="Send" onNo={() => setAsk(null)} onYes={r => { A.adm.requestInfo(a.ref, r); setAsk(null); }} />}
    {ask && ask.startsWith('doc:') && <Ask title="Reject document" text="Say what is wrong so they can resubmit." field="Reason" required danger label="Reject" onNo={() => setAsk(null)} onYes={r => { const d = docs.find(x => x.id === ask.slice(4)); A.adm.verifyDoc({ owner: 'app:' + a.ref, id: d.id, status: 'rejected', reason: r, label: d.name }); setAsk(null); }} />}
  </Drawer>);
}

function ContestPanel({ c }) {
  const [t, setT] = React.useState('');
  const rec = c.tSupplies ? new Date(c.tSupplies).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'not recorded', ruled = c.suppliesContest.ruled;
  const go = o => { let at; if (o === 'customer') { const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim()); if (!m) return toast('Enter the time as HH:MM on the day the items arrived.', 'error'); const d = new Date(c.tSupplies || Date.now()); d.setHours(+m[1], +m[2], 0, 0); at = d.getTime(); } const r = A.resolveContest(c.id, o, at); if (r && r.error) toast(r.error, 'error'); };
  return <div className="av-note gold" data-testid="contest-panel"><b>Arrival time is disputed</b><br />Chef recorded: {rec}. Customer says: "{c.suppliesContest.text}".{ruled ? <><br /><b>Ruled: {ruled === 'customer' ? "customer's time accepted" : "chef's time stands"}.</b></> : <div className="row" style={{ gap: 8, marginTop: 8 }}><input className="av-input" placeholder="Customer's time HH:MM" value={t} onChange={e => setT(e.target.value)} aria-label="Arrival time to accept" data-testid="contest-time" style={{ width: 150 }} /><button type="button" className="av-btn" data-testid="contest-customer" onClick={() => go('customer')}>Accept customer's time</button><button type="button" className="av-btn" data-testid="contest-chef" onClick={() => go('chef')}>Keep chef's time</button></div>}</div>;
}
