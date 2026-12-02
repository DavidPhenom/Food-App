> **Decision (Round 134): the backend is settled.** Node API + PostgreSQL, permanently. Data is stored one row per collection and only changed collections are written (`server/src/pgdb.mjs`). Scaling path, in order, with no change of technology: (1) always-on paid plan and a nearby region, (2) split the biggest collections (ledger, audit, orders) into their own relational tables one at a time behind the same `read/tx/replace` shape, (3) a read replica or connection pooler if traffic needs it, (4) optional TypeScript for the whole server. Free-tier hosting is only the starting size.

# FoodVerse: framework, mobile and backend plan

Written after the PWA and type-check work. Everything marked **Done** is in this folder and tested; everything marked **Needs you** cannot be finished without an account, a domain or a decision.

## 1. Frontend framework: keep React
React 18 + Vite + Tailwind is the right base. The things that make an app feel seamless are not the framework: they are installability, offline behaviour, fast first load, native device features and correctness. So the work went there.

| Layer | Status |
|---|---|
| Installable PWA (manifest, icons, offline shell, update prompt, install card, theme colour) | **Done** (`public/manifest.webmanifest`, `public/sw.js`, `src/core/pwa.js`, `t_pwa_ui.py`) |
| Type checking on money code | **Done** for group wallet, payment password, wallet, escrow, auth, db, contracts (`npm run typecheck` in `server/`) |
| Native wrapper for Play Store / App Store | **Config ready** (`capacitor.config.json`); build steps below. **Needs you**: app id, store accounts |
| Server-side rendering (Next.js / Remix) | Not started. Needs package installs, and only helps public pages (discovery, SEO). Do it when you have a public marketing/discovery site to rank in search |
| Full React Native rewrite | Not recommended now. Capacitor ships the same code with camera, GPS, push and biometrics. Revisit only if a screen needs 60fps native animation |

## 2. Shipping to the stores with Capacitor (same code, no rewrite)
Run on a machine with Node, Android Studio and, for iOS, a Mac with Xcode:
```
cd app
node build.mjs
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android && npx cap add ios
npx cap copy && npx cap open android   # or ios
```
Then add plugins only for what you need: `@capacitor/push-notifications` (replaces web push on phones), `@capacitor/geolocation` (courier tracking in the background), `@capacitor/camera`, `@capacitor/haptics`, biometric unlock for the payment password.
Before the first store build: set a real `appId` (reverse of your domain), replace the icons with your final artwork (`public/icon.svg` is a placeholder drawn for this project), and host the API over HTTPS with CORS allowing `https://localhost` and `capacitor://localhost`.
Store rules to plan for: Apple requires "Sign in with Apple" if you offer other social logins, and an in-app account-deletion option; Google Play needs a data-safety form. Payments for physical food and services are allowed outside in-app purchase on both stores.

## 3. Backend
Today: a dependency-free Node server storing everything as one JSON document with whole-document transactions (`db.tx`). It is correct and fast to test, but one document means one writer at a time and no queries.
Recommended target: **TypeScript on Node.js (Fastify or NestJS) + PostgreSQL**.
Migration in safe steps, each shippable on its own:
1. Keep the API contract and all tests. Put the storage behind `db.read()/db.tx()` only (already true).
2. Add `server/sql/001_schema.sql`: tables `users, restaurants, menus, orders, order_items, wallets, wallet_tx, ledger, groups, group_members, group_pot, contracts, contract_events, bookings, lastcall_bags, audit_log` with money columns as integer naira and `CHECK (amount >= 0)`; unique keys on payment `reference` and on order/contract ids to keep double-processing impossible.
3. Write a Postgres `db.tx` that runs one SQL transaction per request with `SELECT ... FOR UPDATE` on the wallet rows touched; run the existing API tests against it.
4. Move to TypeScript file by file, starting with the files already passing `npm run typecheck`.
5. Add: connection pooling, daily backups with a tested restore, a read replica only when needed, Redis for rate limits and live order tracking fan-out.
**Needs you**: where it will be hosted and which Postgres provider (Neon, Supabase, Render, a VPS), plus whether your payment provider is Paystack or Flutterwave in live mode (the server has a Paystack adapter; only the test provider path has been exercised here).

## 4. Language answer in one line
TypeScript everywhere (React front, Node back) gives one language, shared types and the widest hiring pool. Add Python only for AI/recommendation jobs, and Go only if one service (for example live location) outgrows Node.

## 5. What was checked
PWA: installs, caches the shell, opens offline, shows an offline banner, offers "Reload" for a new build (test `t_pwa_ui.py`). Types: `npm run typecheck` passes on the money core. Not checked: a real device install, real push delivery, store builds, Postgres (no database server in this environment).
