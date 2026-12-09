# FoodVerse translation inventory: every file that needs translating

Generated 2026-11-08 from the code by a scan. **7,857 distinct pieces of text in 114 files.** The full list of every string, file by file, is in `TRANSLATION-STRINGS.md` (give that to translators).

## Where translation stands today

- One file does translation now: `src/core/i18n.js`. It holds **48 labels** in Pidgin, Hausa, Yoruba and Igbo. Hausa, Yoruba and Igbo are marked draft.
- It swaps only labels that match exactly, on the phone screens. Of the 7,857 strings found, **42 (0.5%) are covered**. The admin console is English only.
- The "Hire" tab (renamed from "Chefs") and every other label added recently have no translation yet.
- Everything else (sentences, errors, notifications, menus, legal text, server messages) is English only.

## Summary by group

| Group | Who sees it | Priority | Files | Strings | How to translate |
|---|---|---|---|---|---|
| A. Customer app (phone) | Customers and guests | P1 | 11 | 945 | Key file per language. Translate first. |
| F. Shared phone screens and helpers | Everyone on a phone | P1 | 32 | 527 | Key file. Buttons, tabs, empty states, toasts, notice wording. |
| G. App logic messages (store) | Everyone: errors, confirmations, notifications | P1 | 1 | 706 | Move to message keys with placeholders. Do not translate sentence pieces glued together in code. |
| H. Menus, catalogue and AI replies | Customers | P1 | 5 | 588 | Content data. Decide per item: FoodVerse text vs restaurant-written text. |
| I. Legal, contract and safety text | Customers, chefs, caterers, restaurants | P1 | 3 | 160 | Human legal translator. Allergy wording needs a food-safety review. |
| J. Server messages | Whoever triggered the error, on any phone | P1 | 9 | 317 | Return a message code; the phone shows the translated text. |
| B. Restaurant app (phone) | Restaurant owners and staff | P2 | 2 | 270 | Key file. Kitchen words need a food person, not only a translator. |
| C. Courier app (phone) | Riders | P2 | 1 | 116 | Key file. Short, plain sentences: riders read these while working. Pidgin is likely the most useful. |
| D. Chef app (phone) | Private chefs | P2 | 1 | 136 | Key file. |
| E. Partner application (phone) | People applying to join | P2 | 1 | 37 | Key file. Contains what documents are needed. |
| K. Admin console and internal registers | FoodVerse staff only | P3 | 48 | 4,055 | Can stay English at launch. Translate only if staff need it. |
| **Total** | | | **114** | **7,857** | |

Suggested order: P1 groups A, F, G, J, H, I together for one language (customer journey end to end), then P2 groups, then P3 only if needed.

## File by file

### A. Customer app (phone) (P1)

Audience: Customers and guests. Method: Key file per language. Translate first.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/apps/cater.jsx` | 185 | Screen text: 99 text, 22 title, 17 label, 10 placeholder. | “= sz.min && c.minGuests” · “(a.fit.level === 'great' ? 0 : 1) - (b.fit.level === 'great'” · “Caterers ranked for your allergies:” |
| `src/apps/hire.jsx` | 180 | Screen text: 110 text, 19 title, 10 label, 10 prop. | “CHEF_ORDER[a.fit.level] - CHEF_ORDER[b.fit.level] // b.c.rat” · “Matching chefs to your allergies:” · “. Chefs with a dedicated free-from kitchen come first.” |
| `src/apps/account.jsx` | 160 | Screen text: 75 text, 24 title, 21 label, 15 message. | “FINISHED.includes(o.status)); const list = tab === 'active' ” · “; return (” · “x.id === nav.params.order); if (!o) return” |
| `src/apps/customer.jsx` | 128 | Screen text: 80 text, 16 title, 9 prop, 6 label. | “(a.m && a.m.conflicts.length ? 1 : 0) - (b.m && b.m.conflict” · “Deliver to” · “Try "high protein lunch, no shellfish"” |
| `src/apps/auth.jsx` | 111 | Screen text: 83 text, 9 label, 6 placeholder, 5 message. | “FoodVerse” · “Eat what fits you.” · “Already have an account?” |
| `src/apps/hirekit.jsx` | 64 | Screen text: 18 title, 14 text, 10 sub, 9 prop. | “No extra rules yet.” · “x !== g) : [...rules.goals, g]); const on = mode === 'online” · “No allergens selected. The chef is not asked to avoid anythi” |
| `src/apps/customer2.jsx` | 62 | Screen text: 34 text, 6 title, 6 label, 4 aria-label. | “Thinking…” · “listed(s, r) && !isSuspended(s, 'rest:' + r.id) && (r.name +” · “d.on && (cat === 'All' // d.cat === cat) && (d.name + d.desc” |
| `src/apps/offers.jsx` | 26 | Screen text: 9 text, 7 label, 4 aria-label, 2 title. | “You fund these offers. The customer pays less and you earn l” · “FoodVerse campaigns” · “By FoodVerse” |
| `src/apps/caterkit.jsx` | 13 | Screen text: 13 text. | “0); return (” · “Alias only” · “No photos” |
| `src/apps/evidence.jsx` | 9 | Screen text: 4 text, 2 aria-label, 1 placeholder, 1 label. | “x.id === view); return (” · “Evidence photos” · “Add photo” |
| `src/apps/foodkit.jsx` | 7 | Screen text: 7 text. | “No nutrition info” · “; if (m.conflicts.length) return” · “Restaurant kitchens often cook with factory-made seasoning c” |

### F. Shared phone screens and helpers (P1)

Audience: Everyone on a phone. Method: Key file. Buttons, tabs, empty states, toasts, notice wording.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/core/ui.jsx` | 100 | Shared components: buttons, empty states, notifications list, help screen, payouts screen, chat sheet. | “= 60 ? 'var(--gold)' : 'var(--danger)'); return (” · “No messages yet. Say hello.” · “!x.read).length; return (” |
| `src/apps/mywork.jsx` | 49 | Staff “My work” screen (clock in, leave, payslips) shown inside restaurant, courier and chef apps. | “a.key === key && a.policy === x.id && a.v === x.v)); const d” · “Your record is closed. You can still see your payslips and p” · “Clock out” |
| `src/data/cases.js` | 38 | Screen text: 32 data, 6 prop. | “Customer support” · “Operations” · “Trust and safety” |
| `src/data/refunds.js` | 30 | Screen text: 28 data, 2 prop. | “Payment reference” · “Order did not arrive” · “Wrong or missing items” |
| `src/data/books.js` | 29 | Screen text: 28 data, 1 prop. | “Parboiled rice” · “, 40, 15, 1800), chicken: I(” · “, 25, 10, 4200), tomato: I(” |
| `src/main.jsx` | 27 | App shell: loading and error screens, demo panel. | “Something went wrong” · “This screen hit a problem. Your data is safe.” · “Back to start” |
| `src/data/trust.js` | 25 | Screen text: 24 data, 1 prop. | “+ c; if (!seen(key)) out.push({ key, name: c, kind:” · “Many refunds” · “Chargebacks” |
| `src/core/themes.jsx` | 22 | Screen text: 12 prop, 6 text, 2 label, 1 aria-label. | “Choose a look” · “Applies to every screen in this app. Saved on this device.” · “Changes the main labels and buttons. Saved on this device. A” |
| `src/data/menumod.js` | 18 | Screen text: 17 data, 1 text. | “m * f // d.price” · “Allergen information missing or wrong” · “Misleading description or photo” |
| `src/core/attention.js` | 17 | Screen text: 14 prop, 3 text. | “n.title === 'A notice from FoodVerse' && now - (n.ts // 0)” · “o.rest === 'royal' && o.mine && stars(o) != null && stars(o)” · “a + d)) + .25, peak = (tone.g // .22) * (sev === 'danger' ? ” |
| `src/data/ledger.js` | 17 | Screen text: 9 prop, 8 data. | “Customer payments” · “Restaurant earnings” · “Rider earnings” |
| `src/data/moderation.js` | 17 | Screen text: 16 data, 1 text. | “(i.status === 'hidden' // i.status === 'upheld') && i.rating” · “Abusive or threatening language” · “Shares private details” |
| `src/data/playbooks.js` | 17 | Screen text: 17 data. | “foreign object” · “Take ownership of the incident and write the first note” · “Contact the customer or affected person and record what they” |
| `src/apps/attention.jsx` | 13 | Screen text: 10 text, 1 title, 1 sub, 1 message. | “it.cat && p.sound && p[it.cat] && (it.sound // (it.n != null” · “i.sev === 'danger').length; return (” · “nav.go(it.go === 'docs' ? R.docs : it.go, it.params); return” |
| `src/data/profiles.js` | 13 | Screen text: 13 data. | “not enough data” · “Accept time is from order placed to accepted. Prep overrun i” · “Delivery time is pickup to delivered. Failure rate counts re” |
| `src/data/roster.js` | 12 | Screen text: 10 data, 2 prop. | “The restaurant is set to open that day” · “}, full: { l:” · “has no day off” |
| `src/data/fleet.js` | 11 | Screen text: 11 data. | “Accident or injury” · “Harassment or threat” · “Vehicle breakdown” |
| `src/data/totp.js` | 11 | Screen text: 8 data, 3 text. | “(i * 8)) & 255); let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = ” · “64 ? sha1(key) : key.slice(); while (k.length” · “(i * 8)) & 255); const h = hmacSha1(key, msg), o = h[19] & 1” |
| `src/data/zones.js` | 11 | Screen text: 11 data. | “Boundary description (streets or landmarks)” · “Postcodes, separated by commas” · “Furthest delivery distance (km)” |
| `src/data/insight.js` | 9 | Screen text: 8 data, 1 text. | “now - b && o.t0” · “, timeZone: tz //” · “Afternoon” |
| `src/data/comp.js` | 8 | Screen text: 5 prop, 2 data, 1 text. | “o.by === email && now - o.at” · “Apology only” · “Apology credit” |
| `src/data/pricing.js` | 8 | Screen text: 6 prop, 2 text. | “p.result === 'scheduled' && p.effective && p.effective” · “Date.now() - (o.tDone // o.t0 // 0)” · “Restaurant commission (%)” |
| `src/core/i18n.js` | 5 | The existing label-swap table (48 labels × Pidgin, Hausa, Yoruba, Igbo). Hausa, Yoruba and Igbo are marked draft. It swaps only exact matching labels, so it covers a tiny part of the app. | “Nigerian Pidgin” |
| `src/core/qr.js` | 5 | Screen text: 4 text, 1 message. | “10) throw new Error('Text is too long for this code.'); cons” · “put(b, 8)); put(0, Math.min(4, dataLen * 8 - bits.length)); ” · “rs(b, ecn)), out = []; for (let i = 0; i” |
| `src/data/geo.js` | 5 | Screen text: 3 text, 2 data. | “= from && n” · “= from // n” · “isFinite(la) && isFinite(lo) && Math.abs(la)” |
| `src/core/img.js` | 4 | Screen text: 4 message. | “Choose an image file (JPG or PNG).” · “That image is larger than 12 MB.” · “Could not read that file.” |
| `src/apps/index.js` | 1 | Screen text: 1 message. | “unknown app” |
| `src/core/art.jsx` | 1 | Screen text: 1 text. | “); const [em, hue] = TILE[k] // ['🍽️', 160], size = Math.max” |
| `src/core/ids.js` | 1 | Screen text: 1 text. | “= 5 && out.length” |
| `src/core/push.js` | 1 | Screen text: 1 prop. | “unknown error” |
| `src/core/sha256.js` | 1 | Screen text: 1 text. | “0); const h = H0.slice(), w = new Uint32Array(64); for (let ” |
| `src/core/toast.jsx` | 1 | Screen text: 1 text. | “cur); if (!t) return null; return” |

### G. App logic messages (store) (P1)

Audience: Everyone: errors, confirmations, notifications. Method: Move to message keys with placeholders. Do not translate sentence pieces glued together in code.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/store/index.js` | 706 | All error, confirmation and notification wording produced by app logic (orders, hiring, HR, group orders, cases). Includes push titles. Highest reuse: every screen shows these. | “!!o.on && (!o.startsAt // o.startsAt” · “!o.on ? 'paused' : o.endsAt && o.endsAt” · “x.code === c); if (!p // !p.on) return 'That code is not val” |

### H. Menus, catalogue and AI replies (P1)

Audience: Customers. Method: Content data. Decide per item: FoodVerse text vs restaurant-written text.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/data/seed.js` | 251 | Dishes, restaurants, allergens, goals, cuisines, extras, onboarding stories, FAQ and sample reviews. | “Royal Taste Restaurant” · “Domino Pizza” · “Mama Put Express” |
| `src/data/catering.js` | 205 | Caterers, packages, add-ons, event types, size labels. | “Guests serve themselves from heated stations.” · “Plated service” · “Waiters serve each guest at their table.” |
| `src/engine/catering.js` | 46 | Screen text: 36 data, 9 prop, 1 text. | “= s.min && n” · “Event and service” · “Food-safety and dietary rules (must follow)” |
| `src/engine/match.js` | 44 | Screen text: 36 data, 5 prop, 3 text. | “(user.allergens // []).includes(a)); const pV = clamp(d.prot” · “= 350 && d.kcal” · “(f.max == null // d.price” |
| `src/engine/assistant.js` | 42 | The AI helper’s replies and prompts. | “Find food” · “Nutrition” · “Orders and help” |

### I. Legal, contract and safety text (P1)

Audience: Customers, chefs, caterers, restaurants. Method: Human legal translator. Allergy wording needs a food-safety review.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/engine/contract.js` | 72 | Contract clauses and milestone wording for chef and caterer hires. | “(!c // rem” · “Parties and service” · “Food-safety rules (must follow)” |
| `src/data/legal.js` | 51 | Legal and data-protection record wording. | “r.status === 'done' // r.status === 'refused' ? 'closed' : r” · “Courier agreement” · “Merchant and settlement agreement” |
| `server/src/contracts.mjs` | 37 | Screen text: 37 message. | “Choose a valid date.” · “Choose a valid time.” · “Rules are missing.” |

### J. Server messages (P1)

Audience: Whoever triggered the error, on any phone. Method: Return a message code; the phone shows the translated text.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `server/src/server.mjs` | 218 | Screen text: 218 message. | “Unknown record set:” · “Duplicate or missing id in” · “Only the Super admin can change the settings of” |
| `server/src/orders.mjs` | 68 | Screen text: 68 message. | “Only the restaurant, or an admin for it, can publish its men” · “A menu has up to 400 dishes.” · “A dish is not valid.” |
| `server/src/groups.mjs` | 19 | Screen text: 19 message. | “A dish in the group order is not valid.” · “That group order was not found. Check the code.” · “Only the person who started the group order can do this.” |
| `server/src/auth.mjs` | 3 | Screen text: 3 message. | “Sign in again.” · “Your session expired. Sign in again.” · “Too many attempts. Wait a minute and try again.” |
| `server/src/notify.mjs` | 3 | Screen text: 3 message. | “An email provider needs an API key and a verified sender add” · “Email provider:” · “Unknown email provider:” |
| `server/src/providers.mjs` | 3 | Screen text: 3 message. | “PAYSTACK_SECRET_KEY is required for the paystack provider” · “Payment provider:” · “The provider has no payout bank details yet.” |
| `server/src/db.mjs` | 1 | Screen text: 1 message. | “db.json is corrupt:” |
| `server/src/totp.mjs` | 1 | Screen text: 1 message. | “bad secret” |
| `server/src/webpush.mjs` | 1 | Screen text: 1 message. | “Push message is too long.” |

### B. Restaurant app (phone) (P2)

Audience: Restaurant owners and staff. Method: Key file. Kitchen words need a food person, not only a translator.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/apps/restaurant.jsx` | 182 | Screen text: 95 text, 27 title, 19 label, 12 message. | “Mark ready” · “Update prep time” · “Item out of stock” |
| `src/apps/rcater.jsx` | 88 | Screen text: 54 text, 9 title, 7 message, 5 prop. | “sets[k].includes(b.status)).length; return (” · “Final menu” · “Declare every dish and its allergens. We scan them against t” |

### C. Courier app (phone) (P2)

Audience: Riders. Method: Key file. Short, plain sentences: riders read these while working. Pidgin is likely the most useful.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/apps/courier.jsx` | 116 | Screen text: 68 text, 18 title, 13 message, 7 label. | “Allergy order” · “Your location” · “Show me to the customer” |

### D. Chef app (phone) (P2)

Audience: Private chefs. Method: Key file.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/apps/chef.jsx` | 136 | Screen text: 69 text, 27 title, 9 label, 9 message. | “No active jobs.” · “Propose a fee” · “Respond within” |

### E. Partner application (phone) (P2)

Audience: People applying to join. Method: Key file. Contains what documents are needed.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/apps/partner.jsx` | 37 | Screen text: 20 text, 7 title, 6 message, 2 label. | “d.status !== 'verified').length; return (” · “Waiting for approval.” · “Account suspended.” |

### K. Admin console and internal registers (P3)

Audience: FoodVerse staff only. Method: Can stay English at launch. Translate only if staff need it.

| File | Strings | What it holds | Examples |
|---|---|---|---|
| `src/data/register.js` | 721 | Internal master information register (field names, purposes). Staff-only. | “Customer information and preferences” · “Optional preferences must stay genuinely optional. Allergy a” · “Restaurant information and business operations” |
| `src/data/docs.js` | 265 | Verification document templates and requirement wording (used by admins and shown to applicants). | “Restaurant” · “Business partner” · “Logistics” |
| `src/apps/admin/hr.jsx` | 264 | Screen text: 101 text, 57 label, 36 aria-label, 33 title. | “l.status === 'pending').length; return (” · “You can view HR records but not change them. Your role is no” · “!a.out && a.date === now); return (” |
| `src/data/regs.js` | 222 | Screen text: 208 data, 14 prop. | “An unapproved restaurant cannot become orderable. Licences w” · “Approving here records the decision. Money moves through Pay” · “A failed payment can be retried once: the button disappears ” |
| `src/apps/admin/misc.jsx` | 167 | Screen text: 93 text, 16 aria-label, 15 title, 15 sub. | “Save code” · “Description shown to customers” · “Percentage off” |
| `src/apps/admin/docs.jsx` | 166 | Screen text: 59 prop, 52 text, 20 title, 15 label. | “f.required && !String(v[f.k] // '').trim()); return (” · “Ask to renew” · “!x.a.allowed).length; return (” |
| `src/data/hr.js` | 164 | Screen text: 125 data, 26 text, 13 prop. | “h.date)), wk = new Set(hr.cfg.workWeek); let n = 0; for (let” · “(d.status === 'missing' ? 'missing' : d.exp && daysUntil(d.e” · “l.key === key && ['pending', 'approved'].includes(l.status) ” |
| `src/apps/admin/pages.jsx` | 162 | Screen text: 75 text, 27 title, 22 sub, 21 label. | “D.transactions(s), [s]), q = D.queues(s), m = D.monitor(s), ” · “Nothing needs your attention.” · “All transactions” |
| `src/apps/admin/books.jsx` | 159 | Screen text: 71 text, 33 label, 19 sub, 17 aria-label. | “Opening the books…” · “Math.max(0, Math.round((Date.now() - (o.t0 // Date.now())) /” · “All restaurants” |
| `src/data/recbooks.js` | 127 | Screen text: 105 data, 22 prop. | “Restaurant inspections” · “Dates, officer and result of each hygiene inspection, with f” · “Food safety records” |
| `src/apps/admin/drawers.jsx` | 121 | Screen text: 91 text, 9 title, 8 label, 7 message. | “a.first - b.first) : []; return (” · “What the people involved see:” · “(short code only). The full ID below is for admins.” |
| `src/apps/admin/accountability.jsx` | 108 | Screen text: 52 text, 15 label, 12 prop, 11 title. | “(cat === 'all' // e.cat === cat) && (!q // (e.action + ' ' +” · “Check the record is intact” · “The record is intact.” |
| `src/data/roles.js` | 94 | Screen text: 60 data, 34 prop. | “Super admin” · “Everything, including fees, team, access and data. Keep this” · “Executive and governance” |
| `src/apps/admin/server.jsx` | 91 | Screen text: 46 text, 13 label, 9 title, 9 aria-label. | “Verify and connect” · “Start it with” · “FV_SECRET=… FV_ADMIN_EMAIL=… FV_ADMIN_PASSWORD=… node server” |
| `src/apps/admin/extra.jsx` | 87 | Screen text: 61 text, 7 aria-label, 5 label, 4 placeholder. | “'data:image/svg+xml;utf8,' + encodeURIComponent(`” · “SAMPLE PAGE: this seeded demo record has no real upload” · “Your browser cannot show this PDF here. Use Download.” |
| `src/data/opsrec.js` | 84 | Screen text: 82 data, 1 text, 1 prop. | “= w.from && now” · “Supplier or packaging label” · “Trading name” |
| `src/apps/admin/desk.jsx` | 73 | Screen text: 35 text, 11 label, 8 title, 7 sub. | “target * .75 && waited” · “r.id === cur); return (” · “How the Support desk works.” |
| `src/apps/admin/index.jsx` | 70 | Screen text: 60 text, 5 aria-label, 3 message, 1 placeholder. | “, exceptions:” · “, refunds:” · “, trustdesk:” |
| `src/apps/admin/gov.jsx` | 69 | Screen text: 42 text, 7 label, 6 title, 6 sub. | “x.role === 'admin').length” · “Sensitive actions are blocked.” · “Only one admin account exists, so nobody can approve changes” |
| `src/apps/admin/meet.jsx` | 64 | Screen text: 39 text, 5 label, 5 aria-label, 5 message. | “: x.status === 'scheduled' ?” · “Scheduled by” · “· started by” |
| `src/apps/admin/partners.jsx` | 64 | Screen text: 32 text, 16 label, 8 aria-label, 2 sub. | “d.status !== 'verified').length], ...(m ? [['money', 'Earnin” · “Suspended” · “Change terms” |
| `src/apps/admin/team.jsx` | 61 | Screen text: 33 text, 8 title, 6 label, 5 sub. | “Unassigned” · “Team chat is off for you.” · “A super admin can turn on chat and calls for each admin on t” |
| `src/apps/admin/lab.jsx` | 53 | Screen text: 28 text, 8 label, 8 sub, 7 title. | “(i ? 'L' : 'M') + X(i + o).toFixed(1) + ' ' + Y(v).toFixed(1” · “Sample data” · “Sample data.” |
| `src/apps/admin/refunds.jsx` | 49 | Screen text: 23 text, 11 prop, 7 label, 3 empty. | “Mark recovered” · “one person, two keys” · “= R.cfg.slaHours &&” |
| `src/apps/admin/exceptions.jsx` | 39 | Screen text: 27 text, 4 label, 3 sub, 2 title. | “x.key === view); return (” · “How the Exception centre works” · “It is a single to-do list for the whole console. Disputes, s” |
| `src/apps/admin/register.jsx` | 39 | Screen text: 13 text, 8 prop, 6 label, 4 aria-label. | “This is a register and a specification, not a promise that e” · “c.n + '. ' + c.name).join('; ') :” · “Holds records from other domains (reports, audit)” |
| `src/apps/admin/menumod.jsx` | 38 | Screen text: 16 text, 7 prop, 6 label, 4 title. | “Take off sale” · “Put back on sale” · “; return (” |
| `src/apps/admin/trust.jsx` | 36 | Screen text: 13 text, 9 prop, 7 label, 3 empty. | “Recommend restriction” · “A flag is a concern, not a finding. Trust staff can recommen” · “Raise a flag” |
| `src/apps/admin/comp.jsx` | 31 | Screen text: 11 prop, 6 text, 6 label, 5 title. | “Goodwill offers come from a fixed list with limits, so staff” · “Give an offer” · “Add offer” |
| `src/apps/admin/recon.jsx` | 30 | Screen text: 20 text, 4 title, 3 prop, 2 aria-label. | “!used.has(t.key) && Math.abs(t.amount - a)” · “What is reconciliation, and how does this work?” · “Your bank or Paystack keeps its own record of money that mov” |
| `src/apps/admin/welfare.jsx` | 30 | Screen text: 10 text, 9 prop, 7 label, 2 title. | “r.status === 'closed' ? null :” · “; return (” · “If a courier is in danger now, contact emergency services fi” |
| `src/apps/admin/security.jsx` | 25 | Screen text: 15 text, 2 aria-label, 2 title, 2 message. | “Two-step sign-in” · “After your password, the app asks for a 6-digit code from an” · “Turn on two-step sign-in” |
| `src/apps/admin/zones.jsx` | 25 | Screen text: 10 text, 8 prop, 6 label, 1 empty. | “z.status === 'active').length; return (” · “Zones start empty: add the areas you serve. A new zone or a ” · “Add a zone” |
| `src/apps/admin/charts2.jsx` | 24 | Screen text: 15 text, 4 aria-label, 4 label, 1 title. | “H - v / max * H, W = 90; return (” · “ucl // d.v” · “x.b - y.b).slice(0, 10); if (!list.length) return” |
| `src/apps/admin/restops.jsx` | 24 | Screen text: 13 text, 6 label, 2 empty, 2 prop. | “); const nb = rec.branches.length, fp = OP.filled(rec.profil” · “These are records kept by FoodVerse staff for each restauran” · “The commission rate is a platform setting (Settings). Bank a” |
| `src/data/accountability.js` | 23 | Screen text: 23 data. | “Payouts held” · “Payouts resumed” · “Promo paused” |
| `src/apps/admin/moderation.jsx` | 22 | Screen text: 8 text, 8 prop, 5 label, 1 empty. | “Record appeal” · “Uphold hiding” · “; return (” |
| `src/apps/admin/pricing.jsx` | 22 | Screen text: 9 text, 3 title, 3 label, 2 sub. | “Fee changes are proposed here, checked against a guardrail (” · “Send for approval” · “Largest one-step change” |
| `src/apps/admin/data.js` | 19 | Screen text: 17 prop, 2 text. | “a.role === 'admin').length” · “now); /* a snoozed item that becomes more urgent, or runs pa” · “Customer payment” |
| `src/apps/admin/recbooks.jsx` | 19 | Screen text: 10 text, 4 message, 1 aria-label, 1 placeholder. | “hasRolePerm(role, BK.BOOKS[k].perm) // hasRolePerm(role, 'au” · “Your role has no record books.” · “Signed registers kept by staff. Rows are never deleted: a wr” |
| `src/apps/admin/ledger.jsx` | 17 | Screen text: 7 text, 6 label, 1 placeholder, 1 aria-label. | “!q // (j.ref + ' ' + j.memo).toLowerCase().includes(q.toLowe” · “Download journals (CSV)” · “Out of balance” |
| `src/apps/admin/simple.jsx` | 17 | Screen text: 4 text, 4 label, 4 sub, 3 title. | “!r.demo && r.st === 'Active' && r.lic && days(r.lic)” · “All clear.” · “Nothing needs you right now.” |
| `src/apps/admin/playbook.jsx` | 14 | Screen text: 6 text, 3 prop, 2 title, 2 label. | “Starting steps, not legal advice. Your food-safety adviser s” · “Edit these steps” · “Mark step done” |
| `src/apps/admin/profiles.jsx` | 13 | Screen text: 7 text, 4 empty, 1 placeholder, 1 aria-label. | “not enough data” · “How these are worked out.” · “sh ? v(hours(r.id)) :” |
| `src/apps/admin/registers.jsx` | 13 | Screen text: 11 text, 1 empty, 1 label. | “(v ? 'Yes' :” · “Starter records.” · “The rows below are examples to show how each register works.” |
| `src/apps/admin/assistant.jsx` | 12 | Screen text: 6 text, 2 prop, 1 title, 1 sub. | “now - t.ts” · “Read only” · “What does "rule-based helper" mean?” |
| `src/apps/admin/riderlive.jsx` | 10 | Screen text: 5 text, 1 title, 1 sub, 1 label. | “Safety tool, not a tracker.” · “You see a rider only while they are online, never off shift.” · “Connect the live server (Live server page) to see riders. Po” |
| `src/apps/admin/ui.jsx` | 8 | Screen text: 6 text, 2 aria-label. | “; return (” · “d.v), 1), w = 100 / data.length; return (” · “This section hit a problem” |

## Text the scan cannot see (also needs translating)

- **Sentences built from pieces in code**, such as `` `${n} items` `` or "Waiting on " + names. These need message templates with placeholders and plural rules, not word-by-word swaps.
- **Icon-only buttons and images with words in them**: screen-reader labels (aria-label) that were missed, and any picture containing text.
- **Dates, times and numbers**: day and month names, 12h or 24h, ₦ formatting, phone formats (`src/core/format.js`).
- **Exports and documents**: CSV column headings, contract and invoice PDFs, receipts (`src/core/ui.jsx` saveFile and the admin exports).
- **Push notifications and the communication log**: the title and body sent to phones, and their category names (`src/store/index.js`, `server/src/webpush.mjs`).
- **Restaurant-written content**: dish names, descriptions and bios typed in by restaurants. Decide whether FoodVerse translates these or lets each restaurant add a version per language.
- **Search and AI matching**: allergen, dish and goal words in `src/engine/match.js` and `assistant.js` must also understand local names (Yoruba, Hausa, Igbo, Pidgin) and spelling variants.
- **Layout**: Hausa, Yoruba and Igbo text is often longer; check tab bar, buttons and tables for cut-off text. Right-to-left only matters if Arabic is added.

## Words that must keep one meaning (start of the glossary)

Most-used words in the phone apps. Agree one translation for each before starting: order, return, chef, code, customer, enter, account, already, must, foodverse, least, name, delivery, contract, food, kitchen, pick, restaurant, time, rules, first, request, sign, dish, admin, review, caterer, length, open, characters, orders, cannot, write, every, allergens, password, found, date, const, courier.

Always agree these: order, hire, booking, contract, rider/courier, payout, collection code, allergen, severe allergy, deposit, refund, dispute, shift, clock in.

## How to translate properly, in order

1. Move visible text out of the code into one key file per language (for example `src/locales/en.json`, `pcm.json`, `ha.json`). Replace inline text with keys. Today only 48 labels work this way.
2. Use a message format with placeholders and plurals so "1 item / 2 items" and "Waiting on Chioma, Tunde" read correctly.
3. Make server errors return a code plus values; the phone shows the translated message.
4. Translate P1 groups for one language first, end to end, and test the whole customer journey in it.
5. Use human translators for group I (legal, contracts, allergy and safety text). Get a food-safety review of allergy wording in every language.
6. Add a pseudo-language test (long, accented text) to catch cut-off layouts before real translations arrive.
7. Mark any machine-assisted translation as draft in the app, as `i18n.js` already does, until a native speaker has checked it.
