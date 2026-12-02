# Admin console: Simple and Advanced views

Every admin lands in **Simple**: Home (four numbers and an attention list), Needs attention, Food orders, Approvals, People, Support, Payouts, Notices. The **Simple / Advanced** switch at the top of the sidebar opens every module. The choice is remembered for the browser tab and resets to Simple at the next sign-in. It changes what is shown only: permissions are identical in both views.

Added from the supplied admin files:
- **Registers** (Advanced): 16 governance registers (restaurant verification, settlements, payment review, disputes, account actions, data-rights requests, privacy incidents, policies, risk, configuration changes, integration health, backups, security events, AI features, suppliers, investigations). Rules are in `src/data/regs.js`; the store checks role, valid status, the register's own rules, a different-person rule where it applies, and a written reason of 10+ characters. Denied attempts are logged.
- **Analytics lab** (Advanced): trend, 7-day average, unusual days, first-half vs second-half test, weekday pattern and a 7-day straight-line outlook, computed from your real orders. A labelled sample-data switch shows the tools before there is enough history.

Limits: register rows are stored in the browser (not on the server), and the starter rows are examples. Registers record decisions; they do not move money, change fees or run a backup. Integration status is set by people, not probed. The outlook is a straight line, not a forecast model.

## Second round (from the Admin file)
- **Kitchen board** (Advanced, Marketplace): live food orders in New / Preparing / Ready, with minutes waited and a Late flag past 20 minutes. Click an order to act on it.
- **Stock and recipes** (Advanced, Marketplace): ingredients with cost and reorder level, per-dish recipes, ingredient cost and margin per dish, signed stock counts. Stock comes off **once** for each order that becomes delivered (tracked per order id, so reloading never deducts twice). Orders already delivered when the books were first opened are not counted.
- **Profit and tax** (Advanced, Money): monthly profit and loss per restaurant from delivered orders, recipe costs and expenses you record; tax settings (no rate pre-filled; nothing is calculated until you enter a rate and effective date; Super admin only); a filings register that refuses "Filed" without a reference.
- **Analytics lab** now has Menu engineering (Star / Plowhorse / Puzzle / Dog and A-B-C revenue) and a What-if price scenario.

Not carried over: staff rosters and labour-hour analytics, purchasing/supplier invoices, customer cohort and segmentation models, clustering, decision-tree and correlation tools, data-quality checks, balance sheet and annual ratios (they need records this app does not hold), multi-language selector, sign-in with authenticator code and idle timeout.

Limits: books are stored in the browser, not on the server. Starter ingredients, costs and recipes are examples. Profit and loss is not an accountant's figure: ingredient cost only covers dishes that have a recipe, and labour and running costs are only what you record.

## Third round
- **Fix:** "Create login" for a restaurant used a browser pop-up, which is blocked inside the published page, so the button did nothing. It is now an in-page form that shows the server address, email and a one-time password.
- **Deadlines and shortages** card on Home (Simple) and Overview (Advanced): low stock, filings overdue or due within 14 days, register records past their date, and active restaurant licences expiring within 60 days. The example rows in registers are not counted.

## Fourth round
- **Shared on the server:** registers, stock, recipes, expenses, tax settings and filings now sync through the server when linked (see `server/DEPLOY-FREE.md`). Two admins see the same records; a simultaneous save is refused and reloaded with a notice. Without a server they stay in the browser.

## Fifth round
- **Two-step sign-in** (authenticator app) for server admin accounts, with recovery codes, lockout and reset by another admin; optional `FV_REQUIRE_2FA=1`. See `server/DEPLOY-FREE.md`.
- **Idle sign-out:** the console signs out after 15 minutes without activity, with a warning at 14 minutes.

## Round 6: reorder and receive stock, and finding the Admin console
- **Order low stock** (Stock and recipes): pick an active supplier and quantities (defaults to twice the reorder level, minus what is already on order). This records a purchase order with ingredient lines. Stock does not change yet.
- **Orders to suppliers** tab: after the order is confirmed in Partners, **Receive goods** adds what actually arrived to stock, once (guarded by `books.rcv`), with a signed movement "Received PO-xxxx". The order becomes Delivered. Zero arrived is refused.
- Limits: purchase orders live in the partner records, which are browser-only unless the server holds them; the "already received" guard travels with shared books. Costs are the ones you entered; ordering does not pay anyone.
- **Finding the console on narrow screens:** the small tab is now "Switch app", and the login screen has an "Admin console" quick-fill.

## Round 7: customers and data checks
- **Lab → Customers:** customers, returning (2+ orders), repeat rate, share of sales from returning customers, most frequent customers, over 30/90/365 days. Orders carry only a display name, so same-name people merge and one person with two names splits; "new" means "first seen in the period" because older history is not kept. It warns when there are fewer than 30 customers.
- **Data checks** in the Deadlines card: ingredients with no cost, more than 25% of items sold last month with no recipe, tax rate entered but not verified.

## Round 8: one restaurant per device, and promo re-check
- Each restaurant now has its own saved profile, balance, team, hours, documents and notifications (`restBank`). Signing in as a restaurant swaps its set in; an approved application gets its own restaurant id (`rid`) and starts blank (balance 0, documents missing), instead of showing Royal Taste's data. Team logins belong to the restaurant that created them.
- Limits: a new restaurant is not yet listed in the customer app (the customer list is the seeded restaurants); catering and chef-kitchen features remain Royal Taste only; a restaurant with no saved set gets no notifications until it signs in once.
- Promo codes are re-checked when the order is placed, not only when applied. An expired, switched-off, used-up or already-used-by-you code is refused and removed from the cart. "Per person" is counted on this device's orders for this customer; across devices it needs the server.

## Round 9: new restaurants visible, shift plan
- Approving a restaurant application adds it to `extraRests`. It appears in the customer list and search only when it is open and has at least one dish switched on (`listed`). Rating shows "New" until it has reviews.
- Restaurant app → Settings → **Shift plan**: per person, tap a day to cycle Off / Morning 07–15 / Evening 15–23 / Full day 10–22. Flags: a seven-day week, over 48 hours, and any open day with nobody scheduled. Scheduling checks only, not legal advice; the owner role manages it.
- Limits: shift plan is per device unless the server holds the restaurant; no payroll, no leave, no swap requests; new restaurants have no server-side menu yet.

## Round 10: limits that could be fixed
- **Server re-checks register rules.** `server/src/regs.mjs` is a copy of `src/data/regs.js` (keep them identical; copy the client file over it after any rule change). On every shared save the server replays each new action: valid-from status, permission of the signed-in admin, reason of 10+ characters, the second-person rules, the action signed by that admin's own email, no record removed, no record or history edited without a recorded action, new records start at the first status, no register left out. Refusals say why. Tested in `server/test/api.test.mjs`.
- **Customer identity:** orders now carry the customer's account email (`cid`). The Customers tab counts per person for new orders; older orders still fall back to the display name.
- **Two-step setup shows a QR code** (own encoder in `src/core/qr.js`, versions 1 to 10; checked by decoding it with a QR reader). The setup key is still shown for typing.
- **Per-person promo limits** were already enforced by the server for orders it holds (`discountsOf`), across devices.
- **Approved accounts get a random one-time password** (shown once to the admin, kept only hashed) instead of a fixed one. If the server is linked, a login for the restaurant is created on it too.
- **New restaurants on the server:** a restaurant that signs in on the server publishes its name, area, cuisine and menu; `GET /food/restaurants` now also returns `meta` and `menus` (live dishes only), and every device lists those restaurants and their dishes. Orders for them go through the server, which checks prices against that menu.
- Still limits: the restaurant must sign in on the server once to publish; shift plans stay on the device; rating shows "New"; catering and the chef kitchen are Royal Taste only.

## Round 11: restaurant setup on the server
- `GET/POST /restaurant/state` keeps a restaurant's profile, opening hours, team list, shift plan and open/busy flags per restaurant id, with a revision (stale save → 409, the app reloads and says so). Bank details and balances are never sent or kept; unknown shifts and oversized lists are refused or dropped. An admin can act for a restaurant with `rest`.
- The restaurant app syncs it for a restaurant signed in on the server: the first sync on a device adopts the server copy if one exists, otherwise sends this device's copy. A shift plan made on one device appears on another signed in as the same restaurant (tested).
- Still device-only: balance, payout bank details, documents, offers' per-device display state, and the notification list.

## Round 12: a blank admin console
Could not be reproduced (fresh state, an early-build saved state, dark mode, six window widths, the artifact viewer). Added a safety net: if the console draws no content, a red box shows the window size, which parts exist, and the last error, with Reload and Reset saved demo data. A section that crashes shows its message inside a styled card. Role and name lookups in the console shell no longer fail on an unexpected team entry.

## Round 13: the "not done" items

- **Catering and chef jobs for every restaurant.** A restaurant that switches catering on is listed as its own caterer (`rc:<restaurant id>`), with packages built from its own menu (needs 2+ dishes switched on). Chef jobs create a kitchen chef (`kit:<restaurant id>`). Enquiries, notifications and payouts go to the restaurant that owns the booking, even if another restaurant is signed in. New kitchens declare every allergen as present, so no allergy-free claim is made until a kitchen is checked. Ratings show "New" until there are reviews.
- **Balance sheet** (Restaurant books > Balance sheet). Stock at cost, escrow held and restaurant balances come from the app. Cash, equipment, loans and bills are lines you add. Management view, not audited.
- **Language selector** (Settings > Language): English, Nigerian Pidgin, Hausa, Yoruba, Igbo. Exact labels are swapped in place on the phone screens (`src/core/i18n.js`). Hausa, Yoruba and Igbo are first drafts and need a native-speaker check. Admin console stays English.
- **Admin ad-blocker fix:** every `ad-` class is now `av-`, because ad blockers hid them.

## Round 14: promo codes work once per person

A promo code can be used once per customer unless the admin says otherwise: set "Times one person can use it" to a higher number, or tick "No limit per person". This applies to food orders, chef bookings and catering, in the app and on the server. Codes saved earlier with no limit set now work once per person.

## Round 15: finance, restaurant and courier extras

- **Profit and tax** has three new tabs. *Sales by hour* shows net sales by hour and weekday and this week against last. *Cash* shows operating cash flow and a till count checked against what you write down. *Ledger and checks* shows a trial balance for the month and checks that each order's charge equals items + delivery + tip − discounts. Tax settings gain a reporting timezone and a financial-year start month.
- **Restaurant Analytics** gains busy hours, a rating breakdown, and (owner only) food and labour cost as a share of net sales.
- **Courier Earnings** gains a 7/14-day switch and earnings by time of day.
- The restaurant and courier "last 7 days" bars used to include invented earlier days. They now show only deliveries recorded in the app.

## Round 16: HR and staff (HRM)

One record per person, drawn from the teams the app already holds: FoodVerse admin staff, each restaurant's team, the courier and the chefs. HR adds contract, pay, leave, attendance, reviews, training and policy acceptance on top. Admin console: **HR and staff** (Advanced view). Role: "HR manager" (permissions `hr`, `pii`); super admin can do everything.

- **Overview**: headcount, who is away, who is clocked in, things needing attention (expired papers, training due, contracts and probation ending, leave waiting, forgotten clock-outs).
- **People**: search and filter; person drawer with profile, joining and leaving checklists, papers, time, pay and bank, performance, training. Add person; record leaving (reason required); suspend or reinstate.
- **Time off and attendance**: approve or decline leave (decline needs a reason), record leave for someone, correct clock records (reason required, logged), public holidays.
- **Payroll**: HR prepares a monthly draft per employer; a different admin with `payouts` approves when there is more than one admin; then mark paid. CSV download. Each line shows checks (no rate, no bank, no tax bands).
- **Performance**, **Hiring** (roles, applicants, stages; Hired creates the record with its checklist), **Training** (courses, expiry), **Policies** (versioned; editing asks everyone to accept again), **Reports** (headcount, turnover, CSV exports), **Settings** (leave days, working time, pension, tax bands; super admin only).

Phone: **My work** in Profile or Settings for restaurant staff, couriers and chefs (record, clock in and out, leave and balance, payslips, training, papers, goals and reviews, policy acceptance). Restaurant owners and managers get **Leave and attendance** to decide their own team's leave.

Rules: statutory rates are never pre-filled; couriers and chefs are self-employed and have no leave or payroll (paid per task through Payouts); nobody decides their own leave; the people list needs no server and is stored in the browser.

## Round 17: payroll records, admin My work, and the audit items that were needed

- **Payroll**: recording a payment now needs the bank transfer reference and the date paid. A paid run for a restaurant posts its employer cost to that restaurant's books as Labour, once. Approving a run with no pension rate or tax bands asks for confirmation and marks the run "approved without pension or tax". Each run shows the tax and pension to pay on, and each line has a saveable payslip (workers can save their own from My work). FoodVerse still does not move money.
- **My work for admin staff**: new page for every admin (Simple and Advanced): clock in and out, time off, payslips, training, goals and reviews, policies. Leave is decided by another admin with the HR role; nobody decides their own.
- **From the audit**: Quarters and year (Profit and tax), sales by meal period (Sales by hour), days of stock cover (Stock), courier "Share my location" (off by default, kept on the phone). Service charge and card fee already existed.
- **Left out on purpose** (not needed for a delivery app, or misleading on small data): advanced statistics, Monte Carlo, clusters, dine-in and multi-branch views, reservations, alert rules, flash sales and geo overview.

## Round 18: audit fixes
- Payroll: the "I have checked these figures" tick was saved but never read when approving; approval now depends on whether the pension rate and tax bands are actually entered, and the tick cannot be set without a pension rate.
- New staff get a probation end date from the Settings probation length.
- HR alerts (expired papers, leave waiting) now appear in the admin Home "Deadlines and shortages" card for admins with the HR permission.
- People recorded as having left, or paused, cannot sign in as admin or restaurant staff. Nobody can end or pause their own access.

## Round 19: HR on the server
With Live server on, the HR record is shared:
- **Admins** (HR manager, super; support can read) share one HR record: people, pay, payroll runs, reviews, hiring, training, policies, settings. Saves carry a revision number; if two admins save at once the later one is reloaded with a notice. The first admin to connect uploads what is on their device (including clock and leave records) once.
- **Clock-ins, leave, policy acceptance, goal progress and "seen" on reviews** are kept by the server, which checks them: you can only act for your own organisation's people, a restaurant owner can decide leave only for their own team, nobody decides their own leave, HR corrections need a reason and are logged. Workers receive only their own slice (no pension or tax settings, no other restaurants).
- New server admin role **hr** (HR and people records only).
- Server test: "HR: shared record, clock-ins and leave are checked by the server" (32 server tests). Browser test: tests/t_hr_srv.py (three devices).
- Limit: the server knows roles and organisations, not individual staff sign-ins. A restaurant login can act for any of that restaurant's people. Real per-person checks need staff accounts on the server.

## Round 20: Verification and Document Centre, Legal and agreements, Data protection
- `src/data/docs.js`: one requirements engine. Templates for customer, courier (follow the vehicle), restaurant, chef, caterer, partner (six sub-types) and eight food-vendor categories. Each item has level, basis, authority, handling class, expiry. Activation, expiry board, review queue, "never collect" check. Existing per-owner document lists are read, not replaced.
- `src/data/legal.js`: agreements with versions and acceptances, policies, obligations (demo items, "confirm with authority"), courier and chef worker status; data requests, consent, retention (blank), data incidents, vendors, processing records.
- Store `A.docs`, `A.legal`, `A.privacy`: permission-checked, reasoned and audit-logged. Core waivers go through the two-person approval. The person who recorded a document cannot verify it when another reviewer exists. Opening identity or health documents is logged; a refused open logs nothing as viewed.
- Screens: Governance group, "Verification centre", "Legal and agreements", "Data protection".
- Limits: browser-held (not on the server), advisory activation (nothing is blocked yet), files are not stored, nothing calls a real register.
- Tests: `tests/t_docs_store.mjs` (57 checks), `tests/t_docs_ui.py`.

## Round 21: governance foundation
- `src/data/roles.js`: one table of roles (the 15 logical roles, plus Super admin and the existing Support lead), their permissions, the section each role sees, the seven launch seats, and duty conflicts. The store, the console and the server all read it, so they cannot disagree.
- Workspaces: the console shows each role only its own sections (finance sees money, support sees the desk, auditors see the record). A role cannot open a section outside its workspace.
- Accountability centre: who did what, why, who approved it, and whether it was later reversed; approvals ledger; separation-of-duties check; emergency-access reviews; record integrity check.
- Access review: who can sign in, flags (inactive, time limit passed, staff record offboarded), end or restore access with a reason, time limits for external auditors, sign-off record, roles-and-powers matrix, launch seats. The last Super Admin cannot be removed. Revoked or expired admins cannot sign in, act, or count as approvers.
- Cases: one record per complaint, with a step for each department (support, dispatch, operations, finance, trust, food safety) and one close with a reason once every step is done.
- Server: reads the shared role table; time-limited admin accounts are refused at sign-in. Fixed a date-dependent flake in the HR leave test.
- Tests: `tests/t_gov_store.mjs` (46 checks), `tests/t_gov_ui.py`, server 33 pass.

## Round 22: Refunds and money controls
- New Refunds screen in the Money group. Refunds on delivered food orders use three separate keys: ask (`refunds.request`), approve (`refunds.approve`), pay out (`refunds.execute`). Different people hold each key when others are eligible; if nobody else can, the same person may, and the refund is flagged "one person, two keys" and shown in the money checks.
- Amounts at or above the approval limit (`dualAbove`) need a Super admin to approve. Paying out twice, refunding more than the order cost, and reusing a payment reference are all refused.
- Executed refunds appear as refund transactions; a bearer other than FoodVerse leaves a "to recover" item until marked recovered.
- Money checks (overdue steps, over-refund, reused reference, to-recover, solo keys); red checks block the daily close, and a different admin countersigns the close.
- Target time per step is a starting value (24 hours) that the Super admin sets.
- Limits: browser-held data; records decisions only and moves no money; no server enforcement yet.

## Round 23: Fraud and trust
- New Fraud and trust screen. A flag records a concern about a person or business (kind, seriousness, what was seen). Trust staff recommend a restriction; a different admin who may suspend accounts approves or declines, with a written reason. Approval suspends the account through the existing suspension path.
- Signals (high risk score, many paid refunds) are prompts from the data, not findings. The refund threshold is a starting value (3) set by the Super admin.
- If no other admin can decide, the same person may and it is recorded.
- Limits: browser-held data; no device, phone or payment matching (no such data exists here); no appeals screen yet beyond the existing one.

## Round 24: Food-safety playbooks
- Each food-safety incident (Governance, Food safety tab) now has a Playbook: a checklist for its type (allergen, illness, hygiene, foreign object, other). Each step is marked done with a note, who and when; reopening a step needs a reason and is logged.
- The starting steps are plain operating steps, not legal advice, and name no legal deadline. The food-safety role or Super admin can edit them. Closing an incident is not blocked by unfinished steps (the progress badge shows it).
- Limits: browser-held data; no recall workflow or regulator notification (needs your adviser); not tested on a phone.

## Round 25: Review moderation
- New Review moderation screen. A review is reported with a specific reason; someone other than the reporter decides to keep or hide it (with a reason); the business can appeal, and a third person who neither reported nor hid it decides the appeal. A low rating with no specific reason cannot be hidden. Every step is logged.
- If no one else can take a step, one person may and it is flagged.
- Limits: the app does not store review text yet (only a star rating on an order), so reviews are entered by hand when reported; hiding does not change any public rating or listing yet; browser-held data.

## Round 26: Compensation catalogue and service targets
- New Compensation and targets screen. Goodwill offers come from a fixed catalogue (credit with a limit, free delivery, apology only). An offer must link to a case or order, needs a reason, is limited per item and per admin per day, and cannot be given twice for the same order or case. Anything larger goes through Refunds. The customer is notified.
- Service targets: hours to close each kind of case, with open cases past target listed. Catalogue, limits, daily cap and targets are set by the Super admin; all are starting values.
- Limits: credit is recorded, not added to any wallet balance; targets do not yet raise alerts or escalate; browser-held data.

## Round 27: Delivery zones
- New Delivery zones screen: a register of the areas you serve, each with an optional delivery fee (blank means the standard fee). Starts empty. Adding a zone or changing its fee goes to a second admin who holds the zones power when one exists (the existing Approvals queue); if none can approve, it applies at once and is flagged in the audit log. Pausing and resuming a zone apply at once with a written reason. Areas cannot overlap between zones.
- Limits: the customer app does not yet use zones to accept, refuse or price orders; order counts match on the drop-off area text; browser-held data.

## Round 28: Courier welfare and dispatch rules
- New Courier welfare screen: accidents, harassment, breakdowns, unsafe roads and pay problems reported by or about couriers, with seriousness, check-in record, notes and an outcome. Accident, harassment and high-seriousness reports cannot be closed until someone records a check-in with the courier.
- Dispatch rules (longest shift, most orders at once) are written down as starting values set by the Super admin.
- Limits: the courier app does not enforce the dispatch rules or send welfare reports itself yet; no emergency or insurance workflow (needs your adviser); browser-held data.

## Round 29: Menu moderation
- New Menu moderation screen. A dish is flagged with a reason (allergen information, misleading text, item should not be sold, price, quality, other). Taking it off sale is quick and needs a reason; it switches the dish off in the app's menu. Putting it back needs a different person when one exists. Flags can be dismissed with a reason.
- Signals (very short description, price far from the restaurant's usual) are prompts only; the price factor (3) is a starting value set by the Super admin.
- Limits: acts on the dish's on/off switch only; no photo checks; no pricing approval workflow or price history yet; browser-held data.

## Round 30: Pricing governance
- New Pricing governance screen (Money group). Commission, delivery fee, chef and catering fees and deposit change only through a proposal: values are validated, an estimate shows what the change would have meant on delivered orders, a guardrail (largest one-step change, starting value 20%) needs an explicit confirmation to exceed, and the existing second-admin approval applies. Every proposal is listed with reason, who, and whether it exceeded the guardrail.
- Limits: the estimate is from past orders, not a forecast; no scheduled start dates; VAT and tax stay on the existing Settings screen and need your accountant; browser-held data.

## Round 31: closing the limits on menu, pricing and enforcement
- Server enforcement and shared storage: the nine governance record sets (refunds, trust flags, review and menu moderation, offers, zones, welfare, pricing, playbooks) now sync through the existing shared-records endpoint. The server refuses a save that skips a key: a refund request under another name, approval without the approval power or by the requester, payout by the requester or approver while others can, a reused payment reference, edited amounts, deleted records, and settings changed by anyone but the Super admin. The first save of a set is accepted as the baseline. Tested in the server suite (34 tests).
- Menu: price history for every dish; a price change at or above the review threshold (50%, starting value) opens a flag for a person to review after the change; a person can record a picture check (no automatic image analysis), and a failed check opens a flag.
- Pricing: optional start dates (approval first, applied automatically once the date arrives, cancellable); VAT rate added to proposals; the preview adds a weekly figure at the pace of the last 14 days.

## Round 32: server rules for cases, legal, data protection and documents
- Cases, agreements and legal records, data-protection records and verification documents now also save through the shared-records endpoint, with server rules: they only grow; a closed case cannot be edited; a case must be closed under your own name; legal and data-protection changes need their powers; verification rules need the rules power; a document cannot be verified by the person who recorded it while another reviewer exists.
- Fix found while testing: a save carrying only some record sets used to replace the others on the server. The server now keeps the sets that were not sent.
- Limits: first save of each set is accepted as the baseline; the browser's live sync against a running server was not exercised end to end; rules on the HR module stay as before.

## Round 33: one list for work from every desk
- The Exception centre (Needs attention in Simple view) now also lists: refunds waiting for approval or payout (urgent when past the target), open or recommended trust flags, courier welfare reports with no check-in, reviews reported or appealed, flagged dishes (allergen ones urgent), paused zones, and cases past their service target. Each item opens the right desk and says who should act next.
- Limits: the lists come from the same browser-held data; promotions abuse and loyalty rules are not built yet (no redemption data to base them on); the order lifecycle itself is unchanged.

## Round 34: clean-up
- Live check: with a real server running, a flag raised in one browser window was stored on the server and appeared in a second window (test `t_gov_live.py`).
- Promotion reuse: the Fraud and trust signals now include a customer using one promotion code many times (starting value 3, set by the Super admin). It finds heavy use, not proof of abuse. No loyalty rules were built: the app has no loyalty programme.
- Old browser tests: of 99 run, 91 passed. Repaired `t_blank4`. Still stale: `t_promo` (second visit after placing an order now lands on tracking) and `t_short2` (phone-width switcher selectors). `t_audit` needs a role argument, `t_fuzz` is a long run that hit its time limit here, `t_createlogin` and `t_shared` need a running server.
- The admin console stays English-only by design (staff-facing); only the phone screens are translated.

## Round 35: Information register (Master Information paper)
- New admin screen **Information register** (compliance, Super, executive, auditor read-only): 563 fields across 21 areas (the paper's 20 plus special circumstances), each with the paper's §24 columns: purpose, stage, type, source, department, access, verification, retention, related records, sensitivity class (1 to 5), priority (P0 to P3), and whether this app captures it (Built, Partly built, Not built yet, with where).
- Coverage tab per area, class and priority tables, filters, search, CSV download of the filtered rows.
- Edits (retention, access, verification, department, mandatory/optional, priority, class) need the `register` permission and a reason, and are signed in the audit log with history. Build status cannot be edited from the screen: it comes from the code.
- `docs/MASTER-INFORMATION-REGISTER.csv` and `.md` are generated from `src/data/register.js` by `node scripts/gen-register.mjs`.
- Left blank on purpose: retention periods, mandatory/optional, access lists, verification rules, lawful bases.
- Held in the browser only (not synced to the server yet).
- Also released: phone-width role switcher fix and repaired tests `t_promo`, `t_short2`, `t_blank4`.

## Round 36: register synced to the server
- The information register now travels with the shared document. The server refuses a save from a role without the `register` power, a change recorded under someone else's name, a rewritten change history, or a removed edit. Server tests: 36 pass.
- Live check: sync between two windows still passes.

## Round 37: paper re-checked and improved
- Compared the paper line by line with the register; added 13 missing fields (restaurant preferences and loyalty activity, promotional contributions, customer proof of delivery, damaged packaging, marketing consent kept separate, and the paper's seven sensitive-action approval chains). Register now 576 fields.
- Added the paper's Description column (blank, editable) and an Architecture domain for every area, with a new Architecture tab on the screen (14 domains with coverage).
- New `docs/MASTER-REQUIREMENTS-SPECIFICATION.md` (`node scripts/gen-spec.mjs`): the paper's 12-part consolidated specification, built from the app's own roles, permissions, document requirements, register, modules and priorities.

## Round 38: P0 gaps from the paper
- **Ledger** (new screen): balanced double-entry journals built from delivered orders and paid refunds; eight ledgers from the paper; balance check; authorised, captured, reversed and subsidy figures; CSV. Gateway rate (Settings) is blank until known; tax entries are left for an accountant.
- **Restaurant profiles** (new screen): business profile, branches (ID, address, GPS, hours, holidays, coverage, pickup, dine-in, manager, contact), kitchen operations, commercial terms, and menu detail per dish (cuisine, portions, substitutions, cross-contact, photos, prep time, instructions, packaging, storage, suppliers and batches, season, restricted flag, recall) with a version on every save. New role power `restprofile`. A recalled dish is taken off sale and cannot be ordered.
- **Checkout rules now enforced:** minimum and maximum order, maintenance pause with a message, paused zones, zone minimum order, places not delivered to. Orders now carry source, branch and outstanding balance.
- **Zone rules:** boundary, postcodes, furthest distance, minimum order, peak surcharge, restricted places, changed through two-person approval. Distance and surcharge are recorded, not applied.
- **Security:** sign-in, sign-out and failed sign-in record with method and device (new Sign-ins tab). Two-step check is reported as not available; IP is not recorded.
- Pop-up forms now scroll, so long forms keep their Save button on screen.
- Register: 81 field marks updated; spec and CSV regenerated.

## Round 39: limits closed
- Restaurant records and menu detail now sync through the shared server record; the server refuses edits by roles without `restprofile`, changes under another name, rewritten logs and removed records. Server tests: 37.
- Kitchen capacity is enforced at checkout: simultaneous orders in progress and daily order count, when set on the restaurant.
- Accounts are locked for 15 minutes after 5 wrong passwords (admin and restaurant accounts); the lock is shown in Sign-ins.
- Still open: peak surcharges and distance limits (need transparent pricing at checkout and real distances), proof-of-delivery photos and evidence files (no file storage), live rider location, two-step sign-in in the browser app, bank reconciliation, tax treatment.

## Round 40: the rest of the P0 list
- **Live rider location:** while a delivery is in progress and the rider is online, the courier app shares GPS (switchable, with a plain notice; stops at delivery or when offline). Orders keep a trail (80 points), trip distance and the last position. The customer's tracking screen shows distance, a rough time (straight line at city speed) and a map link, and warns when the position is out of date. The server has `location` and `photo` order actions; the customer never receives the trail, the kitchen never sees the courier position, and the position is cleared at delivery.
- **GPS on addresses and branches:** "Use my current location" on saved addresses; branch GPS in Restaurant profiles. Order distance is the straight line from branch to address when both are known, otherwise the old fixed 4.2 km, marked as an estimate. Zones can refuse orders beyond a furthest distance.
- **Peak surcharge:** applied from the zone's rule inside its time window, shown as its own line at checkout, and paid to the rider. **Packaging charge** per restaurant, shown at checkout and credited to the restaurant in the ledger. **Portion sizes** with extra price chosen in the dish sheet. **Order source** (web or mobile) recorded.
- **Delivery photo:** the rider can add a small compressed photo at the door; customers see it after delivery; the newest 15 are kept in the browser.
- **Two-step sign-in** for admin and restaurant accounts (authenticator app, RFC 6238, verified against the standard test vectors): a code is asked after the password, each code works once, wrong codes count toward the lockout, the Super admin can reset a lost phone with a reason, and the sign-in record shows whether it was used.
- Register marks updated again; specification and CSV regenerated.

## Round 41 — Record books
- New "Record books" screen: eleven append-only registers (inspections, food-safety records, compliance register, payout settlements, chargebacks, vehicle inspections, equipment issued, responsibility matrix, data sharing, partner performance, security incidents).
- Each book needs its own power to add or change rows; wrong rows are voided with a reason (8+ characters), never deleted; every edit keeps before/after history; CSV export is logged.
- Server verifies the same rules (own name, rows and history only grow, right power per book).
- Stored as `A.recbooks` (state key `books` inside the shared governance set; the accounting books are a separate thing under `admin.books`).

## Round 42 — Delivery exceptions
- Courier can release a job before pickup (reason) or report a failed delivery after (fixed reasons, optional photo); customer is told.
- Assignment time is stamped; order timeline is built from recorded stamps only.
- Failed deliveries appear in Needs attention until an operator marks them resolved with a note.

## Round 43 — Delivery, config, security, food and P1
- Delivery: 4-digit collection code (restaurant shows, courier enters; five wrong tries lock); rider shifts from the online switch; zone pause kind (weather, safety, capacity, other).
- Config: operating hours (Lagos clock, overnight allowed), scheduled maintenance window, AI permitted-capabilities record, payment provider name. Checkout refuses outside them with your message.
- Security: audit entries carry before/after values (in the hash chain); every file the admin console saves is logged as an export.
- Food: nutrition source per dish (lab, label, estimate) shown to customers; possible duplicate dishes flagged.
- P1: Communication log, Performance profiles (restaurant, courier, customer behaviour, with method), complaint categories (15) + priority + first response + satisfaction, review aspects + restaurant reply, customer preferences, deletion request anonymisation with a legal-hold check.

## Round 44 — Delivery exceptions on the live server
- Server actions collect, release, fail, resolve; collection code is made at order time, visible only to the restaurant and admins, and checked by the server (5 wrong tries lock). Assignment time is stamped on claim.
- Phones show the result from the server; a live-server order cannot be picked up without the code.
- Still on-device only: shifts, communication log, review replies, preferences.

## Round 45 — Hours and maintenance on the server
- POST /admin/platform keeps operating hours and the maintenance window on the server; /food/restaurants returns them; order placement is refused with your message from any phone. Changes are audited with before and after.

## Round 46 — Shifts, communication log, reviews, preferences, anonymisation on the server
- Server: POST /courier/shift (+ deliveries counted per shift), GET /courier/shifts, /admin/shifts; GET /admin/commlog (every order notice, role not person); order actions rate and reply (aspects cleaned, rider named, courier cannot see, one reply, re-rating keeps it); GET/POST /me/prefs; POST /admin/anonymise (legal-hold check, signed audit entry).
- Phones: switch, preferences, ratings, replies and anonymisation call the server when connected; admin profiles show hours online and the log merges server notices.

## Round 47 — Device notices in the server log
- POST /comm/note lets a phone report notices it raised (offers, warnings); stored as device-reported, recipient and category restricted to known values, text cut to 80, 60 per minute per person. With a server connected the admin log shows the server copy only.

## Round 48 — Review fixes
- Back button on the dish, order-tracking and courier-job screens sat below the picture/map and covered text; it now sits at the top (BackDock must be the first child of the picture container).

## Round 49 — Faster first load and browse-before-signup
- **Role-based code split** (`build-split.mjs` → `dist-split/`). Initial load 786 KB (255 KB gzip) instead of one 1.78 MB file. The admin console (~506 KB) loads only for admins; customer, restaurant, courier, chef and partner apps load on demand, and the customer app is preloaded while idle. Simulated 3G: 11.5 s → 7.3 s; fast 3G: 3.1 s → 2.1 s. The single-file build is kept for the artifact preview.
- **Browse first.** The welcome and role screens have "Browse food first". A guest sees the real menus with a blank profile (no saved allergies, addresses, cards or orders). Checkout, Orders, Profile and chef/catering booking ask for a free account; the cart is kept through sign-up. Logging in restores the saved profile.

## Round 50 — Home, settings, location sign-in, guest on server
- Customer home: the two big hire cards became one slim "Hire a chef or caterer" row; the bottom tab is now "Hire" and its page already switches between Private chefs and Caterers. Menus start higher on the screen.
- Restaurant Settings: "Live server and phone push" now sits just above Sign out.
- Team sign-in by location: the owner turns "Sign in at work only" on or off, saves the restaurant spot, picks 50 to 300 m, and can mark people who work remotely. Clocking in measures the distance once, refuses if too far or the reading is too vague, and saves only the distance. Changes are audit-logged.
- Server knows guests: `POST /auth/guest` gives a 12-hour token that can read the restaurant list and is refused everywhere else. Test added (server tests 40/40).
- TRANSLATION-INVENTORY.md lists everything that needs translating.

## Round 51 — Sign-in check on the server, rider location for operations, custom group amounts
- **Team sign-in location check is now enforced by the server** as well as the phone. The restaurant's spot, distance and "works remotely" flags are saved on the server; a sign-in with no location, a vague one (over 200 m) or one too far away is refused, and only the distance is stored. Editing the app on a phone no longer skips it. Still trusts the phone's own GPS reading.
- **Rider location (Admin → Live operations → Rider locations).** Riders report a position only while online; going offline deletes the live point at once. An admin must give a reason (12+ characters) for every look; each look is written to the audit log and shown to the rider (time, admin role, reason, never the name). Trails are kept 30 days then deleted. Needs the Dispatch or Fleet permission. The rider's choice "Show me to the customer" is separate and does not stop this view while on shift. The rider screen explains this in plain words.
- **Group order, custom amounts.** New split "Custom amounts": the host asks each friend for a share; a friend accepts, or names an amount they can afford (higher or lower), or states an amount when joining; the host is notified and accepts or asks again. The host covers whatever is left. Checkout waits until everyone agrees and refuses if pledges exceed the bill. In this build friends reply from the host's phone ("Demo: reply as…"); real replies from friends' own phones need group orders on the server.
- **Tip default** is now "No tip".

## Round 52 — Group orders on the server, translation inventory
- **Group orders now live on the server** (`server/src/groups.mjs`, routes under `/groups`). The host starts a group; friends join from their own customer accounts with the code (`FV…`), pick dishes, and can state what they can pay when joining. The host asks each friend for an amount; a friend accepts or names their own (higher or lower); the host is told (feed and push) and accepts or asks again. Only the host asks, decides, changes the split or cancels; outsiders cannot see a group; at most 12 friends and 3 open groups per host; groups expire after 2 days.
- **Checked when the host places the order**: every friend with a share must have agreed and the shares must fit the real bill (the server uses the order's real total, not the phone's figure); the host covers the rest; the group then closes and friends are told their share.
- **Phones**: Cart → "Join a group order" (guests are asked to sign up). A friend sees the group, picks dishes, accepts or counters, and watches updates (refreshes every 4 seconds). Without a server connection the original one-phone demo still works.
- **Translation**: `TRANSLATION-FILES.md` (113 files, 7,822 strings, by group, priority and method) and `TRANSLATION-STRINGS.md` (every string, file by file, with tick boxes). Only 42 strings are translated today.

## Round 53 — Lists, speed, readable text, storage, store layout
- **Long admin lists page** (50 rows, "Show N more" / "Show all"). The whole-app 600 ms refresh is gone: screens redraw only when the store changes, and clocks use one shared 1 s ticker that runs only while something shows a countdown. Idle home screen: 0 DOM changes in 5 s.
- **Tap targets and text contrast.** Chips, segmented buttons, icon buttons, small toggles and links now have 44 px hit areas. Faint text colours and status pills/banners were darkened or lightened per theme to reach at least 4.5:1 (checked by `tests/t_a11y.py`).
- **First screens reordered.** Restaurant: orders first, services (catering, chef, "Earn more") below. Courier: online switch, active delivery, requests, then stats, location and shifts.
- **Saved-data space.** The browser allows about 5 MB. A "Saved on this device" card (customer Profile, restaurant Settings, courier Profile, admin Live server) shows the usage bar and a "Free up space" button. It strips photos older than 30 days, keeps the latest 150 finished orders, 100 notices per person and 300 chat log lines, and never touches money records or the audit log. The same tidy runs automatically once if a save fails, and a notice appears at 80 %.
- **Honest sync wording.** An order the server did not take is marked "Not sent" (list and tracking screen) with a "Try again" button, and says it is saved on this device only so the restaurant cannot see it yet.
- **Store split.** `src/store/index.js` (2.4k lines) is now `core.js` (state, save, subscribe), `seed.js`, `selectors.js`, `actions.js`, and one file per area (`gov`, `server`, `partners`, `meetings`, `hr`, `verif`, `access`). Each area registers its actions in an `install_*` step that `index.js` runs in the original order. Public exports are unchanged. All 28 store suites, 42 server tests and the server-connected browser tests pass.

## Round 54 — Location trust, payout wording, gap analysis check
- **Location trust (server and phone).** A reported position is now labelled, never believed blindly: no believable accuracy, coordinates that look typed in, an old or future-dated reading, movement faster than 180 km/h since the last report, or the same exact point repeated. Rider pings are accepted but flagged; admins see "Check: …" or "Looks normal" in Rider locations. Work sign-ins record the flags with the distance, shown to the person and in Admin → HR → Attendance. This catches careless faking only. A determined person with a spoofing app can still pass, so it is a warning sign, not proof.
- **Payouts page** now says plainly that a recorded payout is not a bank transfer.
- **Checked against the pasted gap analysis (see GAP-ANALYSIS-CHECK.md).** The single-admin bypass is already closed; MFA can be required; the audit log is hash-chained.

## Round 55 — Payout steps, recall finder, fraud signals, incidents
- **Live server → Payouts:** needs approval → queued → sent, waiting for provider → provider says paid → matched to a statement. Large payouts wait for an admin; rejected ones return to the wallet; provider events only move a payout forward; differences from statements stay visible.
- **Safety and fraud checks (Governance):** recall finder (find orders with a dish, tell customers in the app, take the dish off the menu) and fraud signals (signals, not proof).
- **Service incidents and reviews:** new record book in Record books.
- **Data:** dry-run check of a saved data file; Reset refused while the live server is on.
- See GAP-ANALYSIS-CHECK.md for what is still open.

## Round 56 — Server alerts, risk points, statement import, backups, wider recall
- Live server gains **Alerts**, **Risk**, **Backups** tabs and a statement import in **Payouts**. Recall works across every phone, with phone push then email.
- Details and the honest list of what is still unfinished: GAP-ANALYSIS-CHECK.md.

## Round 57 — Automatic backups, restore, acknowledgement, required two-step
- Backups tab: automatic on/off, interval (1 h to a week), copies kept, Download, Restore (tested, confirmed, audited), optional second location.
- Alerts: "I am on it" and 2-hour reminders. Live server: require two-step sign-in for every admin.

## Round 58 — Breaks, on-site code, stronger fraud rules, batch tracing, scheduled and pickup orders
- My work: clock in, start break, end break, clock out, with time stamps. Admin attendance shows breaks and net hours.
- Restaurant Team sign-in: optional on-site code. Governance and Live server Risk: more rules and confirm/dismiss with a reason.
- Restaurant Settings: Ingredients and batches. Governance recall finder and Live server recall: find by lot or ingredient.
- Customer checkout: delivery or pickup, as soon as possible or scheduled. Restaurant orders show pickup and start-cooking time, with a hand-over code box.

## Round 59 — Branches, dine in, role sign-in

- **Restaurant profiles > Branches:** each branch shows its status (waiting for approval, open, paused, suspended), who added it, today's orders, open orders, lost-order rate and average prep time. Admins with the restaurant profile permission can Approve, Pause, Suspend and Reopen, each with a reason that is signed in the audit log. A strip at the top lists every branch waiting for approval across restaurants.
- **Live server > Security:** per-role sign-in rules (second step, session length, idle limit). Off by default.

## Round 60 — Seating, attendance register, fleets, caterer app
- HR > Register tab: every clock-in, break and clock-out per person; correction requests inbox.
- Fleet services page (partners): fleets, riders, suspensions, delivery tracing.
- No admin page for independent caterers yet beyond the existing verification and catering lists.

## Round 61
- HR: new "Activity log" and "Where staff sign in" tabs.
- Live server: caterer and fleet roles; fleet registry and caterer payout wallet are visible to admin.
