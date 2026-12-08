# Running FoodVerse at zero cost (pilot)

Prices and free allowances change. Check each provider's page before you rely on a number below.

## What can be free
| Need | Free way | Catch |
|---|---|---|
| App page (the single HTML file) | Cloudflare Pages, Netlify, GitHub Pages | None for a pilot |
| API server | Your own computer plus a free Cloudflare Tunnel (HTTPS included), or an always-free cloud VM (for example Oracle Cloud Always Free) | The computer must stay on. Cloud VMs usually ask for a card to verify you |
| Free "sleeping" hosts (Render free and similar) | Works for demos | They sleep when idle and the disk is wiped on restart, so a JSON database would lose data. Do not use for real contracts or money |
| HTTPS | Free from the host or Cloudflare Tunnel | None |
| Payments | Paystack has no monthly fee, test mode is free with test keys | A fee is taken per live transaction. Payouts (Transfers) need a funded balance |
| Urgent email | Brevo (about 300 a day free) or Resend (about 100 a day free) | You must verify a sender address. Set `BREVO_API_KEY` or `RESEND_API_KEY` and `FV_ALERT_FROM` |
| SMS | No dependable free option | Use email and browser notifications, or pay per SMS later (Termii, Twilio) |
| Phone push | Free in principle (Web Push or Firebase Cloud Messaging) | Built: see "Phone push" below |
| Document and photo storage | The server's data folder on a disk that survives restarts, or a free tier such as Supabase (about 1 GB) or Cloudflare R2 | Files are not yet moved out of the browser demo |
| Calls between admins | Jitsi Meet public rooms | Free, but hosted by a third party. FoodVerse does not record |

## Recommended zero-cost path
1. Host the app page on Cloudflare Pages or Netlify.
2. Run the server on a computer you control: `cp .env.example .env`, fill it in, `npm i && npm start`.
3. Expose it with a Cloudflare Tunnel and put the tunnel address in `FV_CORS` and on the app's Live server page.
4. Keep `PAYSTACK_SECRET_KEY` empty (mock) or use a `sk_test_` key. Add a Brevo key for alert email.
5. Use fake data until you have had legal advice about holding customer money, documents and health data.

## Keeping keys safe
Keys live only in the server's environment. The browser app talks to your server and never to Paystack, Brevo or Resend directly.
The server verifies Paystack's webhook signature, decides every amount itself and never returns a key in any response (a test checks this).

## Not free, or not done yet
* Legal and tax advice before real money.
* A durable database for real volume (swap `src/db.mjs` for Postgres; Neon and Supabase have free tiers with limits).
* SMS, phone push, and moving every user's files to private storage.

## Phone push (free)
The server sends Web Push itself (VAPID plus encrypted messages), so there is no push provider to pay for.
1. Host the app over HTTPS with `public/sw.js` at the site root, next to `index.html` (Cloudflare Pages or Netlify do this if you copy the file into the build folder).
2. Keys are created on first use and kept in the server's data. To keep them across a disk wipe, set `FV_VAPID_PUBLIC` and `FV_VAPID_PRIVATE` (print a pair with `node -e "import('./src/webpush.mjs').then(m=>console.log(m.makeVapid()))"`). Set `FV_PUSH_SUBJECT` to `mailto:you@yourdomain`.
3. A customer opens Settings, then Turn on phone push, while signed in on the live server.
4. Pushes go out when a chef or caterer declines or cancels, and when an admin calls `POST /push/notify`.
iPhone only receives web push after FoodVerse is added to the Home Screen (iOS 16.4 or later).

## Shared support desk and meeting scheduler

With the server linked (Admin > Live server > Link demo accounts), tickets, meetings, minutes, actions, the knowledge base and service levels are kept on the server as one shared copy (`/admin/desk`, with a revision number so a stale save is refused and the admin is told). Every admin console reloads it every few seconds. A signed-in customer, chef or restaurant request reaches the desk through `/tickets/intake` even with no admin console open, and safety requests push to admin phones.

The server sweep (every minute) starts meetings marked auto-start and sends the 10-minute reminder, signed "FoodVerse (automatic)" in the meeting log and the hash-chained audit, and pushes to the invited roles that have a phone subscription.

Limits: the desk is saved as one document, so two admins changing the same thing in the same few seconds means the later save is refused and reloaded (the admin sees a message). Admin permissions inside the desk are enforced by the console, and the server only checks that the caller is an admin. Replies to a customer still reach that customer's own app only through the notifications and Web Push, not through a server inbox.

Request conversations: each ticket's messages are kept on the server (`/tickets/:id/message`, `/tickets/mine`). A signed-in customer, chef or restaurant sees admin replies and ticket status from any device, can follow up from there (which reopens the ticket for the desk), and gets a phone push when support replies. Only the person who raised a request, and admins, can write on it.

Couriers: "Link demo accounts" now also creates a demo courier (David Musa, david@foodverse.app). A courier account has no contracts; it exists so courier help requests reach the desk and replies come back to every device they sign in on.

## Food orders on the server (Royal Taste, while server mode is on)

A customer's order from Royal Taste is recorded on the server: the payment is held in escrow, the restaurant accepts, declines or marks it ready, a courier claims it, picks it up and delivers it, and the money moves only when the courier enters the customer's 4-digit delivery code. On delivery the held amount is split exactly: the restaurant gets the subtotal minus its own discounts and the food commission (config `foodFeePct`, default 10%), the courier gets the courier fee, FoodVerse keeps the rest. Decline or cancel refunds everything. Restaurants and couriers read their balances from `/wallet`, and every step is in the hash-chained audit log. The code is never sent to the restaurant or the courier's phone, the server checks it, and 5 wrong tries lock the delivery.

Menus and prices: the restaurant app publishes its dishes and extras to the server (`/menu`, automatically when linked and when its menu changes). The server then refuses any order whose item is not on the menu, is switched off, has an unknown extra or a price different from the menu price plus its extras, and caps the delivery fee (`maxFoodFee`, default 5000), the tip (20000) and total discounts (`maxFoodDiscountPct`, default 60% of the subtotal). An order with no published menu is not taken by the server.

Card payment: placing an order starts a payment with the configured provider. With Paystack the customer is sent to the checkout page, the order stays hidden from the kitchen as "unpaid" until the browser or the Paystack webhook confirms the payment (amount checked, confirmed once only), and an order not paid within 30 minutes closes. The Paystack charge reference is kept, so a decline or cancel refunds against the real charge. With the mock provider the payment clears immediately.

Limits: The Paystack path is tested here with a stand-in for Paystack's API, not against Paystack itself: run it in Paystack test mode with your own keys before going live. Only restaurant `royal` takes server orders; other restaurants and the simulated couriers stay in the browser demo.

Discounts: admins publish food promo codes and admin offers, and the restaurant publishes its own offers (`/pricing`, automatic when linked and when they change). The server works out the discount itself (code, minimum, cap, schedule, new-customer-only) and refuses an order whose discount differs by even ₦1, so a customer's app cannot invent or inflate one. Restaurant-funded discounts reduce the restaurant's share; codes and FoodVerse offers come out of FoodVerse's share. Promo limits: a code can have a total-use limit, a per-person limit and a first-order-only rule; the server counts uses from its own orders (declined, cancelled and unpaid-expired orders do not count) and refuses the order with the reason. Existing customers cannot use a first-order-only code such as WELCOME10.

## More restaurants on the server

A restaurant takes server orders once its menu is published. Restaurants with their own app publish it themselves; for the others an admin switches them on (Admin > Live server > "Restaurants taking orders on the server"), which publishes their menu and offers. An admin can then accept, decline or mark ready for a restaurant that has no app (Food orders > the order), and can cancel and refund any open server order, including one already picked up. Each action is recorded under the admin's own email in the audit log and on the order. The restaurant phone app is still tied to one restaurant (Royal Taste), so a second restaurant needing its own app would need the app to carry the restaurant it belongs to; until then, admins act for it.

Limits: admins keep other restaurants' menus current from the console (the demo copies the console's menu); a restaurant not on the server stays in the browser demo, with simulated kitchens and couriers.

## Each restaurant on its own phone

In Admin → Server, "Restaurants taking orders on the server" has a **Create login** button per restaurant. It makes a server account with role `restaurant` whose providerId is that restaurant's id, and shows the password once. On the restaurant's phone: Restaurant app → Settings → Live server → enter the server address, that email and password. The app then becomes that restaurant (its menu, orders, offers).

Limits: only restaurants in the built-in list can be created; catering and chef features still belong to the first restaurant; one restaurant per device.

## Shared registers, stock and books

When the apps are linked to the server, the governance registers, ingredient stock, recipes, expenses, tax settings and filings are kept on the server (`GET/POST /admin/shared`), so every admin sees the same copy and it survives a browser reset. Each save carries a revision: if two admins save at the same moment, the later save is refused, that admin's screen reloads the server copy, and a notice asks them to check their last change. Every save is recorded in the server audit log with who made it.

Without the server, these records stay in the browser, as before. The first admin to link a server with an empty copy uploads their local records; any later admin who links takes the server copy instead of their own.

Honest limits: the app checks the rules (role, valid status, reason, different person) before saving, and the server stores the result and refuses malformed or oversized data. The server does not re-run each register rule itself, so a person with the admin token and technical skill could save a set that skips them. Stock deducts in the admin's browser when an order shows as delivered, so it needs an admin session open.

## Two-step sign-in for admins (authenticator app)

Any admin can turn it on from Admin, Live server, "Two-step sign-in": the page shows a setup key to type into Google Authenticator, Microsoft Authenticator, Authy or similar, asks for the first 6-digit code, then shows 8 single-use recovery codes once. After that, signing in asks for the password and then a code. Codes are standard 30-second codes (RFC 6238). A code cannot be used twice, and 5 wrong codes lock that account for 10 minutes.

- `FV_REQUIRE_2FA=1` makes it compulsory: an admin without it can only set it up, and nobody can turn it off.
- A different Super admin can reset a colleague who lost their phone (Live server, "Other admins", with a written reason). You cannot reset your own. Resets, recovery-code use, lockouts and sign-ins are in the audit log.
- The console also signs an admin out after 15 minutes of no activity, with a warning at 14 minutes.

Honest limits: there is no QR code, so the key is typed in by hand. Two-step protects the server account only. The browser's own "Admin" demo switch and demo accounts do not use it, so do not rely on it for a public deployment of the demo build. If the only Super admin loses both phone and recovery codes, the server owner must edit the data file to clear it. Use HTTPS so the password and codes are not sent in clear.

## What works with no server at all (checked in the browser tests)
Everything below runs from the single HTML file and saves in that browser only. Nothing is shared between devices or people.
| Area | Works without a server | Needs the server to be shared or real |
|---|---|---|
| Customer app | Browse, cart, promo codes (checked again at checkout), orders, tracking | Orders reaching a restaurant on another device, per-person promo limits across devices |
| Restaurant app | Own profile, menu, hours, team, **shift plan**, offers, orders on this device | Orders from customers' own phones |
| New restaurants | Approved in Admin, appear to customers once open with one dish on | The same list on every device |
| Admin console | Simple and Advanced views, registers, stock, **reorder and receive**, recipes, expenses, profit and tax, Lab (trends, menu, customers), data checks | A shared copy for several admins, 2FA, real sign-in |
| Money | Records and reports only | Real payments (Paystack keys), payouts |
The sleeping free hosts wipe their disk on restart, so use them for demos only. Use your own computer with a Cloudflare Tunnel, or an always-free cloud VM, for a pilot (see above). Free-tier limits change often, so check the provider's page on the day.
