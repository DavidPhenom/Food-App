# FoodVerse: free testing setup (about 25 minutes, no card needed)

**What stays the same for good.** Postgres is the permanent database, the Node server is the permanent API, and the app is a static PWA. Moving from this free stage to production changes only *where they run and how big the plan is* (settings, not code): Render Starter or a VPS for the server, a paid Neon plan, your own domain. Nothing gets rewritten or swapped.

**The picks and why**

| Part | Pick | Why (testing stage) |
|---|---|---|
| App (the screens) | **Cloudflare Pages** | Free, unlimited traffic, HTTPS automatic (needed for install-to-home-screen and push), fast edge servers near Lagos. Drag and drop a folder. |
| Server (the API) | **Render, Free web service**, Frankfurt | Free, no card, HTTPS automatic, one-file Blueprint. Sleeps after 15 idle minutes (first tap afterwards waits about a minute). |
| Database | **Neon Postgres, Free**, Frankfurt | Free, does not expire, 1 GB. Render's free server forgets its disk, so data must live elsewhere. (Supabase pauses after a week of quiet; Render's free database is deleted after 30 days.) |
| Payments | **Paystack, test mode** | Already built in. Flutterwave can be added later without touching the app. |

Nothing here is Africa-hosted on the free tier, so expect slower first requests from Lagos. That is fixed in production by a paid always-on server (see the end).

---
## Step 1. Put the code on GitHub (5 min)
1. Create a free GitHub account, then **New repository** named `foodverse` (private is fine).
2. Unzip `foodverse-app.zip`. On the repository page choose **Add file → Upload files**, drag in everything inside the unzipped folder (including the `server` folder), then **Commit**.
   `server/dist/server.mjs` must be included: it is the ready-to-run server.

## Step 2. Create the database on Neon (3 min)
1. Sign up at neon.com (free), **Create project**, region **Europe (Frankfurt)**.
2. On the dashboard click **Connect** and copy the **connection string** (starts `postgresql://`). Keep it for Step 3.
   FoodVerse creates its own tables on first start. Nothing else to set up.

## Step 3. Start the server on Render (7 min)
1. Sign up at render.com with GitHub. **New → Blueprint**, choose the `foodverse` repository. Render reads `render.yaml`.
2. It asks for four values:
   * `DATABASE_URL`: the Neon string from Step 2
   * `FV_ADMIN_EMAIL` and `FV_ADMIN_PASSWORD`: your admin login (pick a long password)
   * `FV_CORS`: type `https://foodverse.pages.dev` for now (you fix it in Step 5 if your address differs)
   * `PAYSTACK_SECRET_KEY`: leave blank for now
3. Click **Apply**. When it says **Live**, open `https://<your-service>.onrender.com/health`. You should see `"ok":true` and `"storage":"postgres"`.
   Copy the service address.

## Step 4. Publish the app on Cloudflare Pages (5 min)
1. Open `deploy-site/config.js`, put your Render address between the quotes: `window.FV_CONFIG = { api: 'https://foodverse-api.onrender.com' };` and save.
   (Or skip this and share the link as `https://<pages-address>/?api=https://<render-address>`; the app remembers it.)
2. Cloudflare dashboard → **Workers & Pages → Create → Pages → Upload assets**, name it `foodverse`, drag the **`deploy-site`** folder in, **Deploy**.
3. Your app is at `https://foodverse.pages.dev` (the name may get a suffix). Open it on a phone: the browser offers **Install**.

## Step 5. Tell the server the app's address (1 min)
Render → your service → **Environment** → set `FV_CORS` to the exact Pages address (no trailing slash) → **Save**. It restarts.

## Step 5b. Keep the server awake (free, 2 min, recommended)
Render's free server sleeps after 15 quiet minutes. A free pinger stops that: sign up at uptimerobot.com (or cron-job.org), add an **HTTP monitor** for `https://<render-address>/health` every **5 minutes**. One always-awake free service uses about 744 of Render's 750 free hours a month, so it fits. The app also shows "Waking the server" and waits instead of failing if it ever does sleep.

## Step 6. Sign in as admin
Open the app, go to the admin console → **Live server**. The address is already filled in. Sign in with the admin email and password from Step 3.

## Step 6b. Prove the setup (1 click)
Admin console → **Outside services → Check now**. It reports, from the live server itself: the database (Postgres or a local file, and how many milliseconds it took to answer), whether Paystack accepted the key (test or live), the webhook address to paste into Paystack, whether phone-push keys exist, and which app address the server allows. Anything not green tells you what to fix. Run it again after every change.

## Step 7. Payments with Paystack test mode (optional, 5 min)
1. Paystack dashboard → **Settings → API Keys & Webhooks**, make sure **Test mode** is on. Copy the **test secret key** (`sk_test_…`).
2. Same page, **Test Webhook URL**: `https://<render-address>/webhooks/paystack`
3. Render → Environment → `PAYSTACK_SECRET_KEY` = the test key → Save.
4. Pay with Paystack's published test cards only. Never use a live key in this stage.

---
## Known limits of the free stage
* Without the pinger in Step 5b, the first request after 15 idle minutes takes about a minute (Render wakes). Neon also sleeps after 5 idle minutes and wakes in about a second; the server reconnects by itself.
* Render free allows about 750 server hours a month and limited outgoing data; fine for testing, not for customers.
* Frankfurt is far from Lagos: expect a slower feel than production will have.
* Phone push, live card payments and the store apps are not proven in this setup. They need a real domain, live keys and a paid always-on server.
* Do not put real customer money, documents or health data here.

## Going to production later
1. Move the server to a paid always-on plan (Render Starter, or a small VPS) in the nearest region; keep Postgres on a paid plan with backups.
2. Buy a domain, put the app on it (Cloudflare Pages custom domain), put the API on `api.<domain>`, and update `FV_CORS` and `config.js`.
3. Switch to live Paystack keys after Paystack approves the business.
4. Flutterwave: add a second adapter in `server/src/providers.mjs` (same four functions as Paystack); no app change.
5. Store apps: use `capacitor.config.json`; set the real app id and replace the icons (see below).

## Replacing the logo when it is ready
Replace `public/icon.svg`, `public/icon-maskable.svg` and the PNGs `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` (same names and sizes), then rebuild (`node build.mjs`) and re-upload `deploy-site`.

## Running it on your own computer instead
`cd server && cp .env.example .env`, fill it in, `node --env-file=.env dist/server.mjs`. Without `DATABASE_URL` it keeps data in `server/data`.
