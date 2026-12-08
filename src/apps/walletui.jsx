import React, { useState } from 'react';
import RewardsCard from './rewards';
import { useStore, A } from '../store';
import { Page, Banner, Box, Section, Field, TextInput, Chip, Empty, useNav, toast, naira } from '../core/ui';
import { ago } from '../core/format';

export const TERMS = ['This wallet holds money you add so you can buy food on FoodVerse. It is not a bank account and earns no interest.', 'You can spend it on food, and refunds for orders you paid from it come back to it.', 'It cannot be withdrawn as cash or sent to someone else.', 'The courier-share credit you earn when you collect an order yourself is wallet credit, not cash.', 'FoodVerse may set limits on how much a wallet can hold or receive, and may freeze a wallet while it checks something. It will tell you why.'];
const KIND = { topup: 'Money added', spend: 'Paid for an order', refund: 'Refund', pickup_credit: 'Collected it yourself' };
const QUICK = [2000, 5000, 10000, 20000];

/* The customer's wallet: add money, see what is in it, see every movement. */
export function Wallet() {
  const s = useStore(), nav = useNav(), w = A.wallet.me(), [amt, setAmt] = useState('5000'), [busy, setBusy] = useState(false), [wait, setWait] = useState(null);
  const live = !!(w && w.server), credit = A.wallet.pickupCredit();
  const add = async () => { setBusy(true); const r = await A.wallet.topUp(amt); setBusy(false); if (r.error) return toast(r.error, 'error'); if (r.pending) { setWait(r.reference); return toast('Finish the payment in the new tab, then tap "I have paid".'); } toast(r.demo ? 'Added (demo: no real money moved)' : 'Added to your wallet'); };
  const check = async () => { setBusy(true); const r = await A.wallet.confirm(wait); setBusy(false); if (r.error) toast(r.error, 'error'); else { setWait(null); toast('Wallet updated'); } };
  if (s.session.guest) return <Page title="Wallet" back><Empty icon="wallet" title="Sign in to use a wallet" action="Create account" onAction={() => nav.go('profile')} /></Page>;
  return (
    <Page title="Wallet" back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card col" style={{ padding: 18, gap: 4 }} data-testid="wallet-balance"><span className="sm muted">Wallet balance</span><b className="num" style={{ fontSize: 30 }}>{naira(w.balance)}</b><span className="xs muted">Spend it on food at checkout. Money you add stays yours until you use it.</span></div>
        <Banner kind="info">Collect an order yourself and you get {naira(credit)} back in your wallet. That is the courier's share, which nobody is paid when you come to the restaurant.</Banner>
        <RewardsCard />
        {!live && <Banner kind="warn">Demo wallet: adding money here is simulated. With the live server on, a real payment provider takes the payment.</Banner>}
        {!w.termsAt && <div className="card col" style={{ padding: 14, gap: 8 }} data-testid="wallet-terms"><b>Wallet terms</b><ul className="sm" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.5 }}>{TERMS.map(t => <li key={t}>{t}</li>)}</ul><button type="button" className="btn sm" data-testid="accept-terms" onClick={async () => { const r = await A.wallet.acceptTerms(); if (r.error) toast(r.error, 'error'); }}>I have read and accept</button></div>}
        {w.frozen && <Banner kind="warn">This wallet is frozen while FoodVerse checks something. You cannot add or spend money. Contact support.</Banner>}
        {(() => { const L = A.wallet.limits(), bits = [L.maxBalance && 'holds at most ' + naira(L.maxBalance), L.maxTopup && 'one top-up up to ' + naira(L.maxTopup), L.dailyTopup && naira(L.dailyTopup) + ' in 24 hours'].filter(Boolean); return bits.length ? <div className="xs muted">Limits: a wallet {bits.join(', ')}.</div> : null; })()}
        <Box title="Add money" hint="Top up to pay for orders and bookings.">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{QUICK.map(v => <Chip key={v} on={String(v) === String(amt)} onClick={() => setAmt(String(v))} icon={false}>{naira(v)}</Chip>)}</div>
        <Field label="Amount (₦500 to ₦500,000)"><TextInput inputMode="numeric" value={amt} onChange={e => setAmt(e.target.value.replace(/\D/g, ''))} aria-label="Amount to add" /></Field>
        <button type="button" className="btn" disabled={busy} onClick={add}>{busy ? 'Please wait…' : 'Add ' + naira(Number(amt) || 0)}</button>
        {wait && <button type="button" className="btn ghost" disabled={busy} onClick={check}>I have paid</button>}
        </Box>
        <Box title="History" hint="Money you add, spend, get refunded or earn back." flush>
        {!w.tx.length ? <div className="sm muted" style={{ padding: 14 }}>Nothing yet. Money you add, spend, get refunded or earn back shows here.</div> :
          <div className="card col" style={{ padding: 0 }}>{w.tx.map((x, i) => <div key={x.id || i} className="row between" style={{ padding: '12px 14px', borderTop: i ? '1px solid var(--line)' : 0, gap: 10 }}><div className="col" style={{ gap: 2 }}><b className="sm">{KIND[x.kind] || x.kind}</b><span className="xs muted">{x.why || ''} · {ago(x.ts)}</span></div><div className="col" style={{ alignItems: 'flex-end', gap: 2 }}><b className="num" style={{ color: x.amount < 0 ? 'inherit' : 'var(--ok, #1a7f4b)' }}>{x.amount < 0 ? '-' : '+'}{naira(Math.abs(x.amount))}</b><span className="xs muted num">{naira(x.balance)}</span></div></div>)}</div>}
        </Box>
      </div>
    </Page>
  );
}
