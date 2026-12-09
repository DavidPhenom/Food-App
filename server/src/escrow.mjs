import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
import { uid } from './util.mjs';
import { paidKey } from './contracts.mjs';

/* Escrow = a double-entry-style ledger plus an outbox.
   Every contract change that moves a bucket (held / paid / refunded / platform / courier) is turned into ledger
   entries in the same transaction as the contract update, so the two can never disagree. Calls to the payment
   provider (refunds, payouts) are never made inside that transaction: they are queued in the outbox and sent
   afterwards, with retries, and each carries an idempotent reference. */

const buckets = c => ({ held: c.escrow.held || 0, paid: c.escrow[paidKey(c)] || 0, refunded: c.escrow.refunded || 0, platform: c.escrow.platform || 0, courier: c.escrow.courier || 0 });
const none = { held: 0, paid: 0, refunded: 0, platform: 0, courier: 0 };

/* Record what changed between two versions of a contract. `before` may be null for a brand-new paid contract. */
export function post(db, before, after, now, why, opt = {}) {
  const a = before ? buckets(before) : none, b = buckets(after), id = after.id, out = [];
  const add = (type, amount, from, to, extra) => { if (amount > 0) { const e = { id: uid('L'), ts: now, contractId: id, type, amount, from, to, why, ...extra }; db.ledger.push(e); out.push(e); } };
  const payer = after.alias || 'customer';
  if (!before) add('deposit', b.held, payer, 'escrow');
  else if (b.held + b.paid + b.refunded + b.platform + b.courier > a.held + a.paid + a.refunded + a.platform + a.courier) add('topup', (b.held + b.paid + b.refunded + b.platform + b.courier) - (a.held + a.paid + a.refunded + a.platform + a.courier), payer, 'escrow');
  add('release', b.paid - a.paid, 'escrow', 'provider:' + after.providerId);
  add('fee', b.platform - a.platform, 'escrow', 'platform');
  add('courier', b.courier - a.courier, 'escrow', 'courier-network');
  const refund = b.refunded - a.refunded;
  if (refund > 0) { add('refund', refund, 'escrow', payer); if (!opt.walletRefund) db.outbox.push({ id: uid('O'), kind: 'refund', contractId: id, amount: refund, reference: id + ':refund:' + (after.ledger.length), charge: after.payment.reference, status: 'pending', attempts: 0, ts: now }); }
  return out;
}

/* Team jobs: the lead is paid the whole fee; helpers are then paid out of the lead's wallet by transfer entries. */
export function postTeam(db, before, after, now, why) {
  const paid = (after.team && after.team.paid) || []; if (!paid.length || (before && before.team && before.team.paid)) return [];
  const lead = after.providerId || after.chefId, out = [];
  for (const l of paid) if (l.amount > 0) { const e = { id: uid('L'), ts: now, contractId: after.id, type: 'transfer', amount: l.amount, from: 'provider:' + lead, to: 'provider:' + l.id, why: 'team:' + why }; db.ledger.push(e); out.push(e); }
  return out;
}

/* Money that belongs to a provider but has not been withdrawn yet. */
export function walletOf(db, providerId) {
  const earned = db.ledger.filter(e => (e.type === 'release' || e.type === 'transfer') && e.to === 'provider:' + providerId).reduce((t, e) => t + e.amount, 0);
  const out = db.ledger.filter(e => e.type === 'withdrawal' && e.from === 'provider:' + providerId && !['failed', 'rejected', 'reversed'].includes(e.status)).reduce((t, e) => t + e.amount, 0);
  const pay = db.ledger.filter(e => ['payroll', 'transfer'].includes(e.type) && e.from === 'provider:' + providerId).reduce((t, e) => t + e.amount, 0);
  return { earned, withdrawn: out, payroll: pay, available: earned - out - pay };
}

/* Reserve a withdrawal. The wallet is debited first (inside the transaction); the bank transfer is queued. */
export function withdraw(db, providerId, amount, bank, now, holdAbove = 0) {
  const w = walletOf(db, providerId);
  if (!Number.isInteger(amount) || amount < 1000) return { error: 'The minimum withdrawal is ₦1,000.' };
  if (amount > w.available) return { error: 'That is more than your available balance.' };
  /* A large payout waits for a second person: nothing is sent to the provider until an admin with payout rights approves it. */
  const held = holdAbove > 0 && amount >= holdAbove, id = uid('W'); db.ledger.push({ id, ts: now, type: 'withdrawal', amount, from: 'provider:' + providerId, to: 'bank', status: held ? 'approval_pending' : 'queued' });
  db.outbox.push({ id: uid('O'), kind: 'payout', ledgerId: id, providerId, amount, bank, reference: id, status: held ? 'held' : 'pending', attempts: 0, ts: now });
  return { id, held, available: w.available - amount };
}

/* Sends pending outbox items to the provider. Safe to call repeatedly: items are only marked done once the provider answers. */
export async function runOutbox(dbh, provider, now = Date.now(), maxAttempts = 5) {
  const todo = dbh.read().outbox.filter(o => o.status === 'pending' || o.status === 'retry').map(o => o.id), done = [];
  for (const id of todo) {
    const item = dbh.read().outbox.find(o => o.id === id); if (!item) continue;
    let res, err = null;
    try { res = item.kind === 'refund' ? await provider.refund({ reference: item.reference, charge: item.charge, amount: item.amount }) : await provider.payout({ reference: item.reference, amount: item.amount, to: item.bank }); } catch (e) { err = e; }
    await dbh.tx(d => {
      const o = d.outbox.find(x => x.id === id); o.attempts++;
      if (err) { o.status = o.attempts >= maxAttempts ? 'failed' : 'retry'; o.error = String(err.message || err).slice(0, 200); if (o.status === 'failed' && o.kind === 'payout') { const l = d.ledger.find(x => x.id === o.ledgerId); if (l) l.status = 'failed'; } }
      else { o.status = res.status === 'failed' ? 'failed' : 'done'; o.providerRef = res.ref; if (o.kind === 'payout') { const l = d.ledger.find(x => x.id === o.ledgerId); if (l) l.status = o.status === 'done' ? (res.status === 'success' ? 'paid' : 'processing') : 'failed'; } }
    });
    done.push(id);
  }
  return done.length;
}

/* Checks that must always hold. Returns a list of problems (empty = healthy). */
export function audit(db, integrityOf) {
  const problems = [];
  for (const c of db.contracts) {
    if (c.payment.status !== 'paid') continue;
    const i = integrityOf(c); if (!i.ok) problems.push({ contractId: c.id, chain: i.chainOk, fingerprint: i.fingerprintOk, balanced: i.escrowBalanced });
    const entries = db.ledger.filter(e => e.contractId === c.id), net = entries.reduce((t, e) => t + (['deposit', 'topup'].includes(e.type) ? kobo(e.amount) : ['release', 'fee', 'courier', 'refund'].includes(e.type) ? -kobo(e.amount) : 0), 0) / 100;
    if (!sameM(net, c.escrow.held)) problems.push({ contractId: c.id, ledgerNet: net, held: c.escrow.held, kind: 'ledger-vs-escrow' });
  }
  return problems;
}

/* ---- payout lifecycle -------------------------------------------------------------------------------------------
   queued -> processing -> pending (provider has it, final result not in yet) -> paid (provider said success) | failed | reversed.  A large one first waits as approval_pending,
   and can be rejected.  "paid" means the provider said so; "matched" (recon) means a bank or provider statement agrees. */
export const PAYOUT_STATES = ['approval_pending', 'queued', 'processing', 'pending', 'paid', 'failed', 'reversed', 'rejected'];
export function approvePayout(db, ledgerId, adminEmail, now) {
  const l = db.ledger.find(x => x.id === ledgerId && x.type === 'withdrawal'); if (!l) return { error: 'Payout not found.', code: 404 };
  if (l.status !== 'approval_pending') return { error: 'This payout is not waiting for approval.', code: 409 };
  const o = db.outbox.find(x => x.ledgerId === ledgerId); if (!o) return { error: 'The transfer instruction is missing.', code: 409 };
  l.status = 'queued'; l.approvedBy = adminEmail; l.approvedAt = now; o.status = 'pending'; return { ok: true };
}
export function rejectPayout(db, ledgerId, adminEmail, reason, now) {
  const l = db.ledger.find(x => x.id === ledgerId && x.type === 'withdrawal'); if (!l) return { error: 'Payout not found.', code: 404 };
  if (l.status !== 'approval_pending') return { error: 'Only a payout waiting for approval can be rejected.', code: 409 };
  l.status = 'rejected'; l.rejectedBy = adminEmail; l.rejectReason = reason; l.rejectedAt = now; const o = db.outbox.find(x => x.ledgerId === ledgerId); if (o) o.status = 'cancelled'; return { ok: true };
}
/* The provider tells us later what happened to a transfer. Order is not guaranteed, so a later state never goes backwards. */
const RANK = { queued: 1, processing: 2, pending: 2, paid: 3, failed: 3, reversed: 4 };
export function providerTransferEvent(db, reference, event, now) {
  const l = db.ledger.find(x => x.id === reference && x.type === 'withdrawal'); if (!l) return { ignored: true };
  const to = { 'transfer.pending': 'pending', 'transfer.success': 'paid', 'transfer.failed': 'failed', 'transfer.reversed': 'reversed' }[event]; if (!to) return { ignored: true };
  if ((RANK[l.status] || 0) > (RANK[to] || 0) || (l.status === 'paid' && to === 'failed')) return { ignored: true, kept: l.status };
  l.status = to; l.providerAt = now; return { ok: true, status: to };
}
/* Compare what we paid with what a statement shows. A difference stays visible; it is never written off. */
export function reconcilePayout(db, ledgerId, statement, adminEmail, now) {
  const l = db.ledger.find(x => x.id === ledgerId && x.type === 'withdrawal'); if (!l) return { error: 'Payout not found.', code: 404 };
  if (l.status !== 'paid') return { error: 'Only a payout the provider reports as paid can be matched to a statement.', code: 409 };
  const observed = r2(Number(statement.amount)); if (!Number.isFinite(observed) || observed < 0) return { error: 'Enter the amount on the statement.', code: 400 };
  const diff = subM(observed, l.amount); l.recon = { status: diff === 0 ? 'matched' : 'mismatch', expected: l.amount, observed, diff, statementRef: String(statement.ref || '').slice(0, 80), by: adminEmail, at: now };
  return { ok: true, recon: l.recon };
}
