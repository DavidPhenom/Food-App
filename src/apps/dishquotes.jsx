import React, { useState } from 'react';
import * as C from '../engine/contract';
import { A, useStore, chefOf } from '../store';
import { naira, toast } from '../core/ui';

/* Dishes that are not on the chef's list: the guide price, and where the chef's answer stands.
   Chef: confirm the guide, enter their own price, or say they do not cook it. Customer: see the answer, accept a different price or remove the dish. */
export function DishQuotes({ b, role }) {
  const s = useStore(), chef = chefOf(s, b.chefId);
  const [price, setPrice] = useState({}), [busy, setBusy] = useState(false);
  if (!chef) return null;
  const dishes = (b.menu && b.menu.dishes) || [], rows = dishes.map(d => ({ d, q: C.quoteOf(chef, b, d) })).filter(r => r.q);
  const declined = Object.entries(b.dishQuotes || {}).filter(([, q]) => q.status === 'declined').map(([d]) => d);
  if (!rows.length && !declined.length) return null;
  const units = b.mode === 'online' ? b.portions : b.guests, plural = b.planId ? ' It applies to every day of this plan that has the dish.' : '';
  const run = async fn => { setBusy(true); const r = await fn(); setBusy(false); if (r && r.error) toast(r.error, 'error'); else if (r && r.pending) toast(r.pending, 'error'); return r; };
  const chefMode = role === 'chef', waiting = rows.filter(r => r.q.status === 'asked').length;
  return <div className="card col" style={{ padding: 14, gap: 10 }} data-testid="dish-quotes">
    <div><b className="sm">{chefMode ? 'New dishes to price' : 'Dishes not on the chef\'s list'}</b>
      <div className="xs muted">{chefMode ? `These are not on your list. Confirm the suggested price, enter your own, or say you do not cook it.${plural}` : `The price shown is a guide until the chef answers.${plural}`}</div></div>
    {rows.map(({ d, q }) => {
      const guide = q.guide != null ? q.guide : q.each, st = q.status;
      return <div key={d} className="col" style={{ gap: 6, paddingTop: 8, borderTop: '1px solid var(--line)' }} data-testid={'quote-' + d}>
        <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}><b className="sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{d}</b>
          <span className="xs" style={{ flex: 'none', fontWeight: 700, color: st === 'confirmed' ? 'var(--ok)' : st === 'proposed' ? 'var(--gold)' : 'var(--ink2)' }}>{st === 'asked' ? (chefMode ? 'Needs your price' : 'Waiting for the chef') : st === 'proposed' ? (chefMode ? 'Waiting for the customer' : 'Chef named a price') : 'Price confirmed'}</span></div>
        <div className="xs muted">{st === 'asked' ? `Suggested ${naira(guide)} per portion` : st === 'proposed' ? `Guide ${naira(guide)}, chef's price ${naira(q.each)} per portion` : `${naira(q.each)} per portion`}{units > 1 && st !== 'asked' ? ` · ${naira(q.each * (b.menu.qty && b.menu.qty[d] != null ? b.menu.qty[d] : units))} for this order` : ''}</div>
        {chefMode && st === 'asked' && <div className="col" style={{ gap: 8 }}>
          <button type="button" className="btn" disabled={busy} data-testid={'confirm-' + d} onClick={() => run(() => A.chefQuote(b.id, d, 'confirm'))}>Confirm {naira(guide)}</button>
          <div className="row" style={{ gap: 8 }}><input className="input grow" style={{ minWidth: 0 }} inputMode="numeric" aria-label={'Your price for ' + d} placeholder="Your price per portion (₦)" value={price[d] || ''} onChange={e => setPrice({ ...price, [d]: e.target.value.replace(/\D/g, '') })} /><button type="button" className="btn sec" style={{ width: 'auto' }} disabled={busy || !price[d]} data-testid={'price-' + d} onClick={() => run(() => A.chefQuote(b.id, d, 'price', +price[d]))}>Send price</button></div>
          <button type="button" className="chip-btn" style={{ alignSelf: 'flex-start' }} disabled={busy} data-testid={'decline-' + d} onClick={() => run(() => A.chefQuote(b.id, d, 'decline'))}>I do not cook this</button></div>}
        {!chefMode && st === 'proposed' && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" style={{ width: 'auto' }} disabled={busy} data-testid={'accept-' + d} onClick={() => run(async () => { const r = await A.customerQuote(b.id, d, true); if (r && r.ok) toast(r.delta > 0 ? `Accepted. ${naira(r.delta)} paid from your wallet.` : r.delta < 0 ? `Accepted. ${naira(-r.delta)} back to your wallet.` : 'Accepted.'); return r; })}>Accept {naira(q.each)}</button>
          <button type="button" className="btn sec" style={{ width: 'auto' }} disabled={busy} data-testid={'remove-' + d} onClick={() => run(async () => { const r = await A.customerQuote(b.id, d, false); if (r && r.ok) toast('Dish removed.'); return r; })}>Remove dish</button></div>}
      </div>; })}
    {declined.map(d => <div key={d} className="xs" style={{ paddingTop: 8, borderTop: '1px solid var(--line)', color: 'var(--danger)' }}>{chefMode ? `You said you do not cook ${d}.` : `The chef does not cook ${d}. It was taken off and any difference went back to your wallet.`}</div>)}
    {chefMode && waiting > 0 && <div className="xs muted">You can accept the request once every new dish is answered.</div>}
  </div>;
}
