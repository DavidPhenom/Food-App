import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
import { uid, bad, conflict } from './util.mjs';
/* Customer wallet: money the customer has put into FoodVerse and can spend on food. Every movement is a row in the
   wallet history and a row in the ledger, so the balance can always be rebuilt from the history. */
export const DEFAULT_PICKUP_CREDIT = 1800;
export const walletOf = (d, sub) => { d.wallets = d.wallets || {}; return (d.wallets[sub] = d.wallets[sub] || { balance: 0, tx: [] }); };
const row = (d, sub, kind, amount, ref, why, now) => { const w = walletOf(d, sub); w.balance = addM(w.balance, amount); w.tx.unshift({ id: uid('WT'), ts: now, kind, amount, balance: w.balance, ref: ref || null, why }); if (w.tx.length > 300) w.tx.length = 300;
  d.ledger.push({ id: uid('L'), ts: now, contractId: ref || null, type: 'wallet_' + kind, amount: Math.abs(amount), from: amount < 0 ? 'wallet:' + sub : (kind === 'pickup_credit' ? 'platform' : kind === 'refund' ? 'escrow' : 'customer'), to: amount < 0 ? 'escrow' : 'wallet:' + sub, why }); return w; };
export const credit = (d, sub, kind, amount, ref, why, now) => { if (!(amount > 0)) return null; return row(d, sub, kind, amount, ref, why, now); };
export const debit = (d, sub, amount, ref, why, now) => { const w = walletOf(d, sub); if (w.frozen) throw conflict('This wallet is frozen. Contact support.'); if (!(amount > 0)) throw bad('Nothing to pay.'); if (ltM(w.balance, amount)) throw conflict('Your wallet has ₦' + w.balance.toLocaleString('en-NG') + ', this needs ₦' + amount.toLocaleString('en-NG') + '. Add money first.'); return row(d, sub, 'spend', -amount, ref, why, now); };
export const pickupCreditOf = d => (d.config && d.config.pickupCredit != null ? d.config.pickupCredit : DEFAULT_PICKUP_CREDIT);
/* The balance must equal the sum of the history, and never go below zero. */
export const check = d => Object.entries(d.wallets || {}).filter(([, w]) => w.balance < 0 || (w.tx.length < 300 && w.tx.reduce((t, x) => t + kobo(x.amount), 0) !== kobo(w.balance))).map(([sub, w]) => ({ sub, balance: w.balance }));

/* Holding customer money has rules. The limits are set by FoodVerse (blank means no limit: the legal figures depend on the licence and are not guessed here),
   a customer must accept the wallet terms before adding money, and an admin can freeze a wallet with a reason. Nothing here replaces the licence itself. */
export const limitsOf = d => (d.config && d.config.walletLimits) || {};
export const frozen = (d, sub) => !!(walletOf(d, sub).frozen);
export const acceptTerms = (d, sub, now) => { const w = walletOf(d, sub); w.termsAt = w.termsAt || now; return w; };
export function checkTopup(d, sub, amount, now) {
  const w = walletOf(d, sub), L = limitsOf(d);
  if (w.frozen) throw conflict('This wallet is frozen. ' + (w.frozen.why ? 'Reason: ' + w.frozen.why + '. ' : '') + 'Contact support.');
  if (!w.termsAt) throw conflict('Please read and accept the wallet terms before adding money.');
  if (L.maxTopup && amount > L.maxTopup) throw conflict('One top-up can be at most ₦' + L.maxTopup.toLocaleString('en-NG') + '.');
  if (L.maxBalance && w.balance + amount > L.maxBalance) throw conflict('A wallet can hold at most ₦' + L.maxBalance.toLocaleString('en-NG') + '. You can add up to ₦' + Math.max(0, L.maxBalance - w.balance).toLocaleString('en-NG') + ' now.');
  if (L.dailyTopup) { const day = w.tx.filter(x => x.kind === 'topup' && now - x.ts < 864e5).reduce((a, x) => a + x.amount, 0); if (day + amount > L.dailyTopup) throw conflict('Top-ups are limited to ₦' + L.dailyTopup.toLocaleString('en-NG') + ' in 24 hours.'); }
}

/* A table deposit paid from the wallet is held at booking. When the booking ends, the money follows the deposit state:
   refunded goes back to the wallet; kept is recorded as owed to the restaurant; applied is recorded as taken off the bill. Settled once. */
export function settleDeposit(d, b, now) {
  const dp = b && b.deposit; if (!dp || dp.paid !== 'wallet' || dp.settled || dp.state === 'held') return;
  dp.settled = now;
  if (dp.state === 'refunded' || (dp.state === 'applied' && b.orderId)) credit(d, b.custId, 'refund', dp.amount, b.id, dp.state === 'applied' ? 'Table deposit returned (your food order was paid in full)' : 'Table deposit returned', now);
  else { /* kept or applied: the restaurant earns it, less the same food commission as an order. It is then in the restaurant's withdrawable balance. */
    const pct = d.config && d.config.foodFeePct != null ? d.config.foodFeePct : 10, fee = r2(dp.amount * pct / 100), why = dp.state === 'kept' ? 'Table deposit kept (no-show or late cancel)' : 'Table deposit applied to the bill';
    d.ledger.push({ id: uid('L'), ts: now, contractId: b.id, type: 'release', amount: dp.amount - fee, from: 'escrow', to: 'provider:' + b.rest, why });
    if (fee) d.ledger.push({ id: uid('L'), ts: now, contractId: b.id, type: 'fee', amount: fee, from: 'escrow', to: 'platform', why: why + ' (commission)' });
    dp.paidOut = dp.amount - fee; }
}
