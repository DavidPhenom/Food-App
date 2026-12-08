import React, { useState, useEffect } from 'react';
import { useStore, A, restOf } from '../store';
import { Page, Pill, Chip, Seg, Field, Empty, Banner, toast, useNav } from '../core/ui';
import * as SC from '../data/sched';
import * as DN from '../data/dine';
import * as OP from '../data/opsrec';

const TONE = { request: 'info', declined: '', booked: 'warn', seated: 'ok', cancelled: '', noshow: 'danger' }, LBL = { request: 'Waiting for the restaurant', declined: 'Declined', booked: 'Booked', seated: 'Seated', cancelled: 'Cancelled', noshow: 'Missed' };
/* Reserve seats with no food order. To order food for your arrival, use Dine in at checkout. */
export function Reserve() {
  const nav = useNav(), s = useStore(), rid = nav.params.id || s.ui.rest, r = restOf(rid), cfg = A.dine.cfg(rid), [party, setParty] = useState(2), [at, setAt] = useState(null), [day, setDay] = useState(''), [busy, setBusy] = useState(false), [bch, setBch] = useState(''), [wpay, setWpay] = useState(false), [note, setNote] = useState(''), grp = DN.isGroup(cfg, party);
  const bsel = bch || (DN.branchesOf(cfg)[0] || ''), sl = A.dine.slots(rid, grp ? 1 : party, undefined, bsel).slots, days = [...new Set(sl.map(x => SC.dayLabel(x.at, Date.now())))], d = day || days[0], hit = sl.filter(x => SC.dayLabel(x.at, Date.now()) === d);
  const go = async () => { if (!at) return toast('Choose a time', 'error'); if (grp) { setBusy(true); const q = await A.dine.request({ rest: rid, party, at, note }); setBusy(false); if (q.error) return toast(q.error, 'error'); toast('Request sent. The restaurant will answer in the app.'); nav.replace('tables'); return; } setBusy(true); const x = await A.dine.book({ rest: rid, party, at, branch: bsel, ...(wpay && DN.depositFor(cfg, party) ? { payWith: 'wallet' } : {}) }); setBusy(false); if (x.error) return toast(x.error, 'error'); toast('Table booked'); nav.replace('tables'); };
  return (
    <Page title="Reserve a table" sub={r && r.name} back footer={<button type="button" className="btn pri" disabled={busy || !cfg.on} onClick={go}>{busy ? 'Sending…' : grp ? (at ? `Send request for ${party} · ${SC.hhmm(at)}` : 'Send request') : at ? `Book ${party} seat${party > 1 ? 's' : ''} · ${SC.hhmm(at)}` : 'Book'}</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        {!cfg.on ? <Banner kind="warn">{r ? r.short : 'This restaurant'} does not take table bookings.</Banner> : <>
          {DN.branchesOf(cfg).length > 1 && <Field label="Which branch"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{DN.branchesOf(cfg).map(b => <Chip key={b} on={bsel === b} onClick={() => { setBch(b); setAt(null); }}>{(OP.branchesOf(s, rid).find(x => x.id === b) || {}).name || (b ? b : 'Main')}</Chip>)}</div></Field>}
          {cfg.deposit > 0 && !grp && <Banner kind="warn">A deposit of <b>₦{DN.depositFor(cfg, party).toLocaleString('en-NG')}</b> (₦{cfg.deposit.toLocaleString('en-NG')} a guest) is held by FoodVerse. It is returned if you cancel at least {DN.DEPOSIT_REFUND_HOURS} hours ahead and counts towards your bill when you are seated. If you cancel later or do not come, the restaurant keeps it.</Banner>}
          {cfg.deposit > 0 && !grp && !s.session.guest && <label className="row" style={{ gap: 8, alignItems: 'center' }}><input type="checkbox" data-testid="dep-wallet" disabled={((s.wallet || {}).balance || 0) < DN.depositFor(cfg, party)} checked={wpay && ((s.wallet || {}).balance || 0) >= DN.depositFor(cfg, party)} onChange={e => setWpay(e.target.checked)} /><span className="sm">Pay the deposit from my wallet (balance ₦{((s.wallet || {}).balance || 0).toLocaleString('en-NG')}). {((s.wallet || {}).balance || 0) < DN.depositFor(cfg, party) ? ' Not enough in your wallet: add money in Profile, Wallet.' : ' It goes back to the wallet if returned.'}</span></label>}
          {grp && <Banner kind="info"><b>Groups of {cfg.maxParty + 1} or more are confirmed by the restaurant.</b> Pick the time you would like and send a request. No seats are held and no deposit is taken until they say yes. You will see their answer under My table bookings.</Banner>}
          {grp && <Field label="Anything the restaurant should know (optional)"><textarea className="input" rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} aria-label="Note to the restaurant" /></Field>}
          <Banner kind="info">Seats are held until {cfg.hold} minutes after your time. Want food ready when you sit down? Add dishes to your cart and choose Dine in at checkout.</Banner>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}><b>Guests</b><button type="button" className="iconbtn" aria-label="Fewer guests" onClick={() => { setParty(Math.max(1, party - 1)); setAt(null); }}>−</button><b className="num" data-testid="party">{party}</b><button type="button" className="iconbtn" aria-label="More guests" onClick={() => { setParty(Math.min(Math.max(cfg.maxParty, cfg.maxGroup || 0), party + 1)); setAt(null); }}>+</button><span className="xs muted">up to {cfg.maxParty}</span></div>
          {days.length === 0 ? <div className="sm muted" role="status">No seats for {party} in the next 3 days.</div> : <Field label="When"><div className="col" style={{ gap: 8 }}><Seg options={days.map(x => ({ v: x, label: x }))} value={d} onChange={v => { setDay(v); setAt(null); }} /><div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="Arrival time">{hit.map(x => <Chip key={x.at} on={at === x.at} onClick={() => setAt(x.at)} icon={false}>{SC.hhmm(x.at)}</Chip>)}</div></div></Field>}
        </>}
      </div>
    </Page>
  );
}
/* Customer's own bookings, with the code to show when they arrive. */
export function MyTables() {
  const nav = useNav(), s = useStore(), now = Date.now(); useEffect(() => { A.dine.refresh('customer'); }, []);
  const list = A.dine.mine().filter(b => b.status === 'booked' || b.status === 'seated' || now - b.at < 7 * 864e5);
  return (
    <Page title="My table bookings" back>
      <div className="pad col" style={{ gap: 10 }}>
        {!list.length ? <Empty icon="utensils" title="No table bookings" text="Open a restaurant and choose Reserve a table." /> : list.map(b => (
          <div key={b.id} className="card col" style={{ padding: 14, gap: 6 }} data-testid="my-table">
            <div className="row" style={{ justifyContent: 'space-between' }}><b>{(restOf(b.rest) || {}).name || b.rest}</b><Pill kind={TONE[b.status]}>{LBL[b.status]}</Pill></div>
            <div className="sm">{b.party} seat{b.party > 1 ? 's' : ''}{b.table ? ' · ' + (b.tableName || b.table) : ''} · {SC.whenText(b.at, now)}{b.orderId ? ' · food ordered' : ''}</div>
            {b.deposit && <div className="xs muted" data-testid="my-deposit">Deposit ₦{b.deposit.amount.toLocaleString('en-NG')}{b.deposit.paid === 'wallet' ? ' (paid from your wallet)' : ''}: {({ held: DN.refundable(b, now) ? 'held, returned if you cancel now' : 'held, no longer returned if you cancel', refunded: b.deposit.paid === 'wallet' ? 'returned to your wallet' : 'returned to you', kept: 'kept by the restaurant', applied: b.orderId && b.deposit.paid === 'wallet' ? 'returned to your wallet (your food order was paid in full)' : 'counted towards your bill' })[b.deposit.state]}</div>}
            {b.status === 'declined' && b.reason && <div className="xs" data-testid="decline-reason">The restaurant said: {b.reason}</div>}
            {b.status === 'request' && <div className="row between"><div className="xs muted">No seats are held yet. The restaurant will answer in the app.</div><button type="button" className="btn sm" onClick={() => A.dine.cancel(b.id)}>Withdraw</button></div>}
            {b.status === 'booked' && <><div className="xs muted">Show this code when you arrive</div><b className="num" style={{ fontSize: 26, letterSpacing: 5 }} data-testid="seat-code">{b.pin}</b>
              {b.orderId ? <button type="button" className="btn sm" onClick={() => nav.go('tracking', { order: b.orderId })}>See my food order</button> : <button type="button" className="btn sm" onClick={async () => { const r = await A.dine.cancel(b.id); if (r && r.error) toast(r.error, 'error'); else toast('Booking cancelled'); }}>Cancel booking</button>}</>}
          </div>))}
      </div>
    </Page>
  );
}
