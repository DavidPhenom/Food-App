import React, { useState } from 'react';
import { A } from '../store';
import { Banner, Ic, toast } from '../core/ui';
import * as C from '../engine/contract';
import { fmtTime } from '../core/format';

/* When the customer supplies the ingredients: when they are needed, whether they arrived, and whose any delay is. */
export function SuppliesCard({ b, role }) {
  const l = C.lateOf(b, Date.now()), [say, setSay] = useState(''), [open, setOpen] = useState(false), [wd, setWd] = useState(''), [wt, setWt] = useState('12:00'), cd = C.custDelay(b, Date.now()), rs = b.resched;
  if (!l.custSupplies || ['requested', 'countered', 'completed', 'cancelled', 'declined', 'expired'].includes(b.status)) return null;
  const by = fmtTime(new Date(l.dueBy).toTimeString().slice(0, 5)), txt = C.lateText(l, Date.now()), overdue = l.waiting && Date.now() > l.dueBy;
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="supplies-card">
      <div className="row" style={{ gap: 8 }}><Ic n="bag" s={20} /><b style={{ fontSize: 16 }}>Ingredients supplied by the customer</b></div>
      {l.received
        ? <div className="sm" data-testid="supplies-received" style={{ color: 'var(--ok)' }}>Arrived {new Date(l.received).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</div>
        : <div className="sm">{role === 'customer' ? 'Get the ingredients to your chef' : 'Needed from the customer'} by <b>{by}</b> so there is time to cook for the promised {fmtTime(b.time)}.</div>}
      {txt && <Banner kind={overdue || l.custMin > 0 ? 'gold' : 'info'} icon="clock"><span data-testid="late-note">{txt}</span></Banner>}
      {!l.received && role === 'chef' && <button type="button" className="btn sec" data-testid="items-received" onClick={() => { const r = A.itemsReceived(b.id); if (r && r.error) toast(r.error, 'error'); else toast('Recorded. Delay before this is the customer\'s.'); }}>The ingredients have arrived</button>}
      {l.received && b.suppliesContest && <div className="sm" data-testid="supplies-contested" style={{ color: 'var(--warn, #B4440E)' }}>Customer says: "{b.suppliesContest.text}". An admin will see this if there is a dispute.</div>}
      {l.received && role === 'customer' && !b.suppliesContest && (open
        ? <div className="col" style={{ gap: 8 }}><div className="input"><input value={say} onChange={e => setSay(e.target.value)} placeholder="e.g. I handed them over at 10:30" aria-label="When you handed the items over" data-testid="contest-text" /></div><button type="button" className="btn sec" data-testid="contest-send" onClick={() => { const r = A.itemsContest(b.id, say); if (r && r.error) toast(r.error, 'error'); else toast('Recorded.'); }}>Send</button></div>
        : <button type="button" className="btn ghost" data-testid="contest-open" onClick={() => setOpen(true)}>This time is wrong</button>)}
      {cd.lost && (!rs || rs.state !== 'proposed') && <Banner kind="gold" icon="clock"><span data-testid="window-needed">The ingredients came {cd.custMin} minutes late. {role === 'chef' ? 'Your time slot may have run into another job: offer a new cooking window. You are not blamed for the delay.' : 'The chef may offer a new cooking window.'} If no new window is agreed, the chef keeps {cd.rule.noDealPct}% of their fee, FoodVerse keeps its platform fee, and the rest comes back to you.</span></Banner>}
      {cd.lost && role === 'chef' && (!rs || rs.state !== 'proposed') && <div className="col" style={{ gap: 8 }} data-testid="window-form">
        <div className="row" style={{ gap: 8 }}><div className="input grow"><input type="date" value={wd} onChange={e => setWd(e.target.value)} aria-label="New cooking date" data-testid="window-date" /></div><div className="input" style={{ width: 120 }}><input type="time" value={wt} onChange={e => setWt(e.target.value)} aria-label="New cooking time" data-testid="window-time" /></div></div>
        <button type="button" className="btn sec" data-testid="window-offer" onClick={() => { const r = A.proposeWindow(b.id, wd, wt); if (r && r.error) toast(r.error, 'error'); else toast('Offered. The customer has ' + cd.rule.answerHrs + ' hours to answer.'); }}>Offer this window</button>
        <button type="button" className="btn ghost" data-testid="window-none" onClick={() => { const r = A.noWindow(b.id); if (r && r.error) toast(r.error, 'error'); }}>I have no free window</button></div>}
      {rs && rs.state === 'proposed' && <div className="col" style={{ gap: 8 }} data-testid="window-proposed"><Banner kind="info" icon="clock">New cooking time offered: <b>{rs.date} at {fmtTime(rs.time)}</b>. {role === 'customer' ? `Answer within ${cd.rule.answerHrs} hours.` : 'Waiting for the customer.'}</Banner>
        {role === 'customer' && <div className="row" style={{ gap: 8 }}><button type="button" className="btn grow" data-testid="window-accept" onClick={() => A.answerWindow(b.id, true)}>Accept new time</button><button type="button" className="btn ghost grow" data-testid="window-decline" onClick={() => { const r = A.answerWindow(b.id, false); if (r && r.error) toast(r.error, 'error'); }}>Decline</button></div>}</div>}
      {rs && rs.state === 'agreed' && <div className="sm" data-testid="window-agreed" style={{ color: 'var(--ok)' }}>New cooking time agreed: {b.date} at {fmtTime(b.time)}. The chef is not blamed for the earlier delay.</div>}
      <div className="xs muted">The chef is judged on time only after the ingredients arrive, plus 15 minutes of grace.</div>
    </div>
  );
}
