
## Round 78: chef "My kitchen" (from the Chef Operations reference prototype; not authoritative)
Added, with reasons:
- **Day plan** (overlap and travel-gap clashes, jobs close to start with no approved ingredient list, combined shopping list). Chefs take several jobs; double-booking and unprepared jobs are what turn into disputes.
- **Food safety records** (temperature readings judged only against limits the chef enters; mandatory note when outside the limit; hygiene check where any "not done" needs a note; probe verification reminder; incidents that close only with a written corrective action; append-only, corrections are new entries). Allergen and cold-chain safety is the core promise; dated records support the chef's case under CHEF-LIABILITY-PROTECTION.
- **Pantry** (reorder points, use-by, supplier; low/expiring alerts) feeding the shopping list: less last-minute buying, stock used before it expires.
- **Recipes and costs** (cost per portion, gathered allergens, lowest fee for the chef's own margin, version history): quotes and counter-offers that cover costs.
- **Waste log** (30-day total, biggest cause): food-cost discipline.
Not added: orders/KDS/people/company settings (already covered by the contract flow or the restaurant side).
Limits: records live in the chef's own saved data, not sealed by the server; no safety limits, margins or times are shipped (blank until the chef enters them); job ingredient lists have no quantities so the shopping list says what, not how much.
Tests: t_kitchen_store.mjs (54 checks), t_kitchen_ui.py; full store, browser suites pass.

### Round 78b: limits review of My kitchen, and the second chef prototype
Harm review of the stated limits:
- Readings with no limit set could look like "fine". Fixed: they now show "No limit set, not judged" in warning style, and the hub raises an attention item until limits are entered. No statutory figures are shipped.
- Records not server-sealed. Mitigated: readings and checks are hash-chained, so an edited or removed entry is detected and shown ("records unchanged" / warning not to rely on them). Still a device-side check, not a server seal; said so in the app and here.
- "No allergens marked" could read as allergen-free. Reworded: "No allergens marked by you. Always check labels."
- Shopping list had no amounts: wording already says to check quantities; low risk.
- Recipe cost was not on requests. Fixed: an open request shows the chef's own cost where a dish matches a recipe, and whether the fee keeps their margin (only when a margin is entered).
Added from the second prototype: recipe scaling with unit conversion (g/oz, kg/lb, ml/cup, l/cup) and a "leave by" time on on-site jobs from the chef's own travel minutes. Not added (already present or out of scope): pre/post checklists, allergen cross-check, receipts, certificate expiry alerts, SOS, dark mode, tiers; cooking step timers and multi-chef team jobs left out.
Tests: t_kitchen_store.mjs 64 checks, t_kitchen_ui.py; full store and browser suites pass.

### Round 78c: third chef prototype (larger variant of the second)
Added: traffic buffer on top of travel time for "Leave by"; workload warnings against the chef's own limits (most jobs in a day, most days in a row), with a link to availability to block a rest day; private notes about a customer under their alias (the sheet says not to record health details). All numbers blank by default, so nothing is warned until the chef sets them; the app imposes no rest or hours rule.
Not added, with reasons: voice commands and smartwatch (demo only, not built); client-chat translation (needs a translation service); sustainability score and in-season hints (invented measures, nothing to compute them from); recipe ownership/licensing states (legal terms are not for code to decide); insurer-claim flow (needs a real insurer); referral codes and career roadmap (partner referrals and tiers already exist); late-cancel compensation (already in the contract rules); large-text mode (layouts are pixel-based, a safe app-wide text scale is not done: open item); payout-failed retry (not built for the chef side: open item).
Tests: t_kitchen_store.mjs 72 checks; full store and browser suites pass.

### Round 79: two open items closed
- **Text size:** Standard, Large, Extra large in the Appearance sheet (all roles). Implemented as a scale on screen content and sheets, so layouts reflow instead of clipping; checked at both sizes for sideways overflow. Real device and screen-reader testing still not done.
- **Failed payouts:** when an admin marks a Processing payout Failed, the money returns to the provider's balance once; a returned payout cannot later be marked Paid; paid-then-failed does not return money (it already left). The payout list shows "The bank did not accept this transfer. The money is back in your balance." with a "withdraw again" link prefilled with the amount (latest failed payout only). Applies to the chef, courier and restaurant payout screens in the demo store. On the live server the return already happens in the ledger (a failed, rejected or reversed payout stops counting against the wallet); the restaurant screen now marks those payouts as returned so it shows the same message. Server test added for the restaurant case (77 server tests pass).
Tests: t_payfail_store.mjs (9), t_textsize_ui.py; full store and browser suites pass. The contrast audit still lists only initials avatars on gradient backgrounds (measured against white); no new findings from the new screens.

## Round 80: caterer Event desk (from the caterer operations prototype; not authoritative)
The prototype is mostly illustrative module cards. Added what the caterer app lacked and a real caterer needs:
- **Event desk** (Home → Event desk): upcoming events with a readiness bar; per-event checklist (menu approved and staff assigned follow from the event itself; allergen line only appears when guests have allergen rules); staff assigned from My team; costs by kind against what the caterer receives (contract price less the FoodVerse fee) giving profit and margin; a Money tab for finished events; CSV export of the event list. Reason: events fail on preparation gaps and double-booked people, and the caterer had no place to see either.
- **Clash warnings** use only limits the caterer enters (most events a day, most guests a day) plus the same helper on two events the same day; "at risk" uses a window the caterer can change (default 3 days). Warnings only, nothing blocks an event.
- **My kitchen for caterers**: the chef's food-safety records, pantry, recipes with costs and waste log now also run in the caterer app (same append-only, hash-chained records; no safety limits supplied; chef-only fields such as prep and travel time hidden).
Not added (illustrative in the prototype, or already covered): client directory and portal, quote builder (the contract and pricing flow exist), BEO and run-of-show documents, equipment register, supplier purchase orders and goods receiving, vehicle manifests, payroll inputs, branches and permissions, forecasting.
Limits: event records are the caterer's own saved data (not sealed by the server); costs count only what is entered; events have no duration, so clashes are same-day only.
Tests: t_events_store.mjs (25), t_eventdesk_ui.py; full store, browser and server suites pass.

### Round 81: the stated limits, fixed
- **Records not sealed by the server (chef and caterer kitchen records):** on a live account, "Seal with FoodVerse" sends only a fingerprint of the record chains; the server stamps it with its own clock on its tamper-evident audit log. The screen then says whether anything was added since the last seal. The server never receives the records. In the demo store (no server) the button is not shown and the device-side tamper check still applies. New routes `/records/seal` and `/records/seals` (account-private); 78 server tests; `t_seal_srv.py` proves the round trip through the app against a live server.
- **Shopping list had no amounts:** a dish that matches one of the chef's recipes now brings its own amounts, scaled to the portions on the job, minus what the pantry already holds in the same unit ("300 g more"). Ingredients with no matching recipe still have no amounts and the sheet says so.
- **Clashes were same-day only:** the caterer can enter a usual event length and setup time; events on the same day are then checked for time overlap. Blank keeps the old same-day check.
- **Profit counted only entered costs:** an event with no costs now says "profit is not known" instead of showing revenue as profit, and the Money tab leaves such events out of the total and says how many.
Still open and not fixable from here: real device and screen-reader testing; event records (checklist, staff, costs) stay private to the caterer and are not sealed, since they are working notes rather than evidence.

## Round 82: ideas from the chat notes, the safety test workbook and the roadmap file

Those three files were treated as unverified. Each idea was kept only if it fits what a solo chef or caterer can do with the data already in the app, and only if it can be built and tested without hardware, regulator advice or a team.

### Added (with the reason)
| Idea | What was built | Reason kept |
|---|---|---|
| Receiving log with lots (roadmap B1, workbook TR-05) | Deliveries tab: item, supplier, lot, arrival temperature (checked against the chef's own cool-box limit), accept or reject with a reason, optional stock top-up. Missing label gives a lot number made here, marked lower confidence | A recall cannot be answered without lot capture. Cheap once the pantry exists |
| Over-limit delivery cannot be accepted | Refused with "reject it"; rejecting needs a reason | Matches the workbook rule that a breach cannot be silently accepted |
| Quarantine (TR-03, TR-04) | Put on hold, release, discard. Each needs a note; discard needs a second tap. A held lot cannot be taken from the pantry and the attempt is logged | Quarantined lot usable is an S1 in the workbook |
| Where was it used (roadmap trace) | Estimate from job ingredient lists and saved recipes, labelled as an estimate | Jobs do not store lot numbers, so a true trace is not possible and the screen says so |
| Supplier scorecards (F13) | Rejection, late, label problems, average temperature. Under 5 deliveries shows "too few to judge". A backup is suggested only against a floor the chef sets | Counted records only; no invented thresholds |
| Cross-contact prep order (F4) | On Day plan, for jobs with protected allergens: allergen-free dishes first, then the rest; a dish with no saved recipe is treated as containing; clean-down pass/fail is recorded and prep is shown as blocked until a pass | Real allergen gain; planner only suggests |
| Event safety passport (F1) | Chef reviews counts, adds a note if open points exist, signs. Customer sees counts, open points, note and a reference. No staff names or guest health details. Live server: POST and GET `/contracts/:id/passport`, provider signs, customer on that contract reads | Most visible trust feature; built from data that exists |
| Day replay (F7) | Ordered list of that day's records | Read-only view of existing records |
| Records pack (Spec A, F16) | Readiness issues, limits, readings, checks, clean-downs, incidents, with a SHA-256 fingerprint; verify button; save as a file | Lets a chef show records quickly; tamper shows as a mismatch |
| Temperature rules from the workbook (TC-03, 04, 05, 09; AU-01, 02, 03) | Boundaries inclusive, °F entry converted exactly and stored in °C with what was typed, comma decimals, range check (-40 to 250), clear error text; an out reading keeps the asset flagged until a later reading is within limit; recorded-by name on entries; first mismatching record id shown | Direct, testable S1 and S2 cases |
| Near-miss pattern line (F6) | One line when the same incident kind appears twice or more in 90 days | Small and honest; no blame views |

### Found while testing
- A hold and a release saved in the same millisecond could read as still on hold. Fixed by reading the newest entry by position, not by time.

### Discarded (with the reason)
- Table QR, cold-chain tracker, venue digital twin, heatmap, learned scaling, hold lab, menu risk score, safe-swap: need guest intake, hardware or months of data; high risk of false confidence.
- Paper scanning, donation matching, micro-lessons, Bluetooth probe, fridge sensors, PIN or badge quick-switch, offline sync conflict screens, regional templates, shareable inspector links: need hardware, partners, legal advice or a team.
- Roadmap, cost, staffing and sprint tables: planning material, not app features.
- Guest intake form (Spec C): a larger separate feature with consent and retention rules that need legal wording first.

### Honest limits
- Lot numbers are typed by hand; no scanning. When stock is used, you can pick the job, which makes "where was it used" exact for those uses. Uses with no job picked, and food made before this, are still estimated from names.
- The passport and pack are the maker's own records, not an inspection or certificate. The reference shows later edits to the text, not that the records were true when written.
- In live mode the customer reads the passport only for a contract the server knows; demo mode keeps it on the device.
- Quarantine is on the device that records it; there is no multi-device list or stale-list warning.
- Stale-reading refusal, cooling clocks, hold timers and supersede-only guest records from the workbook are not built.
- No real-device, glove, glare or screen-reader testing was done.

### Round 82 follow-up
- Using stock can now name the job, so a recall check lists those jobs as exact and the rest as estimates (tested).

### Round 83: the five limits from Round 82
| Limit | What was done | What it does not do |
|---|---|---|
| Hold list across devices | Live accounts: "Update hold list" sends this device's hold, release and discard entries and receives the others. Entries merge by id, never overwritten; a hold wins a same-moment tie. A device that has never seen the lot gets a stub record so the hold still applies. A warning shows when the list is older than the chef's own number of hours (empty means 12). Server: `POST /records/holds`, per account, validated. Tested against a real server with a fresh second device | It is a manual or on-open update, not a live push. Demo mode stays on one device |
| Cooling clock | Cooling tab: start a batch, log stage 1 and 2 with a temperature. Limits (minutes and °C for each stage) are the chef's own and blank by default; with none set, stages are logged but not judged. The limits are copied into each batch, so a later change does not rewrite it. Deadlines come from saved times, so closing the app or changing device does not reset them. A late or too-warm stage needs a note, and the batch is blocked from being packed until the chef records discard or accept with a reason. Boundaries tested (exactly on the limit passes, one second over is late) | No alert while the app is closed (a web page cannot ring). It is shown on opening and in the attention list. Uses the device clock |
| Stale readings | The chef can set the oldest a typed reading may be. A reading taken longer ago than that is refused. "Taken how many minutes ago" is stored with the reading | There is no probe in the app, so this covers typed readings only. No Bluetooth probe |
| Lot scanning | A "Scan the label" button uses the browser's built-in barcode reader and fills the lot field. It is hidden where the browser has none. Typing still works | Not tested with a real camera or a real label from here. Whether it reads a given label depends on the phone and the label |
| Real-device testing | Phone and tablet emulation (iPhone SE, Pixel 7, iPad Mini): touch taps, no sideways scroll, controls at least 40 px tall, saving offline and after a reload | Emulation is not a physical phone. No gloves, glare, wet hands, slow older hardware or screen reader |

Found by the phone-size check: the Safety tab bar had grown to six tabs and the last ones were cut off on a phone. Tab bars with more than four options now wrap onto two rows with 44 px buttons (this applies to every such bar in the app; the full regression passed).

### Still open
- Real-phone and assistive-technology testing, real-camera scanning, closed-app alerts, live push of the hold list.

## Round 84: one box style for headings and their content
The "Seating" box on Dine in and tables (heading, hint and content in one bordered card) is now a shared component (`Box`), and the screens where a heading floated above loose content use it.

Changed to the box style: Restaurant profile (Business, Contact), Payouts history (restaurant, chef, courier), Chef Earnings (Paid jobs), Wallet (Add money, History), My work (every section), Attendance register and badge check, Batches and recalls (four boxes), Partner (Your outlets, Payouts, Documents), Emergency contact card, and in My kitchen: Cooling (Start a batch, Batches), Deliveries (Suppliers, Recent deliveries), Reports (Ready for an inspection, Event reports). Cards inside a box are shown as lighter inner panels so they do not look like boxes in boxes.

Left as they were: customer home and browse headings (they sit above scrolling rows of cards), dashboard headings above request cards, and the bold headings inside single cards that already hold their own content. Tab bars with more than four options wrap onto two rows (Round 83).

### Round 84 follow-up: loose text
A scan of every provider screen for text outside a box found and fixed: empty states (now in a soft box with a smaller icon, everywhere), standalone notes (new `Note` box: Documents, recipes margin note, records-unchanged line, services note, caterer listing note, job tick note), Chef Earnings fee note (now in the Paid jobs box), the caterer team list and Add a helper form (now boxes), and the chef dashboard "No active jobs" line. Banners and page subtitles were left as they are. Screens opened only through sheets or later steps were not scanned.
- Attention centre: the "30 days" chip ran past the edge of the Sound alerts card. The chip row now wraps, and the card uses the box style with its hint under the title. A scan of every screen for any element sticking out of its card found nothing else.

## Round 85: chef online service can use a courier once the food is ready
Before: in a live (server) account, "hand to courier" only flipped the job to "delivering" and nothing was ever offered to a courier. The demo made a delivery job but skipped automatic rider offers.
- **Live server:** sealing the meal now creates a real delivery job (pickup = the chef's kitchen address, drop = the customer's saved address sent when they hired). Couriers are offered it automatically like any order (best match first, then the pool). The chef never sees the drop address or the delivery code; the courier needs the chef's collection code to collect and the customer's code to deliver. A correct delivery code closes the chef job as delivered. If the chef marks it delivered themselves, the open delivery job is closed.
- **Call again:** if no rider takes it, "Call a courier again" re-opens the same job (never a second one); refused once a rider has it.
- **Chef screen:** a Courier box shows searching / offered to all riders / who is coming plus the collection code / collected and on the way.
- **Demo:** same offers and recall; the old 6-second simulated hand-off in server mode is removed.
- Tests: server 82 pass (2 new), store (10 checks), browser flow t_chefcourier_ui.

### Round 85 follow-up: the limits
- **Who pays the courier:** the contract already charges the customer a delivery amount on online jobs (₦1,500). The rider is now paid exactly that, from the contract's held money at the moment the customer's code is accepted. The flat FoodVerse-paid fee is gone. The payment is a ledger entry on the contract, so the escrow check still balances and the confirm step does not pay it twice (tested). The chef is never charged. If the customer later disputes, the rider's pay is not clawed back, since the delivery happened.
- **Demo collection code:** the demo chef job now has a collection code like live, and the courier must enter it (the simulated courier enters it for itself).
- **Status updates:** the chef's screen refreshes the courier job every 2 seconds while a meal waits, instead of on the 4-second general sync.
- **Stale test:** `t_e2e.py` fixed (tab name, collection code) and passes.
- Still true: no real riders or phones; courier job bonuses (peak, tip) do not apply to chef meals; the delivery amount is a fixed ₦1,500 not distance-based; closed-app push for a chef is not built.

## Round 86: courier rate card, distance pay, chef alerts (steps 1 and 2 of the courier payment plan)
**Built**
- **Rate card (step 1).** `src/data/ratecard.js`, shared by app and server. Pay = base + pay per km, never under a minimum or over a maximum, with a distance cap. A separate customer charge band (base + per km, min, max) sets the delivery charge on online chef jobs. Also: road factor, estimate distance for a missing location, and a top-up cap. Admin console, Fees and settings: "Courier rate card" with a try-a-distance calculator (shows rider pay, customer charge and what FoodVerse keeps or tops up), validation, a reason note, and a version history. Each save is a new numbered version; jobs keep the version they were quoted with. Server: `GET /rate-card` (anyone signed in), `POST /admin/rate-card` (admin only, validated, audited).
- **Pay calculation shown to the rider (step 2).** The quote is worked out when the chef calls a courier, from the kitchen point to the customer's address point. Riders see "How this is worked out" (base, distance, minimum, any limit) before accepting, and again on the finished job with bonuses. The quote is already limited to what the job can fund, so the amount shown is the amount paid.
- **Distance charge for the customer.** The hire screen prices online delivery by distance and says when it is an estimate. The server recomputes the charge from the rate card and ignores silly distances.
- **Who funds the rider.** The customer's charge pays first; if the quote is higher, FoodVerse tops up to the card's cap; a charge above the pay is recorded as delivery margin. Margin and top-up are ledger entries and the escrow check still balances. Bonuses stay FoodVerse's.
- **Chef kitchen location.** Profile has a Kitchen location button (device GPS). Without it the estimate distance is used and the job says so.
- **Closed-app alerts for the chef.** Web push to the chef when a courier accepts, when the meal is collected, when it is delivered, and when nobody has taken it after 6 minutes (re-sending after "Call a courier again").

**Improvements beyond the plan**: pay split with a visible margin and a hard cap on top-ups; the chef never sees the drop point or delivery code; the old fixed ₦1,500 and the stale 5.1 km demo distance are gone; tests for the card maths, versions, funding, push and escrow balance (server 85 pass, plus store and browser tests).

**Not built / limits**
- Distance is straight-line GPS times a road factor, not road routing. A pickup-leg payment (rider to kitchen) is not built: the app only knows the rider's position during a delivery. No vehicle-type or zone rates, and peak/waiting/milestone bonuses stay in the existing Courier bonus rules, not the card.
- Push needs the chef to allow notifications on that device, and the browser's push service to deliver. Not tested on a real phone. Demo mode has no server, so no push there.
- The hire and dispatch screens' server payloads match the API tests, but I did not run a full browser session against a live server for this round.
- Steps 3 onward of the payment plan are not built: daily bank payouts, bank-name verification, disputes, COD reconciliation, incentives, two-person approval. Money to the kobo: done in Round 90.
- Chef job statuses refresh every 2 seconds while a meal waits (a poll, not a live push).

## Round 87: conditions in pay, address at booking with pay-the-difference, richer cases, speed-ups
**Built**
- **Conditions now change pay and charge.** The rate card has night hours, bad weather (switched on by the admin when it applies), large orders (from N portions) and named areas (address contains a place name). Each adds a line to the rider's pay and a matching line to the customer's delivery charge. The server works out both from the booking's time, address and portions, itemised, and the admin can edit all of them with a live "try it".
- **Rider-to-kitchen pay.** When a rider accepts a chef's meal and shares their position, the empty trip to the kitchen beyond a free distance is paid (limited to what the job can fund). Not shared = no trip pay, and the job says so in its lines.
- **Address at booking.** An online booking now needs a delivery address with a map point (pin with the phone's location, or add a new address on the spot). The chef saves the kitchen's map point once; from then the server measures the distance itself and ignores a customer-sent distance. The booking shows the charge line by line.
- **Moving the address.** The customer can change it from the booking until the rider has the meal. Farther: the extra charge is opened as a payment first and nothing changes until it is paid. Nearer: the difference is refunded. The contract fingerprint, escrow and trail are updated (DROP_CHANGED), and an open courier job is re-quoted and the rider told.
- **A real fix found on the way:** extra payments on a contract (a dearer chef fee or a farther address) were never opened with the payment provider, so with a real provider they could not complete. They are now.
- **Cases.** Every case lists its people (customer, chef, courier, restaurant found from the order or booking number; add anyone), with tap-to-call numbers. Staff can log calls (direction, outcome, minutes, notes), send in-app messages that reach the person's phone with a reply thread, record SMS, WhatsApp or email sent or received, and attach evidence notes. One timeline shows everything anyone did: staff actions, messages, calls, department steps, notes, and the linked order's and booking's own steps, filterable. Each person shows attempts, last try and whether they have been heard from. The first-response clock starts on the first outbound contact. Closed cases refuse edits.
- **Speed-ups.** Background syncing stops while the tab is hidden and runs at once when it returns.
- Tests: server 87 (2 new), store tests t_changedrop_store and t_cases2_store, browser t_cases2_ui, t_ratecard_ui extended.

**Not built / limits (honest)**
- Distance is still straight-line GPS times a road factor, not road routing. Road routing needs an outside routing service, which this environment cannot reach or test; it is not built.
- Phone calls are not placed from inside the app: the number is a tap-to-call link and staff log the outcome by hand. SMS, WhatsApp and email are records of what staff sent or received elsewhere; only the in-app message is actually delivered by FoodVerse.
- Push, the rider's position sharing and the map pin still need a real phone and permission; none of it was tested on a device.
- Vehicle-type rates, peak and waiting bonuses on chef meals, daily bank payouts, bank-name checks, disputes, cash-on-delivery, incentives and two-person approval are still not built. Money is whole naira.
- The chef's job status is polled every 2 seconds while the tab is visible, not pushed live.
- No full browser run against a live server for the new address screens; the server and store paths are tested separately.

## Round 88: road routing, live-server proof, kitchen point to the server
**Built**
- **Road routing (optional).** Set `FV_ROUTE_URL` to any OSRM-compatible service and the server uses real road distance for the booking charge, the address-change charge, the courier's pay and the rider-to-kitchen trip. It waits at most 2.5 seconds, remembers repeat lookups, and on any failure (not set, slow, no route, offline) falls back to straight-line times the road factor, so a booking never waits on it. A customer cannot send their own distance or "routed" flag. Tested with a stand-in routing service: success, cache, outage and "no route".
- **Kitchen map point reaches the server.** Saving the kitchen location in the chef app now also saves it on the server (before, only the phone knew it). The booking draft now carries the address's own map point, so the server measures from it even when the hire screen never computed a distance.
- **Customer address screen shows the server's figure** (road distance and exact charge) when a server is connected; the local estimate remains in demo mode.
- **Live-server browser run** (`t_drop_srv.py`): chef saves kitchen point, customer gets a server quote, books, then changes to a farther address; the server's price, distance, zone line and trail entry all match and the extra payment completes.
**Still not done (honest)**
- Routing has only been run against a stand-in, not a real OSRM or hosted routing account (none reachable from here). The first-step hire screen's preview still uses the local estimate; the booking itself and the address-change screen use the server's figure.
- Everything listed under Round 87 limits that needs a real phone, a bank or a payment provider account: push on real devices, rider position sharing and the map pin on a device, daily bank payouts, bank-name checks, disputes, cash on delivery, incentives, two-person approval, vehicle-type rates, kobo precision, and live push for chef job status (still a 2-second poll while the tab is visible).

## Round 89: live push, vehicle rates, weekly-target bonuses, two-person rate card approval
**Built**
- **Live push for job status.** The server keeps one event stream per open app (opened with a one-use 30-second ticket, so no sign-in token goes in the address) and tells every connected app the instant anything is saved; the app then fetches what it is allowed to see through the normal checked routes. The stream carries no data. While it is open, the 4-second and 2-second polls slow to a safety check; if it drops, the polls carry on. Tested on the server (ticket, one use, nudge on save) and in a real browser against a live server.
- **Vehicle-type rates.** The rate card has a percent adjustment of the distance pay for Bicycle, Motorbike, Tricycle and Car (defaults -10, 0, +15, +30; the customer is not charged for it). The rider tells the app what they ride (the courier app now also offers Tricycle; the server stores it) and the line is added when they take a chef's meal, within what the job can fund. Older saved cards without the field are treated as no adjustment.
- **Weekly-target bonuses.** The rate card has up to five tiers (for example 15 deliveries earns ₦1,500, 30 earns ₦4,000) over a window of 1 to 31 days. When a rider's finished deliveries reach a tier, FoodVerse pays that tier once per window, as its own ledger line shown on the rider's earnings. Off by default; the admin turns it on.
- **Two-person approval of rate card changes.** When another admin who may approve fee changes exists, saving the rate card sends it for approval and nothing changes until that other admin approves it (the same approvals desk and rules as fee changes: you cannot approve your own request, a changed request is void). A lone admin still saves directly. The admin editor says so.
- Admin editor covers vehicles, target on/off, window and tiers.
- Tests: server 90, store t_vehicle_store, browser t_ratecard_ui extended, t_drop_srv extended with the stream check.
**Not changed, with the reason**
- Amounts in kobo: converted in Round 90 (below).
- Not verified on a real device or with a real bank/payment account: push, position sharing, the map pin, bank payouts, bank-name checks, cash on delivery, disputes.


## Round 90 — amounts in kobo
**Built**
- Money is now naira with up to two decimals, and every sum, difference and comparison goes through whole kobo (`src/data/money.js`: `kobo, r2, addM, subM, sameM, ltM, parseMoney, fmtM`), so 0.1 + 0.2 style drift cannot put the books out.
- Server: wallet balance and ledger check, escrow held/refunded/paid fields, escrow audit and reconcile, bank-statement import (keeps kobo), payment verification (kobo from the provider), commission, discounts, restaurant and platform splits, fees, split refunds (₦1 to the held amount less ₦1, in kobo), top-ups and change-address differences.
- App: wallet balance, top-up limit checks, withdrawals, refunds, cancellation keep amounts, and display (kobo shown only when an amount has them, e.g. ₦1,525.50).
- Typed or imported amounts with more than two decimals are refused, never silently rounded.
- Tests: server `money.test.mjs` (3), the `kobo:` API test, store `t_kobo_store`.
**Kept whole on purpose**
- Menu and delivery prices keep their deliberate ₦10/₦100 rounding; promo values and caps, incentive tiers and rate-card amounts are set in whole naira.
- Some older admin forms (hr/meetings balance sheet lines, fee overrides) still take whole naira only; they accept fewer values, they do not lose precision.
**Not verified**
- Real bank statements and a live payment provider returning kobo; push, position sharing and map pin on a real device; bank payouts, disputes, cash on delivery.

## Round 91 — hire plans: each day its own time, size and menu; date picker layout
**Built**
- In a Custom dates plan every chosen day can have its own time, guests (or portions, on online jobs), hours and menu. Duration and permanent plans offer the same through "Set time, portions or guests or menu for single days". Anything not changed follows the main booking.
- Each day becomes its own contract with its own price and escrow; the step-1 total and the review step add the days up, and review lists every day with its time, size, menu and price. Live-server mode sends each day's own settings.
- Start/End date pickers are stacked so they no longer overlap on a phone.
- Tests: browser `t_planday_ui` (layout checks, per-day edits, review, signing, contracts keep their own time, size and menu).
**Limits**
- Dishes per day come from the chef's specialties and the dishes already on the main menu; a brand-new dish is added on the main menu first.
- The delivery charge on online plans uses the main booking's address for every day.
- Not checked on a real phone; checked in a phone-sized browser view.

## Round 92 — long balances no longer overflow
- Chef dashboard balance card shows a short form (₦123.46M) when the figure is too long for its card; the Earnings screen shows the exact amount and the figure shrinks to fit. Courier and caterer balance figures shrink the same way.
- Test: browser `t_chefbalance_ui` (₦123,456,789.55 on both chef screens, nothing wider than its card).
- Not checked: the restaurant and admin balance lines were not stress-tested with huge amounts.

## Round 93 — meal planner and calendar, per-day dishes, phases, plan changes with notice
**Built**
- **Any dish, any day.** Every day of a custom, duration, phased or permanent plan can have its own time, portions (or guests and hours) and dishes. The customer picks from the chef's list or types any dish; typed dishes are marked for the chef to confirm when they accept.
- **Meal planner and calendar** inside the hire screen: Month, Week, Year and List views. Each planned day shows its price; the list and week views show the running total ("so far"); month and year views show monthly subtotals; a totals box shows days planned and the whole-plan price. In a custom plan, tapping empty calendar days adds them.
- **Copy tools.** "Same for every <weekday>" and "Same for every day". For a permanent role this stores a weekday pattern that is also used by every monthly renewal.
- **Dish prices.** A chef can price a dish above their standard rate (`dishRates`, extra per portion or per guest). Each day's price adds those extras, so the plan total is the sum of what each day's food costs. Seeded for Chef Amaka (Grilled fish, Allergy-safe baking) and Chef Tunde (Beef suya, Jollof party trays). Dishes the chef has not priced add nothing until the chef counters.
- **Phases.** "In phases" lets the customer set up to 12 phases (each a duration or custom dates, up to 31 sessions, 366 in all, so a whole year fits), each with its own meals. Signing books and pays only phase 1; later phases show their estimate and are booked and paid one at a time ("Book and pay this phase"), and the chef answers each phase like a plan.
- **Changing a booked plan.** "Change meals, times or phases" opens the same planner on the booked plan. A booked day can change meal, time and size, or be skipped, up to 48 hours before it starts; the new price applies, the difference is held (or refunded) by FoodVerse, and the editor shows the amount before anything is applied. Days inside the notice period are locked with the reason shown. One locked day refuses the whole change so nothing half-applies. Later phases can be changed, added or removed freely until they are booked.
- **Live server.** Phased plans, adding a later phase to the same plan, and a `changeSession` action (customer only, same notice rule, pay-the-difference step through the payment provider, skip refunds in full).
- Tests: store `t_mealplan_store`, browser `t_planday_ui` and `t_mealplan_ui`, server "phased plans on the server".
**Limits**
- Chefs cannot yet edit their own dish prices in the app; they are set in the seed data.
- In live-server mode a change that raises the price asks for payment one day at a time; if the payment is not completed, the days already changed stay changed and the message says how many.
- Live-server mode for this round is proven by the server test, not by a browser run against a live server.
- A chef who has already accepted does not re-sign a changed day; they are notified and prices follow their published rates.
- The delivery charge on online plans uses the main booking's address for every day.
- Not tried on a real phone; checked in a phone-sized browser view.

## Round 94 — dish prices follow what is chosen, who eats what, one-tap day editor, delivery address drives the courier price

What was asked and what now happens:
- **Price follows the meal.** A dish the chef has not priced is given a guide price ("est.") from its kind; a dearer or cheaper dish moves the day price, the plan total and the held amount. The chef sees the estimate and can confirm or counter it. Chef-set dish prices still win over estimates.
- **Four people at home, different portions.** A booking and each plan day take "how many portions of each dish" (for example Jollof ×2, Ofada ×1, Soup ×1). The total portions, the price and the chef's cooking list all follow those numbers.
- **Planner opens in one tap.** Tapping a day opens its editor straight away and scrolls it into view; adding a day outside the plan is a labelled "Add this day" button.
- **Delivery address is the address charged.** The address picked or typed is the one the courier charge is worked out from. An area name gives a guide point; a pasted map link or coordinates, or "use my current location", gives an exact one. The price screen says whether the distance is exact or from the area.
- **Deliver to someone else.** An address can carry a recipient name and phone. They go on the booking and appear to the courier as a note.
- **Changing the address later.** The new address is re-priced. A dearer one is taken from the customer's wallet and the change is refused, with the exact shortfall shown, if the wallet cannot cover it. A cheaper one credits the difference to the wallet. Same rules on the server (wallet debit or credit inside the same transaction) and for changed plan days.
- Server quote now includes the menu, so quote and contract agree.

Honest limits:
- The area guide point is approximate until an exact point is set; the chef's kitchen needs a saved point for an exact road distance.
- Dish estimates are guides, not quotes. Chefs cannot yet edit their own dish prices in the app.
- Different delivery addresses for different days of one plan are NOT built; a plan uses one address.
- The recipient shows to the courier; the chef's request card does not show it yet.
- Live-server paths are proven by server tests, not a browser run against a live server (except the delivery-address change).
- Real phone location, map pin, real routing account and bank payouts are not tried.

## Round 95 — the Round 94 limits, closed where they can be closed from here

- **Waiting at the kitchen is the kitchen's cost.** The waiting part of a rider's pay is now taken from the restaurant's payout (restaurant orders) or the chef's fee (chef bookings), capped at what that kitchen would earn. FoodVerse funds no waiting pay. The rider's statement says "paid by the kitchen". Proven on the server: the restaurant receives exactly the wait pay less on a delayed order.
- **Different delivery address on different days of one plan.** Each day (new plans, later phases, and booked days in the plan editor) can use any saved address. The day is priced from its own address and carries its own recipient. Changing a booked day's address uses the wallet rules: a dearer address is taken from the wallet and refused with the shortfall if the wallet cannot cover it; a cheaper one is credited. Plan changes (meals, times, skips) are now wallet-funded in the same way.
- **Kitchen map point.** A kitchen with no saved pin gets a guide point from its area, flagged "about" in the price. The chef can paste a map link or coordinates to make it exact.
- **Chef dish prices.** The chef edits what each dish adds or takes off per portion (Profile, "Dish prices"). The server stores them and prices every booking and quote from them. Dishes the chef has not priced stay guide estimates.
- **Recipient on the chef's request card.** The chef sees who the meal is for (name only; the phone and address stay with the courier). Quantities per dish show on the card.

Still not provable from here (needs real devices and real accounts): phone GPS permission and accuracy, a real map pin on a device, live road-routing account results, and real bank payouts. The server falls back to its stored kitchen point; a live chef with no saved kitchen point still gets an estimate until they pin it.

## Round 96 — sign-up uploads, HR-assigned support access, calmer Hire-a-chef

- **Sign-up and partner file uploads.** The picker is now a label with a transparent file input laid over it, so tapping it opens the phone's file chooser reliably (the old hidden input did not on some browsers). Each file shows "Reading…", then "✓ name · KB". Images are shrunk; small PDFs are kept; large PDFs keep their details only, with a note; wrong types, empty files, HEIC and files over 5 MB give a clear message under the card. Continue waits while a file is still being read. The same picker is used in the partner documents screen, the renewal sheet and the courier proof-of-delivery photo. Proven with a browser test (programmatic file selection). Not tried on a real phone file chooser.
- **HR-assigned customer service role.** HR's staff profile now has an Access card: HR picks an admin role for a staff member; this raises a request that a second admin approves (the existing two-person rule). After approval the person signs in to the admin console and sees the role's screens ("Service command centre", "Support desk") and not the finance settings. Proven with a store test and a browser test.
- **Hire a chef, step 1.** Four numbered blocks (Online or On-site, When, How many, Where). Date and time are stacked on phones. Contract window details are folded away. A single banner lists what is still missing. No feature was removed. Steps 2 and 3 (menu, rulebook) are unchanged.
- **App sweep.** Every jump-menu screen was opened with no console or page errors; a click-everything pass was also run.

Still not provable from here: real phone file choosers, phone GPS, map pin, live routing and real bank payouts.

## Round 97 — partner sign-up has no password; approval sends a working "choose your password" step

- **No password at application.** The partner form no longer asks for a password (it clashed with the "temporary password" the next page promised). The page now says a link to choose one follows approval.
- **Approval email, in the demo.** The demo address cannot receive mail, so the approval message is shown on the applicant's status page ("Approved. Your email has arrived") with a "Choose my password" button. Trying to log in after approval also offers the same button. The admin no longer sees or hands over any temporary password.
- **Choose password, then signed in.** The applicant picks their own password and lands in their app. Proven with a browser test (apply, pending message, approve, choose, signed in).
- Limit: a live-server restaurant login still needs a real password-sync route to take the chosen password; until then the chosen password applies in this app only. Real email delivery is not connected.

## Round 98 — meal planner: one portions story, no repeated dish picking, times beside dates, better price guesses

- **Portions that tally.** In a plan, step 1 now says "Usual meals per day" and explains that each day starts with it and any day can differ from the planner. A day shows "Portions on this day" and a one-line tally (portions, dishes). When the household splits meals by dish, step 1 shows the split ("3 × Jollof, 1 × Egusi") with "Change the split" and "Same for every dish" instead of a second stepper that silently threw the split away. Changing the total no longer wipes a split.
- **No second round of dish picking.** Dishes chosen in the planner are listed on the Menu step (date, time, dishes) with "Change in the planner". The specialties and "add your own dish" box fold away under "Add dishes to every day".
- **Time beside the date.** Day heading, week and list views, and the month cell all show the time with the date.
- **Price guesses for typed-in dishes.** A dish that shares its main word with one the chef already priced takes the chef's price; otherwise the rule-of-thumb figure is scaled by how this chef's prices compare. Still marked "est.", and the chef confirms or counters it when accepting. The server uses the same rule.
- **Wording.** "I supply them" no longer overflows ("Chef buys" / "I buy them" with an explanation underneath). The status code "ing sub" now reads "Ingredient list to approve" (the chef has sent the ingredients for you to check).
- Not changed: chef counters to a dish price are still agreed at accept time, not live.

## Round 99 — dishes agreed in the chat are priced, tallied and paid for

- **Dishes in the chat.** The booking chat now opens with "Dishes in this order". The customer types a dish they agreed with the chef (or taps one of the chef's specialties), sees "Adds ₦X, new total ₦Y" before confirming, and taps "Add and pay". Each dish can also be removed.
- **Price and payment stay in step.** The order price is recomputed from the chef's rates (a typed-in dish uses the chef-calibrated guide, labelled as a guide the chef can counter). The held payment rises by exactly the difference, taken from the wallet. If the wallet is short, the change is refused with the shortfall and nothing changes. Removing a dish returns the difference to the wallet. The contract record logs each change, the chat shows a note, and the chef gets a notification.
- **No back door.** A dish typed only as a chat message is not charged, and the panel says so. Only the customer can change the order, and only while the change notice period (the existing rule) allows it. The live-server mode uses the existing server "change session" action, which recomputes the price on the server and collects any difference.
- Not built: the chef cannot yet set a different price for one added dish inside the chat; they can counter through their dish rates, and later changes follow the new rates. Live-server path not exercised against a running server in this round.

## Round 100 — chef-blocked days cannot be picked; "add to every day" now works

- **The chef's real availability reaches the customer.** Before, the chef's own weekly days and blocked dates stayed in the chef app, so the customer found out only at the end ("Remove those days"). Now the chef's account days and blocked dates are part of the chef the customer sees.
- **Blocked days cannot be picked.** In the planner's month and week views, days the chef cannot take are greyed out, struck through and disabled ("chef not available"). In the date pickers the day list marks them "(off)" and cannot be selected; choosing a month or year that lands on one moves to the next open day. A single-day booking whose date becomes unavailable moves to the next open day. A range plan skips blocked dates by itself. The old end-of-flow "remove those days" message remains only as a safety net and now also names blocked dates.
- **"Add dishes to every day" replaced.** It edited a base menu that days with their own dishes ignore, so it did nothing. The Menu step now has "Add a dish to all N days": type a dish or tap a specialty and it is added to every planned day on top of that day's own dishes (skipped where already present), with the day prices updated. The old picker still appears when no day has its own dishes.
- Limit: the live server does not yet receive the chef's blocked dates, so a blocked date is enforced in the app but the server would still accept it if the app were bypassed.

## Round 101 — chef prices every new dish; availability first; "same dish every day" in the planner; one portion by default

- **Every new dish gets the chef's answer.** A dish that is not on the chef's list shows a suggested (guide) price. The chef's request page and job page show "New dishes to price": confirm the suggestion, enter their own price per portion, or say "I do not cook this". The chef cannot accept or counter the request while a new dish is unanswered.
  - **Confirm:** the price is locked to the dish and the booking price does not change.
  - **Own price:** sent to the customer, who sees "Chef named a price" and chooses Accept (the extra is taken from the wallet, or refused with the shortfall if the wallet is short) or Remove dish. The booking price changes only when the customer accepts.
  - **Does not cook it:** the dish comes off the order, the price drops and the difference goes back to the wallet. The customer cannot add that dish back.
  - **Plans:** an answer applies to every session of the plan that has the dish. Each step is written in the chat, the contract record and a notification.
- **Availability first.** The chef's days off and blocked dates are shown on the chef's profile, in a note at the top of the booking page, and are unpickable in the planner and date pickers (Round 100).
- **"Same dish on every day?"** now sits in the meal planner itself, above the calendar, so customers see it before picking days one by one. It is removed from the Menu step.
- **Portions default to one**, with "Reset to 1" beside the usual-portions stepper and each day's stepper when changed.
- Limits: dish pricing is built for the in-app bookings; live-server bookings answer "not available yet" and are not gated. The "reset" request was read as "default to one, with a reset-to-one control"; tell me if you meant something else.

## Round 102 — capacity, planner time, weekday feedback, folded list, portions

- **Chef "booked" refusal.** Cause: a day was treated as taken after a single order. Availability is now capacity-based: each chef sets "Most orders per day" (1-50, Avail page). A date becomes unavailable only when that many live orders exist on it; it is then greyed in every calendar, skipped by ranges, and refused at submit/sign with a plain message. The card warns that taking more than you can handle may attract a penalty.
- **Same dish on every day** card now has a delivery-time selector applied to all days.
- **Same for every {weekday} / every day** now confirms ("Done. N days … now have this meal, time and portions").
- **Dishes you already chose** (step 2) is folded by default: constant meals once, up to 3 edited days, "Show all N days" unfolds a scrollable full list.
- **Portions:** a day opened for editing for the first time starts at 1 (plan.seen remembers it); "Use the usual N" restores it; unedited days keep the usual number.
- Tests: t_capacity_store.mjs, t_planner2_ui.py.
- **Limits:** no automatic penalty is applied for exceeding capacity (warning text only); the live server does not receive blocked dates or capacity; the old weekday-dependent t_mealplan_store failure remains.

## Round 103 — closing the Round 102 limits

- **Automatic penalty.** A chef who drops (declines) an order they had already accepted now gets a strike recorded automatically (by "system", visible in grades, 90 days, same weight as an admin strike). Declining a new, unaccepted request is not penalised. The server records the same drop in `chefPenalties` (GET /chef/availability). The chef's capacity card now states this instead of a vague warning.
- **Live server knows availability.** New `POST/GET /chef/availability` stores weekly days, blocked dates and the daily cap per chef. Single bookings and plan sessions are refused with a clear message for blocked, off-day or full dates. The app pushes changes whenever the chef edits days, blocked dates or the cap.
- **Old failing test fixed.** `t_mealplan_store` compared against a recomputed date; it now uses the booking's own date.
- Tests: extended `t_capacity_store.mjs`; new server test (95 pass).
- **Still not fixable from here:** real phone behaviour, GPS accuracy, real bank payouts and real email delivery need real devices/keys. The strike is automatic but an admin can still void it; no money penalty is charged.

## Round 104 — partner sign-up details, separate chef accounts, kitchen role setup

- **Restaurant profile.** Cuisine, address and CAC entered at sign-up were collected but never saved on the application. They are now stored and the approved restaurant's profile starts with name, cuisine, address and phone. Accounts opened before this fix are filled at next login: only blank fields, cuisine recovered from the application summary, phone from the application, address falls back to the area (the exact street address of older applications was never saved and cannot be recovered).
- **Chef accounts.** The chef app was hard-wired to the demo chef Amaka, so every chef login opened her data. Each approved chef now gets their own listing (id `ch-…`), balance, bank, days, documents and settings (kept per account, like restaurants). Offers, kitchen safety records, job lists, insights and profile edits follow the signed-in chef. A chef account created before the fix is linked to its own profile at next login. New chefs are hidden from "Hire a chef" until they save their rates.
- **Rates, hours and terms.** New "Rates and hours" card (price per portion, per hour at the customer's home, travel, earliest start and last delivery time; weekly days for kitchens) for chef accounts (Availability page, with a prompt on the dashboard) and for a restaurant kitchen that turns on chef jobs (Settings → Services). Booking time lists now follow the chef's hours. Catering from a kitchen has its own setup: price per guest, smallest/largest event, notice days, delivery charge; these feed the caterer listing customers see.
- Tests: `t_partners_store.mjs`, `t_partners_ui.py`.
- **Limits:** the live server does not yet receive chef rates/hours or the new chef listings, and does not enforce the working-hours window (the app does); independent caterer accounts (not restaurants) still get the starter listing and have no terms screen; hours are enforced in the booking form, not retroactively on existing bookings.

## Round 105 — closing the Round 104 limits

- **Live server and chef listings.** New `POST /chef/listing` (chefs only; rates range-checked) stores a chef's name, areas, modes, days, per-portion and hourly rate and travel; `chefOf` on the server merges it over the starting list, so a chef who joined after launch can be priced and booked. `/catalog/chefs` now lists them with their rates. The app pushes the listing whenever the chef saves rates or edits their profile.
- **Hours enforced on the server.** The chef's earliest/latest times are stored with their availability and a booking outside them is refused with "The chef takes orders between 10:00 and 14:00."
- **Independent caterers** now have "Your catering terms" on their Profile page (price per guest, event size limits, notice, delivery); the terms replace the starter values on their public listing and apply only to them.
- Tests: server test (96 pass), extended `t_partners_store.mjs`.
- **Remaining limits:** real phones, GPS accuracy, real bank payouts and real email delivery cannot be proven from this environment. Hours are not applied retroactively to bookings already made. A chef who joined in the app but has no matching server account only syncs once they sign in against the live server.
- **Found while re-testing across the month boundary:** a new phase could start before the previous phase's stated end when that end fell on a day the chef does not work. A new phase now starts the day after the later of the last cooking day and the stated end. Two date-sensitive UI tests were also made month-boundary safe.

## Round 106 — review of the "Chef App: Interactive Prototype" (not authoritative)

Read all ~50 screens. About two thirds already exist in FoodVerse (allergen cross-check against the customer's rules, temperature/safety logs, recipes with cost per portion and a fee floor, "leave by" with a traffic buffer, SOS and emergency contacts, cover/replacement, passport, plate tag with second-person check, behind-schedule coach, disputes, incident reports, waste log, supplier traceability, rest-day streak, offline notes, referrals).

**Added (all computed from real booking data, labelled as estimates or guidance):**
1. *Know before you accept* — on a request: life-threatening allergy, large order/group, long trip, cooking in a customer's kitchen, each with a practical tip.
2. *What this pays per hour* — fee ÷ estimated real hours (cooking, shopping, travel); warns when below the chef's own hourly rate and offers a proposed fee that would match it.
3. *This month + tax set-aside* on Earnings (0–20%, default 10%, guidance only).
4. *Allergen handling course* — lesson + 4 questions, pass mark 3, records on the account and adds an "Allergen course" profile badge. This is an in-app course, not an accredited certificate.
5. *Unit converter* (g/oz, kg/lb, ml/cup, spoons, °C/°F) in Recipes and costs.
6. *Screen stays on while cooking* where the phone supports it.

**Deliberately not added:** team events with pay split and lead chef (needs a multi-party contract and payout design, not a screen); mentoring and tier "ladder" (needs real mentors and a policy); insurer claim filing (needs a real insurer); voice commands and smartwatch (device APIs we cannot test here); live translation (needs a translation service); quiet hours (our notices are already limited to urgent items; would add a setting nobody can feel yet); late-cancellation compensation (money rule — existing contract terms govern refunds and need a decision, not a guess); "we never store HIV status" screen (we never ask; stating it is a legal-copy decision).
- Tests: `t_chefinsight_ui.py`, `t_convert_unit.mjs`.

## Round 107 — late-cancellation compensation set from the admin console

- The existing hard-coded rule (free until 48 h; 25% of the chef fee kept between 48 and 24 h; 50% under 24 h) is now four admin settings on **Admin → Pricing**: free-until hours, late-band start hours, first-band share and later-band share. They go through the same checked path as fees: proposal with a reason, guardrail on the size of the step, optional start date, and approval by a second admin.
- Settings must fit together (free window is the longest, later band never keeps less than the earlier one, shares 0–100%, hours 0–720). The live server's fee config route enforces the same checks.
- **A signed booking keeps the rule it was made under.** The rule is copied onto each new booking and printed in clause 8.2 of its contract; changing the setting never changes a booking already made.
- The starting values equal the previous behaviour, so nothing changes until an admin changes it.
- Tests: `t_cancelrule_store.mjs` (validation, approval, old vs new booking, terms at 80/60/30/20/10 h, clause text) and a server test (97 pass).
- **Limits:** these are commercial settings, not legal advice — consumer-protection rules in your market may cap what can be kept, so have a lawyer confirm the numbers you set. Chef-initiated cancellation is unchanged (full refund and a rating penalty). Catering keeps its own deposit rule. The compensation is the existing "chef keeps" share, paid with the chef's normal payout.

## Round 108 — customer-supplied ingredients arriving late, and team events with a pay split

**Late ingredients are the customer's delay, not the chef's.**
- When the customer supplies the ingredients, the booking works out when they are needed (promised time minus cooking time). The chef taps "The ingredients have arrived" to record the time; both the chef's Job page and the customer's Booking page show the card and the running note.
- Chef lateness = total delay − the customer's delay − 15 minutes' grace. The 90-minute full-refund right now counts only the chef's own delay. Dispute records carry a system note stating the chef-attributable minutes.
- Tests: `t_late_store.mjs`, `t_supplies_ui.py`.
- **Limits:** the arrival time is recorded by the chef and the customer cannot contest it yet. Clause 7.1's per-30-minute deduction remains contract text only; nothing deducts automatically.

**Team events (lead chef plus named helpers, fixed split).**
- The lead chef adds helpers on the request page with a fixed percentage each (1–90% each, total at most 90%, so the lead keeps at least 10%). The lead signs the customer contract; every helper must accept their share before the lead can sign. Once signed, the team is locked.
- On release, helpers get their percentage of the chef fee (rounded down to the naira) and the lead keeps the rest, on the same payout day. The customer's price does not change. Each helper payment is written to the booking ledger.
- If a helper does not show, the lead is logged as liable, the helper's share is not paid, and the lead may name a replacement at the same percentage who must accept. Contract clauses 8.5–8.7 are printed when a team exists.
- Tests: `t_team_store.mjs` (20 checks), `t_team_ui.py`.
- **Limits:** helpers are picked from the platform's chef list (there is no separate "cover pool" in the app). Helper wallets follow the app's single-account model: a helper's payment is recorded on the booking and credited only if that helper is the signed-in chef account. The live server does not enforce teams yet (prototype store only). The split is a commercial arrangement, not legal or tax advice; helpers' status (employee or contractor) is not decided here. Helper acceptance is simulated in demo mode.

## Round 109 — closing the Round 108 limits that could be closed

- **Late-delivery deduction now applied.** Clause 7.1 is no longer text only: at payout, 10% of the chef fee is deducted for each full 30 minutes of the chef's *own* delay beyond the 15-minute grace (customer ingredient delay excluded), capped at 50%, and returned to the customer. A ledger line `LATE_DEDUCTED` records it, in the app and on the live server. If a team exists, the helpers' shares are taken from the reduced fee.
- **Customer can dispute the arrival time.** The customer sees "This time is wrong", states when they handed the items over (once per booking); this is recorded on the ledger, shown on both screens and sent to the chef. It does not change the calculation by itself; an admin sees it when judging a dispute.
- **Helper wallets.** Helpers are credited to their own chef account (the signed-in one, or their stored account if signed out), with a notification.
- **Live server enforces teams.** Invite, remove, helper accept (only the helper's own login can accept), no-show with replacement, signing blocked until every helper accepts, split recorded on release. Helpers can open the contract they were invited to.
- Tests: `t_team2_store.mjs`, a new server test (98 pass).
- **Still limits:** the deduction percentages (10% per 30 min, 50% cap) are fixed constants, not yet admin settings; the arrival-time dispute is evidence only, with no automatic resolution; on the live server helper amounts are recorded on the contract but there is no per-chef wallet ledger there; no separate cover pool exists (helpers and replacements come from the chef list); a helper sees the same contract detail as the lead; helper acceptance is simulated in demo mode; the "This time is wrong" button has store-level tests but no browser test yet. Cancellation shares, deduction rates and pay splits are commercial settings, not legal or tax advice, and a helper's employment status is not decided here. Real phones, GPS, bank payouts and email remain untested.

## Round 110 — customer so late the chef's next job has begun; every open item from Round 109

**Customer delay beyond the limit (new, admin-governed).**
- When customer-supplied ingredients arrive (or are still missing) a set number of minutes after they were needed, the booking is flagged "customer delay". The chef is not blamed, and may offer a new cooking window (date and time) or say they have no free window.
- The customer accepts (the booking moves to the new time, no penalty to the chef) or declines. If the customer does not answer within the admin-set hours, it counts as no agreement.
- **No agreement:** the booking ends and the money is split by the admin's rule: the chef keeps an admin-set percentage of their fee, FoodVerse keeps its platform fee, and everything else goes back to the customer. Every naira is accounted for; team helpers are paid out of the chef's share. A ledger line records it.
- **Admin settings** (Pricing, with the usual second-admin approval and guardrails): minutes late that triggers the new-window step (15–720), chef's share on no agreement (0–100%), answer time (1–72 h), and the chef-lateness rule (minutes per step, % per step, cap). A signed booking keeps the rule it was made under. The same limits are checked on the live server. Clause 7.3 of the contract states the rule.

**Open items from Round 109, closed.**
- Deduction rate now admin-set (above); not fixed constants.
- Arrival-time dispute now has an admin ruling (customer's time or chef's time stands), shown in the dispute drawer, in the app and on the live server.
- Per-chef wallet on the live server: helpers are paid by transfer entries from the lead's wallet, so `/wallet` shows each helper's share (tested).
- Helpers on the live server see only their own share: price and escrow figures are hidden.
- Cover pool: chefs opt in on their rates screen; the replacement list on a team job shows only the cover pool.
- Browser test for the dispute button and the new-window flow added.
- Tests: `t_window_store.mjs`, `t_window_ui.py`, 2 more server tests (100 pass).

**Still limits (cannot be fixed from code here).**
- Whether a no-agreement split, cancellation shares or pay splits are fair or lawful in a given case, and whether helpers are employees or contractors, are for the business and its lawyer; the percentages are the admin's.
- The "customer did not answer in time" expiry runs in the app's demo tick and in the server sweep; it is covered by the rule check, not by a timed end-to-end test.
- The cover pool exists in the app only; the live server accepts any named replacement.
- The admin ruling panel appears in the dispute drawer when the booking has a dispute; there is no browser test for it yet.
- Helper acceptance is simulated in demo mode; on the live server only the helper's own login can accept.
- Real phones, GPS, bank payouts and email remain untested. Mentoring, insurer claims, voice, smartwatch and live translation remain unbuilt.

## Round 111 — safety specs N to S (checked against the workbook), and the Round 110 leftovers

The two safety workbooks and the third prototype were treated as not authoritative. I took the six specs that fit a kitchen-and-catering app, built them on the existing kitchen records and event desk, and wrote tests from the workbook's cases.

**N. Cooling coach (My kitchen → Food safety records → Cooling).** Two or more readings plus the surrounding temperature give an estimate of when the batch will reach *your* stage temperature, with On track, At risk (margin under your warning time, default 30 min, editable) and Predicted to miss. It says "No estimate" and why when there is only one reading, the readings are at the same time, are rising, are at or below the surroundings, the surroundings are not cooler than your target, or your own stage limits are blank. It never replaces the cooling clock, the stage logging or your limit (tested: the clock still reports time up). A warning appears on Today for at-risk or predicted-miss batches, with options to consider. The workbook's own caution stays: validate the model against real cooling data before relying on it. Readings cannot be dated in the future.

**O. Rostering (Event desk → event).** An event with severe-allergy guests needs two rostered people who are cleared and hold a valid allergen certificate. Expired certificates and excluded people are not counted; only the head chef (the owner, or a helper whose role is Head chef) can record a renewal or change who is cleared; only the status is stored, never a health reason, and the roster shows only "Certificate valid/expired" and "Cleared/Not available".

**P. Van load.** A suggested bottom-to-top layout keeps sealed protected-free containers in their own labelled zone, above and apart from allergen containers. The driver's checklist has six items; signing is refused with the number of items still unticked, an excluded person cannot sign, un-ticking removes the signature, and each signature is logged.

**Q. Client status link.** Three plain statuses only (dietary checks, food safety, delivery); no temperatures, guest details, allergen names or staff names. The account manager (the caterer) is notified first, once per problem, before the client sees anything marked for attention. Links expire (1 hour to 14 days), can be withdrawn, are unguessable, and every use or refused use is logged.

**R. Kitchen flight recorder (Incidents).** The head chef protects the entries around an incident (2 or 5 each side: readings, checks, cooling, deliveries, clean-downs, sign-offs) as one record with a reference. Each entry is chained to the one before; changing or removing any entry is detected and shown as "Changed since it was protected". A cook cannot protect a record.

**S. Venue memory.** Team notes about a venue (access, equipment, signal, hygiene, other) become a short briefing card for the next crew, matched by venue name whatever the spelling or capitals, and can be saved to print.

**Round 110 leftovers closed.** Cover pool is now enforced on the live server (opt-in endpoint; a replacement outside the pool is refused); the unanswered new-window expiry is tested end to end in the app tick and in the server sweep; the admin arrival-time ruling panel has a browser test.

**Tests added:** `t_safety2_store.mjs`, `t_safety3_store.mjs`, `t_safety_ui.py`, `t_contest_admin_ui.py`, two more server tests (102 pass).

**Not taken, and limits.**
- The workbook's two-reading cooling model is a rough exponential estimate; it has not been validated against real cooling data (the spec says the same).
- The client status link works inside the app (a preview of exactly what the client sees, plus the logged link). A public web page for the client to open needs hosting and a client-facing server route for kitchen data, which is not built; kitchen records live on the caterer's device.
- The head-chef rule depends on the role text "Head chef" or the owner; there are no separate logins for helpers inside the caterer app.
- Venue notes are free text written by people and are not checked for accuracy.
- The flight recorder detects change; it is not a legal evidence store, and stored locally it cannot stop someone deleting the whole record.
- Real phones, GPS, bank payouts, email and the voice, watch and live-translation ideas remain untested or unbuilt.

## Round 112 — the Round 111 limits, worked through

**1. Crew logins and a helper page.** A caterer gives a helper a login from My team (email and password), and can make a helper the head chef. The helper signs in and sees only the events they are on, plus events the owner or head chef opened to all crew (view only). Each event page has: their own quota (add or take away portions, with a ceiling and a floor), everyone's progress, a crew chat where each message is sent to *everyone on the event*, *head chef and owner only*, or *one person* (people outside that choice never see it), call buttons only for numbers people chose to share (and can switch off), who is on the event, the venue briefing, and the van-load checklist. The head chef also sets quotas for others, renews certificates, sets clearance and opens the event. Head-chef rights now follow the signed-in person; a helper cannot pass someone else's name to gain them. The owner sees the same quota, chat and visibility controls on the event desk. Tests: `t_crew_store.mjs` (44 checks), `t_crew_ui.py`.

**2. Public client page.** The server now serves `/s/<token>`: plain statuses only, link expires (14 days at most), can be withdrawn, every view is logged and rate-limited. Tested on the server (Round 111 follow-up).

**3. Venue notes.** Each note shows Not yet confirmed / Confirmed by N people / Disputed / Stale (nobody has seen it for 180 days). The author cannot confirm their own note; anyone can flag one with a reason; a later confirmation clears a dispute. Tests: `t_venue2_store.mjs`. Notes are still people's words; this adds checks, not truth.

**4. Deletion-proof register.** Each protected record also adds an anchor to a hash chain. Anchors are copied to the server, which only appends (no change or delete route; bad chains, forks and changed content are refused). "Check against the register" reports records deleted, changed, not yet sent, or a broken chain; without a connection it does the device check only and says that a record deleted together with its chain cannot be seen. Tests: `t_register_store.mjs` and a server test (104 pass). It proves a record existed and what it said; it is not a court-certified store.

**5. Cooling coach validation.** The coach is replayed on the kitchen's own finished stages: average error, bias, false alarms, worst case, and overruns that were never flagged. The coach is labelled Not validated until 10 finished stages, 30 predictions, an average error under 15 minutes and no unflagged overrun; those are the app's pilot settings, not a food-safety rule. A CSV of prediction against reality can be saved for outside review. Tests: `t_coachval_store.mjs`. The coach has still not been checked against real cooling data from a real kitchen; this is the tool to do it.

**6. First versions of four ideas (Food safety records → More).**
- *Voice entry*: a sentence ("fridge 4 degrees", "start cooling jollof rice", "note …") is read back and saved only after "Yes". Anything else is refused. Speaking uses the browser's speech recognition where it exists; typing always works.
- *Insurer incident pack*: one readable file of the incident, the records around it, the protection fingerprint and an honest limits paragraph. FoodVerse does not send it or judge cover.
- *Mentoring*: mentee, mentor, skill, practice notes; only the mentor signs off, never the mentee, only after notes from two different days. A record of who says they taught what, not a qualification.
- *Watch view*: a large, high-contrast page for a small screen with the worst item and the two nearest cooling clocks. There is no smartwatch app and nothing buzzes a watch.
Tests: `t_extras_store.mjs` (28 checks), `t_more_ui.py`.

**Still not done, honestly.**
- Live translation is not built.
- Real phones, GPS, bank payouts, email, push to a watch and real speech recognition were not tested on real devices.
- Crew logins live in the app's own store (demo mode). On the live server, helper accounts, chat and quotas are not yet server-side.
- Mentoring sign-off is by whoever names themselves on the device; there is no identity check beyond that. The insurer pack has no insurer integration.
- The register needs a signed-in cook or caterer on a live server; offline it is a device check.

## Round 113 — the Round 112 limits

**1. Crew on the live server.** A caterer connected to the server gives a helper a login that is created on the server. The helper signs in on their own phone (Login → "Crew member with a live-server login?" → server address). Events, roster, quotas, the chat and shared phone numbers all come from the server, and the same visibility rules are enforced there, not just on screen: a message to *head chef and owner* is never sent to other helpers; a helper cannot set quotas, log for someone else, post to an event they are not on, or read its thread. Removing a helper disables the login. A second caterer sees none of another's crew. The app keeps working offline in the demo mode as before. Tests: 2 server tests (crew + mentoring) and `t_crew_srv.py`, which runs the owner, a helper and a head chef as three separate browsers against a real server (11 checks).
- Not on the server: certificate and clearance records, and the van-load checklist (still on the owner's device); a helper's phone shows them as not available.

**2. Mentoring identity.** Mentoring moved to the server. The sign-in decides who is speaking; there is no "I am…" picker. A mentee cannot sign their own skill, the owner cannot sign for the mentor, a third person cannot add notes, only the owner or head chef pairs people, sign-off needs notes from two different days, and a signed skill is final. Shown on My team (owner) and Me (helper). Tests: server and `t_crew_store.mjs`.
- Mentoring in the single-cook kitchen was removed: a lone cook has no second login, so there was nobody to check.

**3. Register receipts.** The server now signs each registered fingerprint with the time it saw it. A receipt can be saved and checked by anyone, with no login (`POST /anchors/verify`). An edited fingerprint or time fails. A record wiped on the device, together with its chain, is still reported by the register. Test: `t_receipt_srv.py`. It is a time-stamped receipt from FoodVerse's own server. It is not an independent time-stamping authority and not a court-certified evidence store; that needs an outside service this app does not use.

**4. Insurer pack and watch view as links.** Either can be turned into a link on the live server: the pack lasts up to 14 days, the watch page up to 30; each is plain escaped text, rate-limited, withdrawable, and logs each view. The watch page refreshes itself every 30 seconds and is kept current from the kitchen device while it is open. Any phone or watch with a web browser can show it. Still no insurer integration, no native smartwatch app, and nothing buzzes a watch.

**5. Cooling coach vs real data.** The cook can import a CSV from a temperature logger (time and temperature columns; optional batch and ambient). Bad rows, tiny batches and future readings are reported. It refuses to import until the kitchen has entered its own cooling limits and a room temperature, so nothing is guessed. Imported batches are marked as history and feed the same validation report. Test: `t_logger_store.mjs`. The coach is still unvalidated until real batches have been logged or imported; that cannot be done from here.

**Still not done.** Live translation. Real phones, GPS, bank payouts, email and real speech recognition were not tested on real devices. Native smartwatch app and insurer integrations. Independent trusted time-stamping and court certification. Real-kitchen validation of the cooling coach.

## Round 114 — helper phones, the watch and insurers

**1. Certificates, clearance and van load on the server.** A helper's phone now shows its own certificate expiry and clearance, and the van-load checklist for events they are rostered on, all read from the server. The owner and head chef see everyone's. The head chef can renew certificates and set clearance from their own phone; the owner sees it on the next pull. Any rostered person can tick a load item; an excluded person cannot sign; signing needs every item ticked; any later change clears the signature. A helper never receives another person's certificate or clearance. Tests: `server/test/api.test.mjs`, `t_crew_srv.py` (owner, helper and head chef on three devices).

**2. Phone alerts a watch can mirror.** When a kitchen item needs attention (incident, recheck, held delivery, late cooling clock, coach flag), the live server sends a push notification to the owner's subscribed phones, once per item (remembered for 6 hours). More → Watch view and links has "Turn on phone alerts" and "Check now". Most smartwatches repeat phone notifications, so a paired watch buzzes; FoodVerse does nothing on the watch itself. Alerts are detected while the app is open on the kitchen device, because the kitchen records live on that device. Tests: `t_alert_srv.py`, server test for the 403 for crew and the push.

**3. Installable watch page.** The watch link page carries a web manifest, so a phone or a watch browser that supports it can add it to the home screen and open it full screen. It still refreshes every 30 seconds. Tests: server test, `t_alert_srv.py`.

**4. Structured insurer export.** Next to the readable pack there is now a JSON data file with the incident, the records around it, the protection fingerprint, sign-offs, held deliveries, and a SHA-256 digest of the record part so a receiver can see whether it changed after export. The format is FoodVerse's own, not an insurer or industry standard. Tests: `t_extras_store.mjs`, `t_alert_srv.py`.

**Still not done, honestly.**
- There is no native smartwatch app. Alerts reach a watch only by mirroring the phone's notifications; the watch page is a web page.
- There is no connection to any insurer. Nothing is sent to an insurer or broker; the JSON is a file the kitchen hands over.
- Alerts depend on the kitchen device being open and push being allowed; a closed app detects nothing.
- Live translation is not built.
- Real phones, GPS, bank payouts, email, real push delivery to a physical watch and real speech recognition were not tested on real devices.
- The cooling coach has not been validated on a real kitchen's data; the import and check tools are there for when it is.
- Register receipts come from FoodVerse's own server. They are not an independent timestamp authority or court certification.
- Demo mode (no server) still keeps crew data in the app's own store.

## Round 115 — helper sign-in, the helper pool and open slots, and the caterer home

**1. Helper sign-in said "wrong email".** A helper's login lives on the caterer's live server, not on the helper's phone. The log-in page only asked the phone, so it said the email was wrong, and the server box was hidden in a closed section. Now: the page tries the team's server when this phone does not know the email; the server address is remembered after the first sign-in, can come in a link (`?server=…`), and is shown on My team so the caterer can pass it on; the section is open when an address is known. Tests: `t_slots_srv.py` (a helper who has never used the phone logs in).

**2. Helper pool and open slots.** A helper can join from the log-in page ("Want helper work?") and gets an account with no caterer attached. Their home has "Available for helper work". Only helpers who switch it on are listed to caterers and can see slots. The caterer opens a slot for N helpers, picks N or more people (a few more than needed helps it fill), and can mark people who **must** be on it. A must-have holds a seat from the start. The first people to accept fill the remaining seats; the server decides, so two phones can never both take the last seat; when the seats are full the slot closes by itself and the rest no longer see it, and later taps get "Too late". If someone pulls out, the slot reopens. The caterer sees who accepted and who declined, and can cancel. Accepting puts the helper on that caterer's roster (and the event, if the slot is tied to one). Invited helpers and the caterer get a push notification if push is on. Tests: 108 server tests, `t_slots_srv.py`.

**3. Caterer home rebuilt.** A "Needs you now" list, most urgent first (events at risk, new enquiries, events with no helpers, open slots, helpers without a valid certificate for an event in the next 14 days), money in the wallet, a next-event card with readiness, and quick links to Event desk, Helper slots, My team, Kitchen, Wallet and Insights. My team shows each helper's certificate state and a link to open a slot. Tests: `t_cathome_ui.py`.

**Still not done, honestly.**
- Helper slots need the live server. In demo mode there is no second phone, so nothing is shown or simulated.
- A helper belongs to one caterer at a time. If they are on another caterer's team they are not listed to you and cannot accept until released.
- Push alerts for new slots only reach helpers who turned push on; there is no email or SMS.
- A slot is not a contract: no pay rate, no payment and no timesheet are attached to it.
- The caterer's other pages (Events, Profile, Wallet, Insights) were not redesigned in this round.
- Earlier limits still stand: no native watch app, no insurer connection, no live translation, nothing tested on real phones, cooling coach not validated on real data, register receipts not court-certified.

## Round 116 — three new caterer tools replace the duplicate home buttons

The Enquiries and Upcoming tiles and the Insights link on the caterer home all led to screens already one tap away in the tab bar, so they are replaced with three tools that were not in the build. All three are the caterer's private records, kept on the caterer's device like the other event-desk data.

**1. Run sheet.** The event day worked backwards from the minute service starts: cooking, packed, van loaded and checked, leave the kitchen, arrive and set up, service starts, pack down. The caterer enters the minutes (cooking, pack, load, travel, set-up, service length); the defaults are only placeholders, and no cooking step appears until the caterer says how long cooking takes. Each step can be ticked off and given an owner from the event's helpers; extra steps can be added; it saves as a text file to share. The home tile shows the next step's time.

**2. Helper pay sheet.** Hours and an hourly rate per helper on an event, what is still owed, who has been marked paid, and one tap to add the helpers' pay to the event's costs (once only, as Staff costs) so the event's profit includes it. Changing a figure clears "paid". The home tile shows the total still owed. FoodVerse does not pay helpers and does not check the figures; "paid" is the caterer's own note.

**3. Debrief.** Guests who came, leftover portions, what went well, what went wrong, and "next time I will". A finished event is flagged on the home list until it has a debrief. Lessons from earlier debriefs of the same kind of event show on the Debrief screen and on the event page when the next one is planned. The event page now has Run sheet, Helper pay and Debrief buttons.

Tests: `t_catops_store.mjs` (data rules and store), `t_catops_ui.py` (home, all three screens).

**Not done, honestly.**
- These records live on the caterer's device only. Helpers do not see the run sheet on their phones, and nothing syncs between devices.
- No payments are made and no pay rate is checked against any wage rule; the caterer is responsible for what they owe.
- Lessons are the caterer's own words. Nothing is analysed or predicted from them.
- Earlier limits stand: no native watch app or insurer connection, no live translation, nothing tested on real phones, cooling coach not validated on real data, register receipts not court-certified, helper slots need the live server.

## Round 117 — fixing the limits from Round 116

**1. Helpers now see the run sheet.** With the live server, the caterer's run sheet (times, owners, extra steps) is stored on the server and shown on a rostered helper's event screen. A helper can tick only the steps given to them; the head chef and owner can tick any; an outsider cannot tick anything; only the caterer changes the plan. Ticks appear on the caterer's phone and the other helpers' phones. Tests: 109 server tests, `t_crew_srv.py` (caterer, helper and head chef on separate devices).

**2. Pay sheet and debrief sync across the caterer's devices.** They are stored on the server under the caterer's login and come back on another device. They are never sent to helpers (tested: a helper's view contains no pay figures and no debrief). Whichever copy is newer wins.

**3. Real averages from debriefs.** The Debrief screen now shows what share of booked guests actually came and the leftover portions per 10 guests, worked out from the caterer's own saved debriefs and labelled as what happened before, not a forecast. Lessons were already shown for the same kind of event.

**4. Optional minimum hourly rate.** Blank by default; FoodVerse does not set a wage rule. If the caterer sets one, any helper rated below it is flagged on the pay sheet (a warning, not a block).

**Cannot be fixed from here, and why.**
- Paying helpers: needs a bank or payout provider connection. "Paid" stays the caterer's own note.
- Without the live server, run sheets stay on one device (demo mode).
- Forecasting from debriefs needs far more history than one caterer has; only averages are shown.
- Earlier limits stand: no native watch app, no insurer connection, no live translation, nothing tested on real phones or real push delivery, cooling coach not validated on real data, register receipts not court-certified, helper slots need the live server and one caterer per helper.

## Round 118 - Whole-app logic audit (links, screens, money, data)

**What was checked**
- Every navigation target against the registered screens (static check, `tests/t_audit_static.py`).
- Every screen of every role opened in a browser and scanned for crashes, console errors, "undefined / NaN / [object" text (`tests/t_audit_crawl.py`): customer 42, restaurant 33, courier 17, chef 25, caterer 25, crew 5, partner 7 screens - 0 problems. Screens that need an id were opened with empty parameters.
- A rules engine (`data/invariants.js`) now watches every state change in tests: order totals, booking escrow, catering deposits, wallet. Every store test runs with it; 0 violations.
- One full order, end to end (`tests/t_flow_store.mjs`): customer charge = order total; courier balance = courier earning record; restaurant balance = admin "Restaurant payout" line; payout + courier + fees = amount paid in.

**Faults found and fixed**
1. Catering deposit was ~30x too large (a /100 where /10000 was meant). Fixed in `engine/catering.js`; the clause and price label now read the configured percentage; saved data with a bad deposit is repaired on load.
2. Restaurant payout balance was never credited for ordinary food orders (only chef/catering paths credited it). Now credited once per delivered or collected order, never for chef orders, never twice.
3. Admin Transactions and the accounting Ledger computed the restaurant's share differently (packing fee, restaurant-funded discounts). Both now use one function, `restPayOf` in `data/ledger.js`, which the payout balance also uses.
4. Several tests asserted `true` without checking anything; replaced with real checks. Wallet, refunds and shifts tests repaired.

**Not verified / limits**
- No real devices, real push delivery or real bank payouts.
- Live-server mode: the restaurant credit is in the app's own store; the server's own order settlement for restaurants was not separately verified.
- Order-delivery payout of old saved orders is not back-filled (seed orders are treated as already settled).
- Screens needing ids were crawled with empty parameters only; cross-role UI propagation was tested in store tests, not click by click in every role.
- Statutory and safety limits stay blank by design.

### Round 118b - demo data and admin console
- `tests/t_seed_store.mjs`: every demo dish, order line (name and price vs menu), order, booking, catering, notification, message thread, offer, partner, ticket and cover-pool entry points at a record that exists. Passing.
- Every phone screen of all 7 roles opened with up to 14 buttons pressed per screen: 0 crashes or bad text.
- `tests/t_audit_admin.py`: all 66 admin pages opened with up to 10 buttons pressed each. Found and fixed: Partners > Fleet services crashed (Due now column); Profit and loss showed costs as "- ... N-21,802".
- Limits: buttons that delete, reset, suspend, reject or cancel are skipped by the crawl; flows needing typed input were tested in the store tests, not by the crawl.

### Round 118c - closing the stated limits
- **Live server vs app (real gap fixed):** the server ignored the packing fee and peak-hour fee the app charges, so a live-server order total could differ from what the customer saw, and the restaurant never received its packing fee. `server/src/orders.mjs` now accepts `pack` and `peak` (bounded, peak refused on pickup/dine-in), includes them in the total, pays the packing fee to the restaurant and the peak fee to the platform. Server test added (109 pass); `tests/t_packfee_srv.py` places a real order against a live server and checks app total = server total = split sum.
- **Restaurant settlement on the server** was already covered by the server order test (restaurant = food - its discount - commission; held money fully paid out); now also with fees.
- **Destructive buttons:** `t_audit_destructive.py` (phone roles) and `t_audit_admin_destructive.py` (admin) press every delete/remove/suspend/reject/decline/cancel/reset/withdraw button, confirm the dialog, and restore state afterwards: no crashes or bad text.
- **Typed input:** `t_audit_fuzz.py` fills every input of every screen with -5, hostile text (HTML, emoji, quotes) and a huge number, then presses the buttons: 0 problems.
- **Every demo id:** `t_audit_ids.py` opens every detail screen of every role with every demo order, booking, catering, dish, chef and restaurant id (about 1,800 combinations): 0 problems.
- Still cannot be tested here: real devices, real push delivery, real bank transfers; statutory and safety limits remain blank by design.

### Round 118d - chats, spill, wording, admin effects
- **Chat:** voice notes (microphone, 60 s limit, inline player, discard before sending), reply to any message or voice note, quote bar inside the bubble, tap a quote to jump to and highlight the original, search inside a chat. Crew chat also has reply/quote (the quote only shows messages the reader is allowed to see). Voice is not in crew chat because that chat is stored on the server. Test: `t_chat_ui.py` (fake microphone). The microphone needs permission and a browser that supports recording; otherwise the app says so.
- **Text spilling out:** `t_audit_overflow.py` measures every button, pill, card, input, heading on every screen of all 7 roles at the narrowest phone width (320 px), after button presses and with very long names. Fixed: tab strips cut off, cards/pills/buttons that did not wrap, menu rows squeezed by the toggle, chef/courier action rows, meal-plan tabs. Remaining reports are the toggle knob and tap-area padding, which are by design.
- **Wording:** plural slips fixed everywhere found ("order(s)", "1 reviews", "1 days late" and similar), "A 2 minute lesson".
- **Admin effects (`t_adminfx_store.mjs`, 50 checks):** two-person approval of fee changes; commission change reaches the next order's restaurant payout and the admin ledger; suspend/restore of restaurant, courier, customer; promos; application approve (own password set-up) and reject; payout hold, withdrawal, failed payout returns once; admin role limits (support, finance). Fixed: (1) a customer could order from a suspended restaurant or with a switched-off dish; (2) caterer payouts were invisible to admin and could not be held or marked paid/failed; (3) the caterer hold shared the restaurant hold; (4) payout status accepted any word; (5) Pricing page showed an estimate and allowed Send for invalid values; (6) the admin Live-server connect accepted a garbage address.
- **Admin layout:** no sideways page scroll and no spill at 1280 and 1024 px. Not checked: admin below 1024 px (the admin is a desktop console).

### Round 118e - limits closed
- **Voice notes:** limit raised from 1 minute to 10 minutes (about 1.8 MB at the voice quality used; store accepts up to ~3.5 MB per note). Test `t_chat_ui.py` passes.
- **Admin below 1024 px:** the menu sits behind the menu button at 860 px and under; the test now opens it. Clean at 1280, 800, 600 and 400 px (only the toggle-knob tap area is reported, by design). Fixed: the Courier operations dropdown stuck out at 400 px; card headers now wrap.
- **Button cap removed:** destructive and typing crawls now press up to 400 buttons per screen on every screen of all 7 roles and all 66 admin pages: 0 problems. The regression script uses 400.
- **Caterer hold:** checked in code: the hold is enforced in the app before any server call, so live-server and local behave the same. Caterer withdrawals do not go through the server.
- **Still open (cannot be tested here):** real phone microphone and push notifications, real bank payouts, legally required limits (left blank on purpose). Order/booking chats are device-local.

### Round 118f - order/booking chat sync, crew, fonts, deeper admin check
- **Order and booking chats now sync through the server.** New `/chat/:thread` endpoints (order, booking, catering). Only the people on that order or contract can read or write; the admin can read but not write; strangers get "not found". Messages carry reply quotes and voice notes (up to 10 min, 3.5 MB each, a thread keeps at most 300 messages and 12 MB of voice). A message is kept on the device first and sent to the server; if the server is off it goes out with the next sync; the same message is never stored twice. Server tests (order + booking) and `t_chat_srv.py` (customer to restaurant to customer on two roles, reply quote, voice, no duplicates) pass. Not checked: two physical phones, and push alerts for new chat messages.
- **Crew:** the demo crew member now has an event ("Corporate lunch"), so the Crew phone shows a real board instead of "not on any event". The helper sign-in on the login screen is open by default. Fixed a latent bug this exposed: the event-list export crashed for an event whose desk held only some fields.
- **Fonts:** six choices (FoodVerse, Your device, Easy to read, Rounded, Classic, Typewriter) in Settings > Appearance (also added to Crew and Partner), and a Font drop-down in the admin header. Saved and kept after reload. `t_font_ui.py`.
- **Admin, deeper (tests `t_adminfx2_store.mjs`, `t_adminfx3_store.mjs`).** Bugs found and fixed: new admins could have a blank/bad email, no name or an invented role; new admins and approved partners were created with the public demo password (they now choose their own); the only Super admin could be demoted or removed, and a removal could be reported as granted; dispute decisions accepted invented outcomes, negative/zero/too-large splits and cases not in dispute; an admin cancelling an order never refunded a wallet-paid customer, though the customer was told they would be; refunds issued as FoodVerse credit never reached the customer's wallet; blank notices, warnings, messages and info-requests were accepted; restore-backup had no permission check. Verified working: two-person approval, refund request/approve/pay-out separation of duties and no double payout or reused reference, large-refund approval limit, role limits, audit entries.
- **Admin at narrow widths:** clean at 1280, 800, 600 and 400 px.
- **Still not covered by tests (honest list):** real microphone on a phone, real push/bank, statutory limits blank, two physical devices for chat sync, push alert on a new chat message, and admin pages whose only logic is read-only display (checked for crashes and spill, not recalculated by hand).

### Round 118g - full re-check on the final build
- Full regression run on the final build: all store tests, server suite (110), every browser test, 400-button crawls on all 7 roles and all 66 admin pages, the 320 px spill check and admin at 1280/800/400 px.
- That re-check found two more real layout bugs, fixed: admin on/off switches were squeezed to about half width on narrow screens (the knob stuck out), and a count number beside a very long dish name in restaurant Analytics was squeezed to 4 px. It also exposed that the new demo crew event had never been laid out at phone width; it is clean now.
- Everything above re-run after those fixes: 320 px for all 7 roles, admin 1280 and 400 px, font, chat, crew and caterer-tools tests: 0 problems.

### Round 119 - cases, admin messages, fonts, courier shift watching
- **Admin pop-up messages were never shown.** The message host only existed inside the phone screens, so every admin error ("No order found") and confirmation ("Saved") was invisible. The admin console now has its own message host (bottom centre, above drawers and dialogs). Found while testing the case screen.
- **Cases (Exception centre):** Finish / Take it / Claim / Snooze / Open buttons no longer break letter by letter or overflow (my earlier text-wrap rule caused it; admin buttons and badges now never wrap). The rows "Category: Something else", "Priority: Normal", "First response: 1 min" have proper labels with a colon and spacing. "Find people from the order" works: type an order or booking number, the customer, restaurant, courier, chef or caterer on it are added; an unknown number gets a clear refusal. "Add evidence" takes up to 5 files of 8 MB each (image, PDF, audio, video, text, Word/Excel); programs and oversized files are refused; images show inline, audio/video have players, PDFs and other files open or download. Tests: `t_case_ui.py`.
- **When can a customer be contacted from a case?** In-app messages reach only people with a FoodVerse app (customers, restaurants, couriers, chefs, caterers). Guests, event attendees and others without an app can only be reached by phone, SMS, WhatsApp or email, which you record. The message form now has "can they reply?": Yes opens a two-way thread, No sends a notice only (for example an approved refund). A closed case cannot be messaged until reopened. This is now written on the form.
- **Dark / inconsistent fields:** the "On-time means pickup to door" box and "Why do you need this?" use the standard admin field. A default style now covers any bare input, select or textarea inside the phones and sheets. Plural slips ("document(s)") fixed. A literal "’" in the login helper text fixed.
- **Caterer and crew sign-in:** could not reproduce "incorrect password" on a fresh start (caterer is events@foodverse.app, crew is kemi@foodverse.app, password foodverse; both pass). Added a migration that repairs demo accounts whose saved password is stale, and a Crew chip on the login screen. If it still fails, the likely cause is an account whose password was changed on that device: use Reset data.
- **Fonts:** seven pairs, each a heading font plus a body font, with who each suits: FoodVerse (everyone), Warm market (Fraunces + Nunito Sans), Clear and easy (Lexend + Atkinson Hyperlegible, for bright light and low vision), Fresh and modern (Sora + DM Sans), Chef's menu (Playfair Display + Source Sans 3), Office work (Manrope + Inter), Your device, Typewriter. Old saved choices map to the nearest new one. The web fonts load from Google Fonts; offline the device font is used instead.
- **Courier shift watching (Reserved shifts page and the courier app):** during a booked shift and its travel time, the courier's phone sends its position every 30 s (admin can change it). The record keeps up to 240 readings, distance, speed now / top / average. Flags: not checked in, no signal (default 5 min), location off or blocked, not moving (default 15 min, not flagged while carrying an order), impossible speed (default above 120 km/h; readings under the phone's own error or 15 m count as standing still). The courier gets one fixed message per reason, at most one every 10 min, saying why the shift is not counted as active. Admin sees a live board with state, last seen, distance and speeds, a trail of the last 30 readings with map links, the problems seen, can send the fixed reminder, and can change the settings (limits checked, audited). The courier sees the same facts in their app. Tests: `t_shifttrack_store.mjs` (35 checks), `t_shifttrack_ui.py` (real browser location mock).
- **Not covered, honestly:** the watching runs on this device's store; with a live server the courier's phone and the admin console are not yet connected for it (a second device will not see the readings). Case evidence files are kept on the device that added them and are not synced to other admin devices. No real phone GPS, microphone, push or bank was tested. A phone can fake a location, so this shows where the phone says it is, not who holds it. Statutory and safety limits stay blank.

### Round 120 - case message tags, approvals, record-book units, evidence everywhere, spacing, page search
- **Case messages carry the order tag.** Every outgoing message from a case (in the app, SMS, WhatsApp, phone note) begins "About FV-xxxxx:" using the order, booking or catering numbers linked to the case (up to 3). Not added twice if the text already names it.
- **Governance > Approval requests open their details.** The request number is now a link. It shows who asked, when, kind, status, note and every fact in the request, and offers "Open order / booking / case" for each number found in it (orders and bookings open their drawer, cases open in the Accountability centre). Approve and Decline are in the same panel.
- **Record books use one standard for values.** "Result or value" is replaced by Measure and unit (picked from one list: temperature °C, percent, count, minutes, hours, days, score, rating 1 to 5, pH, mg per litre, bacteria count, kg, naira, rate per 100) + Value (a number) + Outcome (within limits, needs attention, failed, not applicable). The value must fit the unit's range (pH 0 to 14, percent 0 to 100, counts whole, temperature may be negative for freezers) at add and at edit. Partner performance uses the same list. Old rows that have text results still display. The ranges are plain sanity limits, not food-safety limits; those stay blank for you to set.
- **Evidence on records.** One shared file check and store (image, PDF, audio, video, text, Word/Excel; 5 files and 8 MB each per add; 20 per record). Record books: attach on Add a row, "Add evidence" on any row later with a reason (written to the row history), shown in the row view. Registers: attach on Add, "Evidence" button on each record. Cases already had it. Files stay on the device that added them.
- **Contract hash, explained and checkable.** The contract drawer has a "What is the contract hash" panel in plain words (what a hash is, what is hashed, the event chain, what it proves and does not prove) and a "Check this contract now" button that recomputes the terms fingerprint and walks the event chain.
- **Admin page search.** The header search now also finds pages (by name or by words like payroll, hash, fraud, zoom), Enter opens the best match; people, orders and contracts still appear below.
- **Spacing and buttons.** Every block on an admin page (notes, tab bars, tiles, tables, cards) now sits one even step below the one before it, which fixes the cramped gaps you listed in Access review, Verification centre, Legal, Data protection, Governance and others. Table action buttons no longer run out of the card on narrow windows: they wrap onto a second line, and on wide tables the action column stays pinned on the right. Four tiles now sit in one row. Fields after a hint line get a gap. Meeting tool link boxes shortened and the Save button keeps its shape. Long forms keep their buttons in view while the fields scroll. Escape closes an open dialog.
- **Checked by machine:** `t_audit_admin_buttons.py` visits every admin page and tab (66 views) at 1280, 980 and 900 px and flags wrapped button text, clipped buttons, buttons cut off by their card, overlapping buttons and blocks closer than 8 px: 0 problems left. Not checked: the exact look of every one of your named screens with live data in them (for example a real pending leave request) because the demo data does not hold one for each.
- **Optimise:** nothing slow was found; the page search is memoised. The page is one 2.8 MB file by design, so it cannot be split.
- **Not covered:** same limits as Round 119 (evidence files stay on the device that added them; no real phone hardware tested; statutory limits blank).

## Round 121
- Admin Assistant: spacing added around "What does rule-based helper mean?", the suggested-question chips (e.g. "Which disputes have no owner?") and the hint line.
- Document lists (Approvals → Documents, partner and application drawers): action buttons now wrap and never shrink or push text; text columns can break long names.
- Caterer home: removed the wallet / owed / run-sheet tiles and the shortcut grid (all duplicated elsewhere). Home now shows only Needs you now, Next event and new enquiries. My kitchen, Event desk, Helper slots and Debrief moved to Profile; run sheet and helper pay stay on each event page.
- Tests: t_doc_rows_ui.py added; t_catops_ui, t_slots_srv, t_cathome_ui updated for the new navigation.

## Round 122 (group orders and rating)
- Join a group order: the dialog never received its close handler, so it had no exit. Now has a Close link, Cancel button, Escape and tap-outside; explains that you are matched by account, not name.
- Add a guest's pick (host's phone): guests are labels only; a repeat name becomes "Name 2" instead of merging two people; an existing guest can be given another dish from a "Who is this for?" list. Real people join by code and are identified by account id on the server.
- Payment: documented in-app ("How paying works"). The host pays the whole bill; shares are a record of what each person owes the host; no shared pot, FoodVerse does not charge friends. Over-pledged blocks checkout, under-pledged is covered by the host, pending blocks checkout, agreed amounts stay fixed if dishes change.
- Server bug fixed: split "each pays own" gave friends ₦0 and the host everything; now proportional to each person's dishes with fees, rounding to the host.
- Rating: the form rebuilt its blocks on every keystroke (focus lost, page jumped). Blocks are now stable; comment box taller.
- NOT done / open: FoodVerse does not collect friends' shares (needs a payments design). No "mark friend as paid" yet.
- Tests: t_groupfix_ui.py, t_group_own_store.mjs.

## Round 123 (caterer audit)
Walked every caterer screen and ran the full job flow (accept, menu, approve, service, confirm, wallet, withdraw, helper pay, debrief).
- MONEY BUG fixed: accepting a job never credited the customer's deposit to an independent caterer's wallet (only the balance on confirm), so wallets were short by the deposit. Deposit now credited on accept and on accepting a counter-quote; wallet total now equals the quoted payout. (store/actions.js creditCat)
- Seeded caterer wallet showed ₦0 although a completed event said ₦423,500 was paid. Seed now carries the account and ledger.
- Debrief opened on the wrong event (an upcoming one). It now opens on the event that is due a debrief.
- "Enquiry and rules" and "Event workspace" menu entries opened a completed job; they now open the next live one.
- Copy that contradicted the wallet: "received the deposit" and "Deposit to caterer on confirmation" now say what happens (held safely, released as agreed).
- Checked OK: wallet withdraw, helper pay hours, rate, mark paid and totals, debrief validation, accept needing every rule ticked, early-service guard, run sheet, team, kitchen pages.
- Not covered: the live-server contract ledger for catering deposits; the legacy scripts t_cater.py, t_cater2.py, t_multicat.py are stale (not in the regression).
- Test added: t_caterfix_store.mjs.

## Round 124: Last Call (new feature)
Restaurants sell food they already cooked today as a lower-priced bag; customers reserve it from their wallet and collect it with a 4-digit code. Chosen because nothing like it existed and it uses the wallet, the allergy profile and the waste idea already in the app.
- Restaurant (Settings → Last Call): post a bag (name, surprise or named dishes, contents, count, bag price below the usual price, pickup window today, when it was made, allergen list that must be confirmed), hand over by typing the customer's code, close a bag (everyone holding one is refunded).
- Customer (Home card, Last Call page): bags with price, saving, what may be in them, pickup window; reserve 1 to 3; pay from the wallet; code shown; cancel free until 30 minutes before pickup opens.
- Safety: a customer with an allergy on their profile cannot reserve a bag that may contain it. A bag marked "Cannot rule anything out" is blocked for anyone with any allergy. The restaurant must tick that the allergen list is complete. FoodVerse does not inspect the food (stated on the page).
- Money: charged at reservation, paid to the restaurant only when the code is accepted. Not collected by the window end: the restaurant keeps the money (it set the food aside); the customer is told. Closed by the restaurant: full refund. All actions go into the admin audit log (lastcall.*).
- Not built / limits: no fee or commission is taken (none was specified; a rate would be an admin setting). Works on the demo build; with the live server the wallet is the server's, so reserving there says so instead of moving a balance the server does not know. In the demo there is one customer wallet, so refunds on a restaurant close go to that wallet. No admin screen for it yet (audit log only). Cancel-by time (30 min), 3 bags per reservation and 20 bags per post are product settings in data/lastcall.js, not legal limits.
- Tests: t_lastcall_store.mjs (29 checks), t_lastcall_ui.py (10).

## Round 125: group order payment (shared group wallet)

**The problem you raised.** The host paid the whole bill from their own account and friends were meant to settle with them by cash or transfer. A host who only had money for their own food could not place the order, and paying the host outside the app defeated the point of splitting inside it.

**What changed.**
- Every group order now gets its own temporary wallet (escrow pot), named automatically from the group: "<Host first name>'s group · <code>", e.g. "Ada's group · FV3K9".
- Each member adds their own share to it from their own wallet. The order is paid from the pot, never from the host's money, and cannot be placed until every share is in. Checkout shows "Paid from the group wallet" instead of the payment-method list.
- The Group page has a Group wallet card: pot name, held vs bill, each person's share, Added / Needs, "Add my share", "Take back".
- Money goes back to whoever paid it when: the group is cancelled, it expires (server sweep), a friend leaves, the order is cancelled or declined (each payer gets their part back), or someone takes it out before ordering. Anything added above a member's real share is returned when the order is placed.
- "I pay all" (host split) keeps the old single-payer flow, no pot.
- Tip is not shared: the host pays it from their own wallet.
- If delivery or fees change at checkout, shares are recomputed and the order is blocked until the pot covers them.
- Server: groups.mjs pot, fund / unfund / leave / sweep, POST /orders with payWith 'group', refunds per payer in orders.mjs; every movement is a wallet row and ledger row, wallets still reconcile.
- Split rounding: the host's share takes the leftover naira, so shares always add exactly to the bill (the demo was off by ₦1 before).

**Limits.** In the demo build there is one shared customer wallet, so only the host's share is real money; a friend's row ("Pay for X (demo)") stands in for them paying from their own account. Real friends paying from their own accounts needs the live server. Funding comes from FoodVerse wallets only: a friend with no wallet balance tops up first (bank/card top-up already exists). Holding customer money has regulatory implications that depend on the licence; none are assumed here.

**Tests.** t_grouppot_store.mjs (module, 25 checks), t_grouppot_local_store.mjs (demo store, 22), t_grouppot_srv.py (3 real accounts end to end, 17), t_grouppot_ui.py (13); t_group_store, t_group_own_store updated.

**Other logic checked in this pass.** Fixed: a friend tapping "Leave group order" only cleared their own phone (would have stranded money in the pot): now removes them and refunds; shares not summing to the bill by ₦1. Still open: one shared demo customer wallet; live-server catering deposit ledger not verified end to end; Last Call has no admin screen or fee setting; legacy scripts t_cater.py, t_cater2.py, t_multicat.py are stale.

## Round 126: payment password, host-completed group payment, Last Call admin screen

**Payment password (optional, per account).** Settings now has a "Payment password" card for every signed-in role (customer, restaurant manager and staff, courier, chef, caterer, admin). It is a second password, different from the login password, used only for money. When it is on, these need it: placing an order (including a group order, which is therefore completed by the host's own payment password), adding money to the wallet, adding a share to a group wallet, reserving a Last Call bag, table deposits paid from the wallet, and every withdrawal (restaurant, courier, caterer, chef). Someone who only has the login, such as a manager's session on a shared tablet, can browse but cannot spend or withdraw.
- Setting it needs the login password; it cannot equal the login password; at least 6 characters. Changing or turning it off needs the current payment password.
- One correct entry covers the next 2 minutes (kept in memory only, never saved). Five wrong tries lock payments for 10 minutes.
- A blocked payment opens a "Enter your payment password" prompt over the screen; after entering it the person taps the same button again.
- Server: stored hashed (scrypt) on the user, checked in the server on /orders, /groups/:code/fund, /me/wallet/topup, /wallet/withdraw and /bookings, so it cannot be skipped by calling the API. Set and removal are in the audit log. The password travels in a request header only on those routes.
- Limits: the password gates payments made through this app. A card payment completed on the card provider's page is protected by the provider, not by this. Table bookings ask for it even when no deposit is due. In the demo build the lock is per browser and the demo wallet is shared. No "forgot payment password" flow yet: today it can only be changed with the current one (reset by support is not built).

**Last Call admin screen.** Admin console, Money group: "Last Call bags". Tiles (open bags, waiting for pickup and money held, collected, refunded, not collected), tabs for Bags, Reservations and Audit trail. Admin can close a bag (everyone waiting is refunded and told) or refund one reservation; both need a written reason of at least 10 characters, are written to the audit log, and only admins can do them. The screen says plainly that Last Call is demo-build only and that no FoodVerse fee has been set (a fee rate is still not defined).

**Tests.** t_paypw_store.mjs (19), t_paypw_srv.py (14, real server), t_paypw_ui.py (8), t_lastcall_admin_store.mjs (13), t_lastcall_admin_ui.py (7).

## Round 127: bank top-up in group orders, portions, private picks, Last Call fee, ledger check

**Pay the shortfall from a bank account.** In the group wallet card, a member whose wallet is short sees "Add the rest from my bank". It tops up only the shortfall (minimum ₦500, rounded up to ₦100) and then puts it into the pot. In the demo it uses the host's wallet top-up or the friend's simulated wallet; on the live server the provider page opens in a new tab and the person taps "Add my share" again when they return.

**Portions of 1 to 20.** Every meal in a group order now has a portion stepper (1-20), for the host, members and guests added by the host. Shares, the estimate and the server's bill all use the quantity.

**Choosing meals and privacy.** Everyone can pick their own meals; the host sees every pick. A member can mark their picks private: other members then see only their name and "Ready" (no meals, subtotal, funded amount or pledge). The host always sees everything, since the host places the order. Limits: for the "own meal" split, the server estimate relies on the subtotal the member supplies; a private member's share is still visible to the host.

**Demo friend wallets.** Each demo friend has their own simulated wallet (₦30,000 default), so funding a friend's share no longer draws on the host's wallet. Only the host's money is real in the demo; friend wallets are simulated.

**Last Call fee setting.** Admin → Last Call bags has a fee card: percentage of 0-30 (one decimal), default 0. Changing it needs an admin and a reason of at least 10 characters and is written to the audit log. Handover and no-show credit the restaurant the total minus the fee; the fee appears in "FoodVerse fees". No default fee is invented: it stays 0 until set.

**Live-server catering deposit ledger.** Verified end to end in api.test.mjs: a customer creates a catering contract, the independent caterer accepts, the event is served and confirmed; the ledger deposit equals release + fee (+ refunds), the caterer's wallet is credited and can withdraw, the admin audit reports no problems and escrow held is 0. No defect found. Not verified against a real card provider.

**Stale scripts.** t_cater.py, t_cater2.py and t_multicat.py were rewritten as assertive tests against the current UI and pass; added to the regression lists.

**Still open.** No "forgot payment password" flow; the payment password does not cover the card provider's own page; live friend payments from their own real accounts depend on the live server and provider.

**Found by the regression and fixed in this round:** at 320px width the group wallet's "Add my share" button spilled 84px outside its card; it now wraps within the row (320px overflow audit re-run: 0 problems).

## Round 128: forgot payment password, bookings without a deposit, server-priced group shares

**Forgot payment password.** Settings → Payment password now has "Forgot it?". Enter the login password and choose a new payment password, or leave the boxes empty to turn it off. Wrong login passwords have their own counter (5 tries, 10-minute lock), separate from the payment lock, so a locked-out person can still reset, and a reset clears the payment lock. Audited as `paypw:reset`. Server route `POST /me/paypw/reset`; demo store has the same behaviour. No waiting period is added (none was specified).

**Table bookings.** The payment password is now asked for only when the restaurant takes a deposit; a free booking no longer prompts.

**"Own meal" split estimate.** The server now prices each member's picks from the restaurant's published menu instead of trusting the subtotal the member sends. The sent figure is used only when the restaurant has no published menu. Test: a member claiming a ₦1 subtotal for 3 × ₦6,000 still gets the ₦6,000 share (2000/4000/6000 split holds). The real order shares were already computed from real prices when the order is placed.

**Not fixable here.** The card provider's own payment page is protected by the provider, and a real card provider and real friends paying from their own live accounts were never available in this environment. Those stay untested.

**Already closed in Round 127** (listed again in the request): friend demo wallets, live-server catering ledger check, Last Call admin screen and fee, and the three old test scripts.

**Tests.** t_paypw_srv.py (+6), t_paypw_store.mjs (+5), t_paypw_ui.py (+4), t_grouppot_srv.py (+1).

## Round 129: fun, readable font

New default look: **Fredoka** (round, playful headings, numbers and logo) with **Nunito** (very readable rounded body, buttons and inputs). Both are open-licence Google fonts, loaded the same way as the existing ones. The earlier look is still in Settings → Font as "Classic FoodVerse"; all other font choices are unchanged. Hard-coded headings in the restaurant, courier, chef, caterer, hire and admin screens now use the same pair.
Verified: build, 320px overflow audit (customer, restaurant, courier: 0 problems), payment-password, group and demo-login UI tests. Not verified: how the real glyphs look, because the sandbox blocks font downloads, so widths were checked with fallback fonts. Fredoka runs slightly wide; if any long label wraps awkwardly on a real phone, it will need a size nudge.

## Round 130: "More" tab for service providers; saved details lock behind Edit

**More tab.** Restaurant, courier, chef and caterer now have a **More** tab on the bottom bar. Settings (restaurant) and Profile (courier, chef, caterer) keep what you set once: profile, hours, services, team, branches, dine-in and tables, documents, payouts, appearance, notifications, help, storage, live-server link and sign-out. Day-to-day productivity tools moved to More:
- Restaurant: Last Call, Discounts, Reviews, Ingredients and batches, Shift plan, Leave and attendance, Attention centre, My work.
- Courier: Nearby jobs, Shifts, Delivery history, Attention centre, My work.
- Chef: Availability, My kitchen, Discounts, Insights, Reviews, Attention centre, My work.
- Caterer: Event desk, Helper slots, Debrief, My kitchen, My work.
More rows respect the same permissions as before (owner/manager-only rows stay hidden from staff). Crew and partner apps have two or three tabs and few settings, so they were left as they are. One shared screen (`morehub.jsx`) builds all four.

**Save, then locked, then Edit.** After Save, the details lock (fields greyed and disabled) and the button becomes **Edit**; tapping Edit unlocks them with Save and Cancel (Cancel restores the saved values). Pages that already have saved details open locked. Applied to: emergency contact (name, phone, relationship), restaurant profile (name, cuisine, about, address, phone), opening hours (Edit → Done), courier vehicle, catering terms, chef dish prices and kitchen location. The same helper (`core/editlock.jsx`) can be put on any other form.

**Tests.** New `t_morelock_ui.py` (restaurant More/Settings split, profile locked → Edit → Save → locked, More on all four roles, courier vehicle lock). Emergency-contact lock checked by hand in the browser. Older tests that opened My kitchen, Event desk, My work, Insights through Profile were updated to go through More (t_kitchen_ui, t_kitchen2_ui, t_seal_srv, t_hr, t_eventdesk_ui, t_safety_ui, t_more_ui, t_caterer_ui).

**Open.** Only the forms above are locked; other forms (menu dish editor, chef profile sheet, caterer team, payout bank details, customer profile) still save without a lock. Two checks fail in older tests and I did not trace them: t_chat_srv (a voice note did not reach the server; nothing here touches chat) and t_csrole_ui (the support rep's account was not set up when the test signed in). Checked at 320px width: restaurant, chef, caterer and courier screens, 0 overflow problems with the 5-tab bar. Dish-price and kitchen-location forms use the same lock; t_limits_ui now taps Edit first.

## Round 131: theme picker visible, chat send fix, sign-in test

**Theme not visible for selection.** The six looks (Garden, Night, Contrast Night, Sunrise, Ocean, Berry) already existed, but the picker was at the bottom of a long Settings page (customers) or behind an "Appearance" row. A **Choose your look** card with all six swatches now sits on the customer Profile, the customer Settings top, and the Settings/Profile of restaurant, courier, chef, caterer, crew and partner. One tap changes the look; "Text size and font" opens the full sheet. The admin console has no look picker (it was not requested).

**Chat: second message delayed (t_chat_srv).** Sending two messages quickly (for example text then a voice note) left the second one unsent until the next poll, because a send already in progress ignored it. It was delayed, not lost. The sender now re-checks straight after finishing. Fixed in `store/server.js`; t_chat_srv passes.

**t_csrole_ui.** A newly approved admin account has no default password by design (they choose one from the setup link). The test assumed the demo password, so it was wrong, not the app. It now checks that sign-in asks for a password to be chosen, chooses one, and then signs in.

**Verified:** build; theme strip on five roles (new t_themestrip_ui); chat, font, text-size, group and payment-password UI tests; 320px overflow audit for customer and restaurant. **Not verified:** the real Fredoka/Nunito glyphs (sandbox blocks font downloads).

## Round 132: PWA, type-checked money core, mobile and backend plan

**Framework answer.** React 18 + Vite + Tailwind stays. The experience gains come from the layers around it, so those were built. Full reasoning and next steps: `docs/MOBILE-AND-BACKEND-PLAN.md`.

**Installable app (PWA).** `manifest.webmanifest`, four app icons (drawn for this project; replace with final artwork), and a rewritten `sw.js`: opens with no signal (shell cache), keeps fonts, never stores live data or anything with a login header, offers a **Reload** bar when a new build is ready instead of swapping under the person, and keeps push. The build stamps the worker with a version of each build so updates are always detected. An offline banner and an **Install** card (Settings for customers, bottom of More for providers; Safari gets the "Add to Home Screen" steps) are in the app; the browser theme colour follows the chosen look. Test `t_pwa_ui.py` (served over localhost): manifest and icons, worker active, shell cached, opens offline, banner on/off, update prompt then switch, install prompt. Single-file preview (artifact page) cannot register a worker, so installing needs the multi-file build hosted over HTTPS.

**Type checking.** `npm run typecheck` (in `server/`) now checks the group wallet, payment password, wallet, escrow, auth, db and contracts code against shared types (`src/types.d.ts`). It passes with 0 errors. It caught one wrong assumption of mine (a pledge is an object, not a number). Three shared engine files are marked `@ts-nocheck` because their object shapes are built step by step. A full strict TypeScript conversion was measured at about 940 missing annotations in the same modules, so it was not done; the plan lists it as a staged job.

**Mobile and backend.** `capacitor.config.json` (placeholder app id `ng.foodverse.app`) and store steps are ready. Postgres migration steps are written but nothing was run: there is no database server here.

**Not done and why.** Next.js/Remix (needs installs; only helps public search pages), React Native rewrite (not recommended), live Postgres, real-device install, real push delivery, store builds.

**Information needed from you:** (1) the real app id / domain for the store apps, (2) where it will be hosted (HTTPS is required for install and push), (3) which Postgres provider, (4) payment provider in live mode (Paystack or Flutterwave), (5) final logo artwork.

**Checked in Round 132.** Server API tests 110/110 (one run during `npm test` showed 1 failure that did not repeat in four further runs; not traced). Quick regression: store tests, UI tests, and the customer and restaurant audit sweeps finished with 0 problems. t_device_emul (iPhone SE, Pixel 7, iPad Mini; offline reload) needed its path updated to open My kitchen through More, then shows no clipped tabs and no small tap targets with the five/seven-tab bars. Not re-run after this round: the audit sweeps for the other roles.

## Round 133: free testing setup, durable Postgres storage

**Your choices, answered.** Best free testing combination: **Cloudflare Pages** (app) + **Render Free** (API, Frankfurt) + **Neon Postgres Free** (Frankfurt) + **Paystack test mode**. Reasons are in `docs/SETUP-FREE-TESTING.md`. Rejected: Supabase free (pauses after a week idle), Render free Postgres (deleted after 30 days), Fly (needs a card). Flutterwave was not added: one adapter is enough for testing, and a second plugs into `server/src/providers.mjs` later. Different providers are combined on purpose (each is best at its own job).

**Built.**
* Server can store everything in Postgres (`DATABASE_URL`), with no new package: own wire-protocol client (`server/src/pgdb.mjs`), TLS with certificate checking, SCRAM login, write-before-acknowledge, version check against double writers, backups table, reconnect once. Without `DATABASE_URL` it behaves exactly as before.
* `render.yaml` at the top (no Docker), `server/.env.example`, Cloudflare `_headers`, `deploy-site/` folder (built by `node build.mjs`, drag and drop to Cloudflare).
* The app's server address pre-fills from `config.js` or `?api=https://…` (only https, or localhost; anything else is ignored).
* Click-by-click guide: `docs/SETUP-FREE-TESTING.md`.

**Checked.** Postgres 16 on this machine: 7/7 storage tests, API tests 107 pass + 3 skipped under Postgres (those three test file-only features), 110/110 without it; connection with encryption works and strict checking refuses a self-signed certificate; `?api=` pre-fill tested in a browser, including a hostile value.

**Not checked.** Real Neon (its certificate and login), Render's and Cloudflare's live behaviour, Paystack webhooks, push delivery, Flutterwave fees, the wake-up delay from Lagos. The guide's screen names may have changed on those sites.

**Still needed from you:** final logo, real domain and app id (placeholders in place; replacement steps in the guide).

## Round 134: theme and font in one place, settled backend, self-check

**Theme and font.** "Your look" is one card with a Theme field and a Font field. Tapping either opens one list (tabs: Theme, Font, Text size) to choose from. New fonts: **Gentle slant** (readable italic) and five fun ones: Bubble pop, Handwritten note, Retro diner, Street market, Storybook. All are free open-licence Google fonts loaded like the others; the admin font menu picks them up automatically. Not checked: how each font looks on a real phone (this machine cannot download the fonts, so only the font names and italic style were tested).

**Backend settled.** Node + Postgres stays for good (see the decision note in `docs/MOBILE-AND-BACKEND-PLAN.md`). Storage is now one row per collection and writes only what changed, in one atomic statement guarded by the version; older single-row data converts itself on first start (tested).

**Fixes for the items I could not check last time.**
* *Wake-up delay:* the app now asks `/health` until a sleeping server answers, tells the person "Waking the server", and only then sends the real request (tested with a stand-in server that sleeps for three tries). Guide adds a free 5-minute pinger so it rarely sleeps.
* *Neon login and certificate:* the database client uses the same login (SCRAM) and certificate checking as Neon; tested with a local encrypted Postgres, including refusing a wrong certificate. Neon itself cannot be reached from this machine.
* *Paystack:* the server's key check (`ping`) is tested against a stand-in for Paystack's answers. The admin console's **Outside services → Check now** now reports database, Paystack key (test/live), the webhook address, push keys and the allowed app address from the live server, so these are proven on your deployment in one click. Paystack itself cannot be reached from this machine.
* *Phone push:* keys are kept in the database (survive restarts). Delivery to a real phone still needs your phone to subscribe; the check reports whether keys exist.

**Bug found and fixed (the intermittent test failure).** The live-update stream could write to a connection that had already closed, which on a real server can crash the process. It now checks first and drops closed connections. Server tests pass 6 runs in a row (they passed only most runs before).

**Still cannot be proven from here:** real Neon, Render, Cloudflare, Paystack, push to a physical phone, Lagos wake-up time. Use the one-click check after deploying.

## Round 135: portable database, backend-decides audit, hacker tests, automatic off-site copies

**Database that survives a change of provider.** Only ordinary Postgres is used (plain tables, plain SQL), so any Postgres host works. `node server/dist/server.mjs copy-db <from> <to>` moves everything between any two Postgres addresses or the file store, reads it back from the new place, compares every collection and fails if anything differs; it refuses a non-empty target unless `--force`. Tested file→Postgres→file with quotes, emoji and large data.

**Automatic copies in different places.** After every backup (scheduled or by button) the server encrypts it (AES-256-GCM, `FV_BACKUP_KEY`) and sends it to **GitHub** (private repo) and **Google Drive** (own folder, only the app's own files), keeps one on the **server disk** if set, and `tools/pull-backups.mjs` pulls the newest encrypted copy to **your computer** using a token that can fetch nothing else. One destination failing never stops the others; errors never contain tokens; nothing leaves unencrypted (no key = nothing sent). Admin → Backups and Outside services show each place and the last result. `restore-backup <file.fvb> <database>` restores from any copy, checked. Tested with stand-ins for GitHub and Google (upload, pruning, failure isolation, no secrets in errors, tampered file refused). **Not checked against real GitHub or Google** (this machine cannot reach them): token permissions, the Google consent steps and file-size behaviour. Google can expire a key after 7 days if the consent app is left in "testing"; the guide says to publish it.

**Is everything decided by the server?** Yes for all money and state: the server recomputes totals from its own menu, checks balances inside a guarded write, verifies payments with the provider, and the app's numbers are only claims. The app is local-first: it may show an order or balance for a moment before the server answers, and corrects itself (an order the server refuses is marked "not sent"). That is display only; no money moves from the app. If you want money screens to show nothing until the server confirms, say so (small UX change).

**Hacker tests (13 new, `server/test/security.test.mjs`).** Self-made admin on sign-up; forged/expired/other-key/half-finished/revoked tokens; wrong, huge and odd top-up amounts; fake, repeated and parallel payment confirmations; Paystack webhooks (unsigned, wrongly signed, not-yet-paid, repeated); four simultaneous orders against one balance; tampered prices, quantities, fees, discounts, tips; reading or doing other people's things; withdrawals (too much, negative, parallel); oversized and malformed bodies, `__proto__` tricks, wrong methods, path tricks; sign-in guessing; request limits behind a proxy with forged headers; push-address abuse; security headers and cross-site access; start-up refusal of fake payments.

**Holes found and closed this round.**
1. Without a Paystack key the server silently used fake payments that top up wallets for free. It now refuses to start unless `FV_ALLOW_MOCK_PAYMENTS=1`, warns loudly, and the check page labels it.
2. Push addresses accepted any https address (could aim the server at internal services). Now only real push services.
3. Behind a host's proxy every visitor looked like one address, so limits would punish everyone together. Now counts the real visitor (`FV_TRUST_PROXY`) and ignores forged headers; added a general per-visitor limit.
4. A request body of `null`, `[]` or a number caused a server error instead of a refusal.
5. A payment notice that arrived before the provider confirmed was remembered as handled, so the retry was ignored. Now remembered only after success.
6. Tokens kept working after a password change; now revoked. Added HSTS, no-framing, no-referrer, request timeouts, `__proto__` stripping.
7. The live-update stream could write to a closed connection (earlier round).

**Not checked / needs outside help.** Real Neon, Render, Cloudflare, Paystack, GitHub, Google; push to a real phone; Lagos wake-up time. These are developer-written tests, not an independent penetration test: get one before real customers (see `docs/SECURITY.md`). The one-time test failure seen once in `run sheet reaches rostered helpers` did not repeat in more than ten later runs; cause not found.

**Still needed from you:** logo, domain, store app id; decide whether money screens should wait for the server before showing anything; for production, your choice of paid always-on host.

**Added the same round: settings and database keep-warm.**
* The Theme/Font card is gone from the top of every Settings screen (customer, restaurant, courier, chef, caterer, crew, partner). Theme, Font and Text size are only in the **Appearance** row (tabs inside).
* **Database keep-warm.** One tiny demo query every 4 minutes on its own connection into its own table `fv_keepalive`; demo rows delete themselves after 15 minutes; never touches real tables (tested: the real data version and size did not change across pings, real writes still work); never started by tests; a failed ping is ignored and reported. It runs only while people used the app in the last hour and at most 10 warm hours a day, because Neon Free has 100 compute-hours a month and a 24-hour ping would exhaust them in about 17 days and then suspend the database (checked in Neon's published limits). Health-check pings do not count as use. Admin → Outside services shows the count. Not checked against real Neon (its sleep and wake behaviour).

## Round 136: money screens wait for the server (decision made)

**Decision: money is confirmed by the server before it is shown; everything else stays instant.** This is how professional payment apps work: browsing, typing and moving around feel instant, but a balance, "paid", "order placed" and a payout only appear once the server has said so. A slow moment is better than showing money that did not move.

**What changed (live server only; the offline demo is unchanged).**
* An order starts as **"Confirming your order…"** with a note that nothing is charged and the kitchen sees nothing yet. It becomes "Order placed" only when the server accepts it.
* Paying from the wallet **no longer deducts locally**. The balance changes only when the server answers, then the app reloads the server's balance. A refused order shows "Not charged" and the wallet stays as it was, with a plain message.
* Restaurant withdrawals already waited for the server. **Courier, chef and caterer withdrawals were still recorded only on the device**, so on a live server they would have shown a payout that never happened. They are now refused with a plain message ("paid out by the FoodVerse team while the app is in live testing") instead of faking it.

**Tested** (`t_confirm_live.mjs`, against a real local server): in-between state is "confirming, not paid" and the balance has not moved; after the answer the balance equals the server's; a refused order shows not sent, not charged, wallet unchanged on both sides; courier payout refused. The server also correctly refused my first test order because a local-only discount did not match the server's offers, which shows the server, not the app, decides.

**Not finished (open item, needs your decision).** Courier, chef and caterer payouts are not wired to the server yet. Wiring them needs each role's earnings to be read from the server and paid out through Paystack transfers, with the same approvals as restaurants. Until then they are paid manually by your team in the test stage. Say if you want that built next.

## Round 137: chef, caterer and courier payouts go through the server

**Chefs.** On a live server the chef's balance is now read from the server (released escrow less withdrawals) and shown as the server's number, not a local tally. Withdrawing posts to `/wallet/withdraw` with the saved bank (10-digit account, bank code from the list), waits for the server's answer, then re-reads the balance and the payout history. Over-withdrawing, a bad account, and payout holds are refused with a plain message and nothing changes on screen. The server's `GET /wallet` now also returns the last 30 withdrawals for every provider role.

**Caterers.** Their screen was already wired to the server; the old refusal wrapper no longer touches them in practice.

**Couriers: wired now (correcting my earlier note).** I had said couriers had no provider id on the server. Checking the code: accounts made by an admin or a fleet already get one, and the server already credits delivery pay, tips and bonuses to it when the courier enters the customer's code. What was really missing was the courier app reading and withdrawing from that wallet. Now: the courier's balance and payout history are read from the server, and a withdrawal posts to `/wallet/withdraw` and waits for the answer, exactly like the chef. The server also now works out the wallet id itself (`walletPid`): an account with no provider id uses the same `c-<account id>` the pay is credited to, so a courier can never be locked out of money that was credited to them. **A rider who belongs to a fleet company is paid by that fleet** (the server credits the fleet's wallet), so they get a plain message: "Your fleet company pays you. Ask them for your payout."

**Known limits.** The server takes whole naira and a ₦1,000 minimum, so a balance of ₦740 cannot be withdrawn until it grows (this holds for every role). A payout above the dual-approval limit waits for an admin, as before.

**Tested.** `t_confirm_live.mjs` (real local server): courier and chef balances equal the server's (0), not the local 77,777 / 99,999; chef balance equals the server's (0) not the local 99,999; over-withdraw refused; bad account refused before sending; a withdrawal posts the right amount, account and bank code and the balance is re-read; same checks for the courier. Server suite 136/136 (adds chef history, and a courier wallet test: delivery pay lands in the wallet, another courier sees none, below-minimum refused, over-withdraw refused, withdrawal accepted, history shown).

## Round 138: caterer home upgrades, and a money audit of "what still runs only on the device"

**Caterer home.** Added three small things under "Needs you now" and "Next": two money tiles (Ready to withdraw, Helper pay still to settle; both open the wallet), a "Coming up" list with the next three events after the first (with how ready each is), and quick buttons for Helper slots, My team and Wallet.

**Audit method.** Server: 261 routes already cover auth, orders, wallets, withdrawals, groups, loyalty, bookings, chef and catering contracts, crew, shifts, HR, disputes, backups and admin. On the app side every action that moves money or settles a contract was checked to see whether, while linked to a live server, it goes to the server or is refused.

**Result.**
- All chef and catering contract actions go to the server except three; those three are now refused on a server contract: `settleNoDeal` (the server's own timer settles it), `catFast`, and HR "recover from wallet" (it deducted from a balance the server holds, so it only changed the screen). The local clock (`tick`) already skips server items.
- **Live-money tripwire (new).** While linked to a server, any change to a wallet or earnings balance on the device that is not a read-back from the server is recorded (`window.__fvMoneyLocal` and a console line `FV-MONEY-LOCAL`). All 20 live-server browser suites and the live store test ran with it on: no unexpected local balance change was found. The only entries in the store test are the test's own deliberate seeding.
- `t_confirm_live.mjs` now also proves HR recovery is refused while live.

**Still on the device only (none of these move money):** order and booking chats, case evidence files, courier health readings on a second phone, Last Call reservations (refused while live), chargebacks on server contracts (refused while live: "not built yet"). These stay listed as next backend steps. A tripwire catching nothing means the paths exercised are clean, not that every path was exercised.

## Round 139: the five "device only" items from Round 138, done

**A correction first.** I listed order and booking chats as device-only. That was wrong: chats were already on the server (`/chat/:thread`). Nothing to build there.

**Case evidence files (server).** Admin-only routes `POST/GET /admin/files`. Type allow-list, 8 MB per file, a total cap (`FV_FILES_MAX_MB`), sha256 computed by the server, a second upload with the same id but different bytes is refused (409), every add is audited. Stored as blobs (Postgres `fv_blob`, or `blobs/` in file mode). Copy-db and restore carry them with a read-back hash check. Off-site backups embed files only up to `FV_BACKUP_FILES_MAX_MB` (default 20); the backup log says how many were included and how many were left out, so a big evidence set is never silently missing from a backup. The device uploads, then drops its own copy and fetches from the server when someone opens it.

**Last Call (server).** Post, close, reserve, cancel, hand-over with the 4-digit code, no-show sweep, admin close/refund, fee setting. The reserve debits the wallet into escrow; hand-over pays the restaurant less the Last Call fee; cancel and close refund through the ledger. The rules (limits, windows) are shared code, so the app and the server cannot disagree. Restaurant and admin never see the code. The "refused while live" wrapper is gone.

**Chargebacks on server contracts (server).** Open, won, lost are contract actions. Open freezes what is held; while open, confirm / release / cancel / refund / resolve are refused (no double payout). Lost returns held money to the customer and records the unrecovered part as a loss. Admin only, needs the `resolve` permission, and a loss at or above the dual-approval limit goes to a second admin (or emergency access if there is no other approver). Customers and providers never see the chargeback record. The "not built yet" wrapper is gone; the admin screen sends to the server and mirrors its answer.

**Courier shift watching (server).** Readings, speed and distance, "why not counted as active" and the fixed messages now run on the server's clock. The phone only sends readings (or "location off"). Admin board and settings read from the server, so a second phone and the admin console see the same record. A courier only sees their own live shift. The "second device will not see the readings" note is obsolete.

**Tests.** Server: 114 pass (new: evidence files, Last Call, chargebacks incl. second-admin approval, shift watching). Store test: chef/courier payouts, Last Call, evidence, chargebacks, shift watching all go to the server and change no balance locally.

**Naming.** The name was written in about 440 places, not one. `scripts/rename-brand.sh "NewName"` changes the display name everywhere (dry run first, then `--apply`). It leaves lower-case technical names (storage keys, `@foodverse.app` demo accounts, file names) alone so saved data keeps working; change those once the real domain is known.

**Still not verifiable from here:** real Neon / Render / Cloudflare / Paystack / GitHub / Google, real phone push, wake-up timing in Lagos, and an independent penetration test (my own tests are not one). Payout success paths were checked against stand-in replies, not a real Paystack transfer.

**Found by the regression and fixed:** the per-visitor request limit (600 a minute) was reached by one browser holding several linked roles with the live stream off (a refresh is about 11 small requests every 4 s per person, so about 165 a minute each; the browser tests ran up to 1,450 a minute). Real phones also often share one address on a mobile network, so the default is now 1500 a minute (`FV_RATE_LIMIT`); the test run sets it much higher. Login attempts are still limited to 8 a minute per address and account, unchanged. A stale test server left running on port 8813 also caused one false failure; it was killed.

## Round 140: accounts made on the server (from the deployment review)

Checked the review against the code. Confirmed and fixed: sign-up was device-only; the main login only tried the server for helpers; "forgot password" and "choose password" were device-only with no server route; partner applications and approvals never reached the server; the Live server box asked people for a server address.

**Server:** `POST /auth/forgot`, `/auth/reset`, `/auth/change-password` (one-time tokens, only the hash is stored, 30 minutes for reset, 3 days for first password; the reply never reveals whether an email has an account; a reset or change ends older sessions). `POST /partners/applications` (public, rate-limited, one open application per email), `GET /partners/applications/:ref?email=` (applicant status), admin list and `decide` (approve creates the login with an unusable password plus a one-time "choose your password" email; reject and ask-for-more send the note by email). A placeholder `FV_SECRET` is refused at start-up.

**App:** with `api` set in `config.js`, sign-up creates the account on the server first; login asks the server who the person is and opens the right area (admins still use the admin console); forgot / reset use the emailed link (`?reset=` / `?setup=`); change password goes to the server; partner apply goes to the server and the admin queue reads it from there; the Settings "Live server" box becomes a plain account status line. With `production: true`: demo accounts, sample Google/Apple buttons and the sample phone-code step are hidden; the helper-server box starts collapsed.

**Already fine or covered:** proxy addresses (`FV_TRUST_PROXY=1`, now in the setup docs and `.env.example`); short safe message for a bad `DATABASE_URL`.

**Not done (be clear about it):**
- No email is sent until you add a mail key and `FV_APP_URL`; links in emails are untested against a real inbox.
- Bank-name match, selfie/liveness and phone/email codes are still simulated in preview; in production the sample phone-code step is skipped, but real verification needs providers.
- Customer profile (allergies, goals, addresses) is not yet saved at sign-up on the server beyond what already syncs.
- Issue 10 partly fixed: the server no longer writes to Neon when nothing changed (so it can idle). The one-minute sweep timing is unchanged. Issue 12 (free-plan sleep) needs paid hosting before real money is held.

## Round 141: more than one hosting account, one database, no clash

**Built.** Several copies of the server can share one PostgreSQL database. A lease row in the database (decided by the database's own clock) lets exactly one copy answer; the others reply "standing by" and write nothing. The first request to a standby takes over when the holder stops or its lease runs out, after reloading what the old holder saved (a counter tells it when the holder changed, so it never serves stale data). A stopped copy hands over at once. The lease is renewed only by real requests, so an idle server does not keep Neon awake. Every save is still version-checked as a second guard. `/health` answers on all copies and shows `active`. The app accepts several addresses in `config.js`, skips a copy that is standing by or down, remembers the working one, and never repeats a money action that might already have reached a copy.

**Tests.** Two real copies on one Postgres: only one answers; the standby writes nothing; clean hand-over keeps all data; a returning old copy stands by; a copy that dies without saying goodbye is replaced after the lease runs out with all data intact. App test: skips a standing-by copy, switches, and does not resend a POST that may have gone through.

**Not possible, and what to do instead.** Separate Neon accounts are separate databases; running two live would split balances, so there is no automatic Neon failover. The docs give a planned switch (restore the latest backup into the second Neon account, change `DATABASE_URL`). Not tested against real Render accounts (only local copies on one Postgres). Free Render copies still sleep; the client wakes the one it asks, and the first request after a sleep is slow. Failover after a crash takes up to `FV_LEASE_SEC` (120 s).


## Round 142: mail accounts, database mirror, documents on the server, real bank-name lookup, staff sign-in, complete backups

**Built and tested.**
- **Mail:** several Resend/Brevo accounts in a chain; a failing one rests an hour. Admin mail check sends a test.
- **Two Neon accounts:** `DATABASE_URL_2` is mirrored in the background (only changed parts); on an outage-type error the server writes everything it holds to the second database, switches, and a restarted or standby copy picks the newer database, never the stale one. Test: a real database is made unreachable, the next write lands on the second, nothing lost.
- **Applicant documents and selfie:** uploaded to the server (type and content checked, 5 MB each, stored once, fingerprinted), shown to admins in the application drawer, included in backups. Approval is refused until the approving admin has opened every file (recorded in the audit). The selfie carries a signed one-time code the applicant writes on paper, so an old photo is useless.
- **Bank name:** the server asks Paystack who owns the account and compares names itself; the app's own answer is never used. A mismatch needs a written reason from the admin, recorded.
- **Staff sign-in:** one page at `/admin` (password then authenticator code, server-checked). In production the demo shell, demo accounts and the "Open as" bar are gone.
- **Backups with nothing left out:** every evidence/application file is its own encrypted off-site object, sent once; the main backup holds a manifest (id, size, fingerprint); restore refuses if any file is missing or damaged; failures are shown and retried; the old size cap is gone.
- Also: gzip for large replies, `version` in `/health`, CI workflow, optional keep-alive workflow, `UPDATING.md`, `render.yaml` entries.

**Not done / cannot be proven here (be clear).**
- **Selfie liveness and selfie-to-ID face match** run on the server through Didit when `DIDIT_API_KEY` is set (several keys tried in turn; tested only against a stand-in, and the real service's accuracy on Nigerian IDs is unproven; sandbox keys always say Approved). Without a key a person compares by eye. A declined result needs a written reason to approve. **BVN/NIN** lookups are not built. Check Didit's terms before relying on several free accounts. Bank-name lookup is real only with a Paystack key; in test mode it is labelled simulated.
- Real Neon, Render, Cloudflare, Paystack, GitHub, Drive and email delivery were tested only against local stand-ins. First live run should use Admin → Outside services → Check now.
- Mirror limit: changes made in the last minutes before a hard crash of the whole server process (when the primary was already down) can be lost; backups cover the rest.
- Neon Free hours (about 100 CU-hours) cannot keep one database awake 24 hours; the mirror gives a second account's hours, and the server lets the database sleep when idle.
- Backend areas still not built: BVN/NIN lookup, real phone/SMS code sending, live push to phones, store-app (Android/iOS) builds, an independent penetration test, paid-tier hosting for customer money, customer profile details (allergies, goals, addresses) beyond what already syncs at sign-up.

## Round 143: the "not built" list, worked through

**Built and tested here (against stand-ins):**
- **Text-message codes** (Termii, several accounts, DND route): 6-digit code kept only as a hash, 10 minutes, 5 tries, rate limits, signed proof carried by the application; admin sees whether the phone was proved.
- **BVN / NIN** (Dojah, several accounts): checked by the server; the number is never stored (last 4 digits and result only); a non-match needs a written reason. The client no longer claims "face check passed" or "name matched" in live mode.
- **Native phone push** (Firebase HTTP v1 with a service account, no libraries): token registration, send, dead-token cleanup; the app registers itself inside the Capacitor shell. Several `FV_CORS` addresses supported (website plus the store app).
- **Store builds:** `android.yml` (debug APK, signed AAB with a keystore), `ios.yml` (Mac runner), `docs/STORE-APPS.md`.
- **Security:** `scripts/selfscan.mjs` (20 outsider checks, passes on the local server), weekly ZAP scan workflow, `docs/SECURITY.md` unchanged. `scripts/live-check.mjs` reports every outside service from the real server and sends a test email.
- **Paid hosting:** `render.paid.yaml`, upgrade checklist in the setup guide.

**Cannot be fixed from here, by nature (stays with you):**
- An **independent penetration test** is by definition done by someone else. The self-scan and ZAP are cheap, regular checks, not a substitute.
- **Paid hosting** is a purchase and a switch you make; the files are ready.
- **Didit accuracy on Nigerian IDs, real email delivery, real SMS delivery, BVN/NIN answers, Firebase delivery, store review** can only be proven with your real keys and phones; `live-check.mjs` and the 50-applicant calibration steps are how to prove them.
- Store accounts (Google US$25, Apple US$99/year) and a Firebase project are yours to open.

## Round 144: Service accounts page
Super-admin-only admin page (Platform → Service accounts): paste keys for email, SMS, BVN/NIN, face check, phone push, extra server copies and websites; switch on right away or save only; per-account and whole-service switches; up to 10 accounts per service; keys encrypted at rest and never returned; audit-logged; chains rebuild live. Tested (permissions, no secret leakage, duplicates, on/off effect, CORS and server-list effect). Limit: Neon, Render and Cloudflare accounts themselves cannot be created or re-pointed from inside the app (a second Neon URL stays in `DATABASE_URL_2`; the page shows status and the mirror switch).
