# FoodVerse API (contracts and escrow)

A zero-dependency Node 20+ server that is the **authoritative** place for Hire-a-Chef and Catering contracts and for the escrow
ledger. It bundles the same engine the browser app uses (`../src/engine`), so pricing, clauses, hash chain and allergen checks
are identical, but here every transition checks *who* is asking and *what state* the contract is in.

```
npm i            # only esbuild, for the bundle
npm test         # builds dist/server.mjs and runs 9 integration tests (node:test)
FV_SECRET=<16+ random chars> FV_ADMIN_EMAIL=you@x.ng FV_ADMIN_PASSWORD=<8+ chars> npm start
```

Environment: `FV_SECRET` (required), `FV_DATA` (db folder, default `./data`), `PORT` (8787), `FV_CORS` (allowed origin),
`PAYSTACK_SECRET_KEY` (switches the payment provider from the built-in mock to Paystack).

## How money moves
1. `POST /contracts` creates the contract (status `requested`, payment `pending`) and asks the provider to charge `price.total`.
2. The browser returns from Paystack and calls `POST /payments/confirm`, and Paystack calls `POST /webhooks/paystack` (HMAC-SHA512 verified,
   de-duplicated). Both re-verify the charge with Paystack's API and are idempotent. On success the deposit is posted to the ledger.
3. Every action goes through `POST /contracts/:id/actions`. The contract change and its ledger entries are written in **one transaction**
   (rolled back together if anything throws).
4. Refunds and withdrawals are never sent inside that transaction. They are queued in an **outbox** and sent afterwards with retries and
   idempotent references, so a crash cannot lose or double-send money.
5. `GET /admin/overview` runs the invariants: hash chain intact, fingerprint matches, `held + paid + refunded + platform + courier == total`,
   and ledger net equals the escrow balance. Any problem is listed.

## Endpoints
Auth `POST /auth/register|login`, `GET /me` · Catalogue `GET /catalog/chefs|caterers`, `POST /quote` · Contracts `POST /contracts`,
`GET /contracts`, `GET /contracts/:id`, `POST /contracts/:id/actions` · Payments `POST /payments/confirm`, `POST /webhooks/paystack` ·
Provider wallet `GET /wallet`, `POST /wallet/withdraw` · Admin `GET /admin/overview|contracts|ledger|audit|outbox`,
`POST /admin/outbox/run|config|users|users/:id/disable`. Disputes are resolved with action `resolve` (`refund`, `pay` or `split` + `amount`).

## Honest limits
* **Paystack has not been run against the live API here.** The tests drive the adapter through a fake `fetch` that mimics Paystack. Run it in
  Paystack test mode with your own keys before going live. Paystack Transfers needs a funded balance and may require OTP or IP allow-listing.
* **This is an internal ledger.** Whether holding customer money until delivery is regulated escrow (or needs a licensed partner) depends on
  Nigerian law and your provider. Get legal advice before calling it escrow in your terms.
* Storage is one JSON file with serialised, atomic writes: fine for a pilot and tests. Swap `src/db.mjs` for Postgres before real volume.
* Food orders, promo codes and the new offers/discounts engine live in the browser app only. The server does not apply client-supplied
  discounts (it strips them), so server-created contracts are priced at list price.
* No email/SMS, KYC, tax invoices or provider-side idempotency keys beyond the references above.
