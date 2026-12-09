import crypto from 'node:crypto';
import { HttpError } from './util.mjs';

/* Payment providers share one small interface so the escrow code never talks to a bank API directly:
     initialize({ reference, amount, email, callbackUrl }) -> { reference, url, paid }
     verify(reference)                                    -> { paid, amount }
     payout({ reference, amount, to })                    -> { status: 'success' | 'pending' | 'failed', ref }
     refund({ reference, charge, amount })                -> { status, ref }
     verifyWebhook(rawBody, signature)                    -> boolean
   Amounts are whole naira everywhere in the server; the Paystack adapter converts to kobo at the edge. */

export function mockProvider() {
  const charges = new Map();
  return {
    name: 'mock',
    async initialize({ reference, amount }) { charges.set(reference, amount); return { reference, url: null, paid: true }; },
    async verify(reference) { return { paid: charges.has(reference), amount: charges.get(reference) || 0 }; },
    /* Test mode only: no bank is asked. An account ending 0000 gets a different name so the mismatch path can be tried. Labelled simulated everywhere it shows. */
    async resolveAccount({ accountNumber, expectName }) { return { accountName: /0000$/.test(accountNumber) ? 'UNKNOWN ACCOUNT HOLDER' : String(expectName || 'TEST ACCOUNT').toUpperCase(), simulated: true }; },
    async payout({ reference }) { return { status: 'success', ref: reference }; },
    async refund({ reference }) { return { status: 'success', ref: reference }; },
    verifyWebhook() { return false; },
  };
}

/* Paystack (https://paystack.com/docs/api). Needs PAYSTACK_SECRET_KEY. Not exercised against the live API in this
   repository's tests (no keys here): the tests drive it through an injected fetch that mimics Paystack's responses.
   Before going live, run it against Paystack's test mode with your own keys. */
export function paystackProvider({ secret, fetchImpl = fetch, base = 'https://api.paystack.co' }) {
  if (!secret) throw new Error('PAYSTACK_SECRET_KEY is required for the paystack provider');
  const call = async (method, path, body) => {
    const res = await fetchImpl(base + path, { method, headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.status === false) throw new HttpError(502, 'Payment provider: ' + (j.message || res.status));
    return j.data;
  };
  const kobo = n => Math.round(n * 100);
  return {
    name: 'paystack',
    /* Cheap authenticated call: proves the key works and says whether it is a test or live key. */
    async ping() { await call('GET', '/balance'); return { ok: true, mode: /^sk_live_/.test(secret) ? 'live' : 'test' }; },
    async initialize({ reference, amount, email, callbackUrl }) {
      const d = await call('POST', '/transaction/initialize', { email, amount: kobo(amount), reference, currency: 'NGN', callback_url: callbackUrl });
      return { reference, url: d.authorization_url, paid: false };
    },
    /* Asks the bank, through Paystack, whose account this is. */
    async resolveAccount({ accountNumber, bankCode }) { const d = await call('GET', '/bank/resolve?account_number=' + encodeURIComponent(accountNumber) + '&bank_code=' + encodeURIComponent(bankCode)); return { accountName: String(d.account_name || ''), simulated: false }; },
    async verify(reference) { const d = await call('GET', '/transaction/verify/' + encodeURIComponent(reference)); return { paid: d.status === 'success', amount: d.amount / 100 }; },
    async payout({ reference, amount, to }) {
      if (!to || !to.accountNumber || !to.bankCode) throw new HttpError(422, 'The provider has no payout bank details yet.');
      const rec = to.recipientCode ? { recipient_code: to.recipientCode } : await call('POST', '/transferrecipient', { type: 'nuban', name: to.name, account_number: to.accountNumber, bank_code: to.bankCode, currency: 'NGN' });
      const t = await call('POST', '/transfer', { source: 'balance', amount: kobo(amount), recipient: rec.recipient_code, reference, reason: 'FoodVerse payout' });
      return { status: t.status === 'success' ? 'success' : 'pending', ref: t.transfer_code || reference, recipientCode: rec.recipient_code };
    },
    async refund({ charge, amount }) { const d = await call('POST', '/refund', { transaction: charge, amount: kobo(amount) }); return { status: d.status === 'processed' ? 'success' : 'pending', ref: String(d.id || charge) }; },
    verifyWebhook(rawBody, signature) { const h = crypto.createHmac('sha512', secret).update(rawBody).digest('hex'); const a = Buffer.from(h), b = Buffer.from(String(signature || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); },
  };
}
