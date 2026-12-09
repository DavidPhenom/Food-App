import React, { useState, useRef, useEffect } from 'react';
import { useAdmin, Badge, Btn, Card } from './ui';
import * as D from './data';

/* A rule-based helper. It reads the console's own data and answers common questions with links to the records.
   It is not an AI model: it understands the questions listed under "What I can answer" and nothing else. */
const money = n => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(n || 0).toFixed(2));
const has = (q, ...w) => w.some(x => q.includes(x));
const link = (type, id, label, sub) => ({ type, id, label, sub });
export function answer(s, raw) {
  const q = raw.toLowerCase().trim(); if (!q) return null;
  const qs = D.queues(s), tx = D.transactions(s), now = Date.now(), cons = D.contracts(s), me = s.session.email;
  if (has(q, 'help', 'what can you', 'what can i ask')) return { text: 'I answer from this console\'s live data. Try the questions below, or type an order, contract, transaction ID or a name to find it.', items: [] };
  if (has(q, 'dispute')) {
    const own = s.admin.owners, un = qs.disputes.filter(d => !own[d.id]), mine = qs.disputes.filter(d => (own[d.id] || {}).email === me), list = has(q, 'unassigned', 'unowned', 'no owner', 'nobody') ? un : has(q, 'mine', 'my ') ? mine : qs.disputes;
    return { text: `${list.length} open dispute${list.length === 1 ? '' : 's'}${has(q, 'unassigned', 'unowned', 'no owner', 'nobody') ? ' with no owner' : ''}. ${money(qs.disputes.reduce((t, d) => t + d.escrow.held, 0))} is frozen in total.`, items: list.sort((a, b) => a.openedAt - b.openedAt).map(d => link('contract', d.id, d.id + ' · ' + d.dispute.reason, `${D.providerName(s, d)} · open ${D.age(d.openedAt)} · ${money(d.escrow.held)} frozen · ${(own[d.id] || {}).name || 'unassigned'}`)) };
  }
  if (has(q, 'chargeback')) { const cb = s.admin.chargebacks || []; const open = cb.filter(c => c.state === 'open'); return { text: `${open.length} open chargeback${open.length === 1 ? '' : 's'}, ${cb.filter(c => c.state === 'lost').length} lost (unrecovered ${money(cb.reduce((t, c) => t + (c.loss || 0), 0))}).`, items: cb.map(c => link(c.kind === 'order' ? 'order' : 'contract', c.ref, `${c.id} · ${c.state}`, `${money(c.amount)} · ${c.reason}`)) }; }
  if (has(q, 'approval', 'waiting', 'need me', 'pending', 'to do', 'attention')) {
    const ap = (s.admin.approvals || []).filter(a => a.status === 'pending' && a.by !== me);
    return { text: `${qs.apps.length} application${qs.apps.length === 1 ? '' : 's'}, ${qs.docs.filter(d => d.status !== 'rejected').length} document${qs.docs.length === 1 ? '' : 's'} to check, ${qs.big.length} high-value contract${qs.big.length === 1 ? '' : 's'}, ${qs.payouts.length} payout${qs.payouts.length === 1 ? '' : 's'} processing and ${ap.length} two-person request${ap.length === 1 ? '' : 's'} waiting on you.`, items: [...qs.apps.map(a => link('app', a.ref, a.business || a.name, 'Application · ' + a.status)), ...qs.big.map(c => link('contract', c.id, c.id, `High value ${money(c.price.total)}`))] };
  }
  if (has(q, 'partner', 'supplier', 'creator', 'franchise', 'influencer')) { const L = (s.partners || { list: [] }).list, pend = L.filter(p => p.status === 'pending'), owed = L.reduce((t, p) => t + (['creator', 'franchise'].includes(p.type) && p.status === 'active' ? D.partnerMoney(s, p).due : 0), 0); return { text: `${L.filter(p => p.status === 'active').length} active partners, ${pend.length} waiting for review, ${money(owed)} owed to creators and franchises.`, items: (has(q, 'pending', 'waiting', 'review') ? pend : L).map(p => link('partner', p.id, p.name, `${p.type} · ${p.status}`)) }; }
  if (has(q, 'suspend')) { const sp = Object.entries(s.admin.suspended).filter(([k]) => !k.startsWith('acct:')); return { text: sp.length ? `${sp.length} suspended: ${sp.map(([, v]) => v.label).join(', ')}.` : 'Nobody is suspended.', items: D.parties(s).filter(p => p.suspended).map(p => link('party', p.id, p.name, 'Suspended' + (p.susp ? ' · ' + p.susp.reason : ''))) }; }
  if (has(q, 'appeal')) { const o = (s.admin.appeals || []).filter(a => a.status === 'open'); return { text: `${o.length} open appeal${o.length === 1 ? '' : 's'}. Review them under Governance.`, items: [] }; }
  if (has(q, 'incident', 'food safety', 'food-safety')) { const o = (s.admin.incidents || []).filter(a => a.status !== 'closed'); return { text: `${o.length} open food-safety incident${o.length === 1 ? '' : 's'}.`, items: o.map(i => link('contract', i.ref || '', `${i.id} · ${i.kind}`, i.text)).filter(i => i.id) }; }
  if (has(q, 'held', 'escrow')) { const h = tx.filter(t => t.kind === 'hold'); return { text: `${money(h.reduce((t, x) => t + x.amount, 0))} is held in escrow across ${h.length} item${h.length === 1 ? '' : 's'}; ${money(h.filter(x => x.status === 'frozen').reduce((t, x) => t + x.amount, 0))} of it is frozen by disputes.`, items: h.slice(0, 8).map(t => link('tx', t.id, t.ref, `${t.label} · ${money(t.amount)}`)) }; }
  if (has(q, 'refund')) { const r = tx.filter(t => t.kind === 'refund'), day = r.filter(t => now - t.ts < 864e5); return { text: `${money(r.reduce((t, x) => t + x.amount, 0))} refunded in total; ${money(day.reduce((t, x) => t + x.amount, 0))} in the last 24 hours.`, items: r.slice(0, 8).map(t => link('tx', t.id, t.ref, `${t.label} · ${money(t.amount)}`)) }; }
  if (has(q, 'revenue', 'fees', 'earn', 'income', 'gmv', 'volume', 'sales')) { const d = has(q, 'week', '7') ? 7 : has(q, 'today') ? 1 : has(q, 'quarter', '90') ? 90 : 30, r = D.report(s, d); return { text: `Last ${d} day${d === 1 ? '' : 's'}: ${money(r.gmv)} gross volume, ${money(r.fees)} platform fees, ${money(r.refunds)} refunded.`, items: [] }; }
  if (has(q, 'payout', 'withdraw')) { return { text: `${qs.payouts.length} payout${qs.payouts.length === 1 ? '' : 's'} processing, ${Object.keys(s.admin.payoutHold).length} account${Object.keys(s.admin.payoutHold).length === 1 ? '' : 's'} on payout hold.`, items: [] }; }
  if (has(q, 'high value', 'big', 'large')) return { text: `${qs.big.length} contract${qs.big.length === 1 ? '' : 's'} at or above ${money(s.admin.cfg.reviewAbove)} still need a review.`, items: qs.big.map(c => link('contract', c.id, c.id, money(c.price.total))) };
  if (has(q, 'expir', 'document', 'verif')) return { text: `${qs.docs.length} document${qs.docs.length === 1 ? '' : 's'} need action.`, items: qs.docs.map(d => link('party', d.key, d.subject, `${d.name || d.docId} · ${d.status}`)) };
  if (has(q, 'how many') && has(q, 'order')) return { text: `${s.orders.filter(o => o.kind !== 'chef').length} food orders, ${cons.length} chef and catering contracts in total.`, items: [] };
  const hits = D.search(s, raw);
  if (hits.length) return { text: `${hits.length} match${hits.length === 1 ? '' : 'es'} for "${raw}".`, items: hits.slice(0, 8).map(h => link(h.type, h.id, h.title, h.sub)) };
  return { text: 'I did not understand that. I am a rule-based helper, not an AI model. Try one of the questions below.', items: [] };
}
const SUGGEST = ['Which disputes have no owner?', 'What is waiting for me?', 'How much is held in escrow?', 'Who is suspended?', 'Open chargebacks', 'Revenue this week', 'Refunds today', 'Any high value contracts?'];
export function Assistant() {
  const { s, open } = useAdmin(), [q, setQ] = useState(''), [log, setLog] = useState([]), end = useRef(null);
  const ask = t => { const v = (t ?? q).trim(); if (!v) return; setLog(l => [...l, { me: v }, { bot: answer(s, v) }]); setQ(''); };
  useEffect(() => { end.current && end.current.scrollIntoView && end.current.scrollIntoView({ block: 'nearest' }); }, [log]);
  return (<div className="av-stack"><Card title="Ask the console" sub="A rule-based helper that reads live data. It is not an AI model, and it never changes anything: it only finds and links." right={<Badge kind="blue">Read only</Badge>}>
    <details className="av-explain"><summary>What does "rule-based helper" mean?</summary><p>It is not an AI model and it does not guess. It looks for key words in your question (for example "dispute", "escrow", "suspended" or an ID), runs a fixed, pre-written search over the console's own live data, and shows what it finds with links. Because the rules are fixed, the same question always gets the same kind of answer, it cannot make things up, and it can never change anything. The trade-off: it only understands the questions in the suggestions and close wording of them. If it says it did not understand, rephrase with a key word or paste an ID.</p></details>
    <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>{SUGGEST.map(x => <Btn key={x} sm onClick={() => ask(x)}>{x}</Btn>)}</div>
    <div role="log" aria-live="polite" style={{ maxHeight: 420, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!log.length && <p className="av-hint">Ask about disputes, approvals, money, suspensions, chargebacks or type any name or ID.</p>}
      {log.map((m, i) => m.me ? <div key={i} style={{ alignSelf: 'flex-end', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 12, maxWidth: '85%' }}>{m.me}</div>
        : <div key={i} className="av-card" style={{ padding: 12 }}><div>{m.bot.text}</div>{m.bot.items.length > 0 && <ul className="av-list tight" style={{ marginTop: 8 }}>{m.bot.items.map((it, j) => <li key={j}><button type="button" onClick={() => open(it.type, it.id)}><span className="grow"><b>{it.label}</b><em>{it.sub}</em></span></button></li>)}</ul>}</div>)}
      <div ref={end} /></div>
    <form className="row" style={{ gap: 8, marginTop: 12 }} onSubmit={e => { e.preventDefault(); ask(); }}><input className="av-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Ask a question or type an ID" aria-label="Ask the assistant" /><Btn kind="pri" type="submit" disabled={!q.trim()}>Ask</Btn></form>
  </Card></div>);
}
