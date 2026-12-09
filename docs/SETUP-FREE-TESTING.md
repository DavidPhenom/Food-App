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

> **Payments safety.** The server refuses to start without a Paystack key unless you type `1` into `FV_ALLOW_MOCK_PAYMENTS` (fake instant payments, demo only). Never leave that on for real people.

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
## Step 8. Automatic copies of the database in other places (15 min)
The server already takes a backup on a schedule (Admin → Backups). With this step every backup is also **encrypted** and sent to **GitHub** and **Google Drive**, and a script on **your computer** keeps the newest one locally. GitHub and Google only ever hold scrambled files; only your `FV_BACKUP_KEY` opens them.

**Always:** Render already created `FV_BACKUP_KEY` and `FV_BACKUP_PULL_TOKEN`. Open Render → Environment, copy `FV_BACKUP_KEY` into your password manager. **If you lose it, the copies cannot be opened by anyone.**

**GitHub (5 min).** Create a **private** repository (tick *Add a README file*). Settings → Developer settings → Fine-grained personal access tokens → *Generate*: repository access = **only that repository**, permission **Contents: Read and write**. In Render set `GITHUB_BACKUP_REPO` = `yourname/that-repo` and `GITHUB_BACKUP_TOKEN` = the token. Old copies are removed automatically (keeps the newest 30 by default).

**Google Drive (10 min).** console.cloud.google.com → new project → *APIs & Services* → enable **Google Drive API** → *OAuth consent screen*: External, add your own email, then click **Publish app** (otherwise Google expires the key after 7 days) → *Credentials* → *Create OAuth client ID* → Web application → add redirect `https://developers.google.com/oauthplayground`. Open developers.google.com/oauthplayground → gear → *Use your own OAuth credentials* → paste ID and secret → in Step 1 enter the scope `https://www.googleapis.com/auth/drive.file` → Authorize → *Exchange authorization code* → copy the **Refresh token**. In Render set `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`. The server makes its own folder called *FoodVerse backups* in your Drive.

**Your computer (3 min).** Install Node 18+. Download `server/tools/pull-backups.mjs`. Run `node pull-backups.mjs https://<your-api>.onrender.com <FV_BACKUP_PULL_TOKEN> C:\FoodVerseBackups`. Schedule it hourly (Windows Task Scheduler, or cron `0 * * * *`). It only ever downloads encrypted files.

**Check:** Admin → Backups shows which places are on and whether the last copy worked. Press **Take a backup now** once to test. Outside services → Check now shows the same.

**To restore** (new database, new provider, or a disaster): get any `.fvb` file from GitHub, Drive or your computer, then
`FV_BACKUP_KEY=<key> node server/dist/server.mjs restore-backup file.fvb postgresql://<new database address>`
It writes the data into the new empty database and checks it by reading it back.

## Updating the live copy
See `UPDATING.md`.

## Keeping the database awake (automatic, nothing to set up)
Neon puts the free database to sleep after 5 quiet minutes; the first request then takes about a second longer. The server prevents this **while people are using the app**: every 4 minutes it sends one tiny demo query on its own connection into its own table (`fv_keepalive`). It never reads or writes your real data, deletes its own demo rows after 15 minutes, never runs during the automated tests, and a failed ping is ignored. Admin → Outside services shows the pings today.
Why not 24 hours a day? Neon Free allows **100 compute-hours a month**, and an always-awake database would use them up in about 17 days, after which Neon suspends it until the next month ([Neon limits](https://neon.com/faqs/free-plan-limits-and-quotas)). So the defaults are: ping only if someone used the app in the last 60 minutes, and at most 10 warm hours a day (about 75 of your 100 hours). Settings `FV_DB_KEEPALIVE_*` in `server/.env.example` change this; `FV_DB_KEEPALIVE_MIN=0` turns it off.
The Render server itself is kept awake by the free pinger in Step 5b (a different thing from the database).

## Changing database provider later (no rebuild)
The app only uses ordinary Postgres, so it works on Neon, Supabase, Render, AWS, a VPS, anywhere. To move: create the new database, stop the server, run
`node server/dist/server.mjs copy-db "<old address>" "<new address>"`
(it also works from/to `file:<folder>`). It copies everything, reads it back from the new place, compares every collection, and fails loudly if anything differs. Then change `DATABASE_URL` and start the server. Your old database is never changed.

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

### Evidence files and backups
Admin case evidence is stored on the server (Neon free tier is small, so `FV_FILES_MAX_MB` defaults to 150; lower it on Neon Free). Off-site backups copy **every** file, one by one, each encrypted (`fvfile-<id>.fvf`), and the main backup lists each file with its fingerprint. Nothing is left out for size: a busy run sends a batch (`FV_BACKUP_FILES_BATCH`, 40) and the rest follow within minutes. Admin → Backups shows how many are still waiting and any failure. To restore: `restore-backup file.fvb <db> --files <folder of fvfile-*.fvf>`; it refuses if a file named in the backup is missing or damaged. The pull script on your computer saves the files into a `files/` folder automatically.

### Accounts, passwords and partner approval
- Set `FV_APP_URL` on Render to your Cloudflare Pages address, and a mail key (`BREVO_API_KEY` or `RESEND_API_KEY`, with `FV_ALERT_FROM`). Without them, "forgot password" and the approval email cannot carry a link, and the server says so.
- Set `FV_TRUST_PROXY=1` on Render.
- In `public/config.js` set `api` to your Render address. Set `production: true` once real people use it: demo accounts, sample sign-in buttons and the sample phone-code step disappear.
- Sign-up, login, forgot / reset / change password and partner applications then go to the server by themselves. Nobody types a server address.
- Partner applications are saved on the server and every admin sees them. Approving creates the login and emails a link to choose a password. Applicant documents (ID, CAC and the rest) and a selfie holding a one-time code are uploaded to the server and shown in the admin's application drawer; approval is blocked until the admin has opened every file (recorded). The bank account name is looked up by the server through Paystack and compared with the applicant's name on the server; a mismatch needs a written reason. Matching the selfie to the ID is done by the admin's eyes; automatic face matching and BVN/NIN checks need a paid verification provider and are not included. In test mode the bank answer is labelled SIMULATED.

### Staff sign-in
Staff sign in at `<your-app-address>/admin` (the login screen also has a small "Staff sign in" link): email, password, then the authenticator code. There are no demo staff accounts when `production: true`.

### Email (Resend or Brevo)
1. Resend: resend.com → Domains → add your domain and add the DNS records it shows (SPF, DKIM) → wait for *Verified* → API Keys → create a key. On Render set `RESEND_API_KEY=re_...` and `FV_ALERT_FROM="FoodVerse <no-reply@yourdomain>"` (the address must be on the verified domain). Without a domain Resend only sends to your own address.
2. More accounts: add `RESEND_API_KEY_2`, `_3`, `BREVO_API_KEY`, `_2`, `_3` and `FV_ALERT_FROM_2` and so on. They are tried in order; a failing account rests one hour.
3. Set `FV_APP_URL` to the app address. Admin → Outside services → mail check sends a test email.

### Running on more than one free hosting account (no downtime when one runs out)
Render's free hours are per account. You can run the same server on two or three Render accounts, all pointing at the **same Neon database**. Only one answers at a time; the others say "standing by" until the active one stops or runs out, then the next request moves to the next copy, which first loads everything the old one saved.

1. On every Render account create the same service. Use the **same** `DATABASE_URL`, `FV_SECRET`, `FV_ADMIN_*`, `PAYSTACK_*`, `FV_CORS`, `FV_APP_URL`. Same `FV_SECRET` matters: sign-in tokens then work on every copy. Give each a different `FV_INSTANCE` name (for example `render-a`, `render-b`).
2. In `public/config.js` list them: `api: 'https://a.onrender.com, https://b.onrender.com'`. The app tries the first, and if it says "standing by" or does not answer, moves to the next by itself and remembers the one that works. Nobody types anything.
3. Put an uptime pinger on **each** copy's `/health` (it answers on both and shows `active: true/false`).
4. Safety: the database holds a lease (the database's own clock decides). A copy asked to serve without the lease answers 503 and writes nothing. Every save is also version-checked, so two copies can never both write. If the active copy is stopped normally it hands the lease over at once; if it dies, the next copy takes over after `FV_LEASE_SEC` (default 120 s). Set `FV_FAILOVER=0` to switch this off.
5. Money actions are never sent twice: if a copy might have received one and then went silent, the app does not repeat it on another copy; it switches, and the person taps again.

**Two Neon accounts (automatic mirror).** Set `DATABASE_URL` (Neon account A) and `DATABASE_URL_2` (Neon account B). The server keeps B up to date in the background every `FV_MIRROR_SEC` (600) seconds, only when something changed. If A runs out of hours or stops answering, the server writes everything it holds to B, switches to it and carries on; a restarted or standby copy always picks the newer of the two, never the stale one. Admin health shows which is primary. Limits, honestly: a change made in the last few minutes before a hard crash of the whole server process can be lost (backups cover the rest), and the old database must be refreshed by the mirror before it becomes the spare again. The old note below still applies to *sharing one live database across two Neon accounts*, which is not possible.

**Neon, one database shared by two accounts is not possible.** Each Neon account is its own database, so two Neon accounts hold two separate copies of the data, and they cannot both be live (that would split balances). What helps instead: (a) the server no longer writes to Neon when nothing changed, and the lease is renewed only by real requests, so an idle server lets Neon sleep; (b) one Neon project has 100 CU-hours a month, which is enough for light testing; (c) if it does run out, move to the second Neon account on purpose: restore the latest encrypted backup (or `copy-db`) into it, change `DATABASE_URL` on every Render copy, restart. That is a planned switch, not automatic, because an automatic one could lose or split recent money records.


### Selfie liveness and face match (Didit)
1. Sign up at business.didit.me (the free monthly credit may need a company email; sandbox keys are free but always answer "Approved", so they only prove the wiring). Console → Developers → API keys.
2. On Render set `DIDIT_API_KEY`. Extra keys `DIDIT_API_KEY_2`, `_3` are used one after another if the first is out of credit, refused or rate-limited (it then rests an hour). Optional `FV_FACE_THRESHOLD` (default 50).
3. When an applicant's selfie and ID are both on the server, the server runs passive liveness and (if the ID is a picture, not a PDF) a selfie-to-ID face match. The admin sees both scores in the application. A declined result needs a written reason to approve. Without a key nothing runs and the admin compares by eye.
4. Please read Didit's terms before you rely on several free accounts: opening extra accounts only to get around a free-credit limit may break them. The chain is meant for real accounts you pay for or are entitled to. Faces are personal data: tell applicants their photo goes to a verification provider (Nigeria's NDPR).
5. Test mode: `FV_ALLOW_MOCK_PAYMENTS` does not fake faces. With no key the result is "not run", never a fake pass.

### Text-message codes (Termii)
Sign up at termii.com, create an API key and a sender ID (Nigerian sender IDs need approval), and ask Termii to activate the **DND route** (the default "generic" route does not reach numbers on Do-Not-Disturb). On Render set `TERMII_API_KEY`, `TERMII_SENDER`, optional `TERMII_CHANNEL` (default `dnd`) and `TERMII_API_KEY_2`, `_3` as backups. Codes are 6 digits, kept only as a hash, valid 10 minutes, five tries, rate limited per number and per address. Without a key the applicant is told texts are not available and the admin sees "phone NOT proved". For tests only, `FV_ALLOW_MOCK_SMS=1` returns the code in the reply.

### BVN and NIN checks (Dojah)
Sign up at dojah.io, create an app, and set `DOJAH_APP_ID` and `DOJAH_SECRET` (`_2`, `_3` for more accounts). BVN is checked with Dojah's validate call (does this BVN belong to these names); NIN with the lookup call and the server compares the names. The number is never stored, only its last 4 digits and the result. Dojah no longer sells BVN Basic/Advance to new direct customers, so validate is used. Calls are paid from your Dojah wallet.

### Phone push in the store apps
See `docs/STORE-APPS.md` (`FCM_SERVICE_ACCOUNT`). Several app addresses in `FV_CORS` are separated by commas.

### Checking the setup and attacking your own server
- `node scripts/live-check.mjs https://api admin@x.com 'password' --mail you@x.com` reports which outside services are set and answering, and sends one real test email.
- `node scripts/selfscan.mjs https://api` runs 20 safe outsider checks (sign-in required everywhere, headers, injection text, oversized bodies, CORS, rate limit). `.github/workflows/security-scan.yml` runs it and OWASP ZAP every week against `FV_STAGING_URL`.
- This is not an independent penetration test. Before holding real money, hire one (a Nigerian or international firm; give them a staging copy and `docs/SECURITY.md`) and fix what they find.

### Measuring how good the face check is on your own applicants
Didit's accuracy on Nigerian IDs and phone cameras cannot be known in advance. For the first 50 applicants approve by eye as usual and note where the score disagreed with you (Admin shows both). If good people are declined, lower `FV_FACE_THRESHOLD`; if you see bad ones pass, raise it. A decline never blocks anyone: it asks for a written reason.

### Going to paid hosting
Use `render.paid.yaml` (always-on server) and a paid Postgres with point-in-time backups before holding real customer money; switch Paystack to live keys; keep `DATABASE_URL_2` as the spare.

### The Service accounts page (super admin only)
Admin console → Platform → **Service accounts**. For email (Resend, Brevo), text messages (Termii), BVN/NIN (Dojah), face check (Didit), phone push (Firebase), extra server copies (Render) and extra websites (Cloudflare Pages):
- **Add an account:** paste the key, then choose *Switch on right away* (automatic) or *Save only* (you switch it on later with its switch). Up to 10 per service; the next one takes over when one fails or runs out.
- **Switch any account, or a whole service, on or off.** When testing is over, turn a service off and nothing in it is used, including keys set in Render's settings. Turn it back on any time.
- Keys are locked (AES-256-GCM, key derived from `FV_SECRET`) and never shown again, only the last 4 characters. Every change is in the audit log. Changing `FV_SECRET` makes saved keys unreadable, so paste them again.
- *Server copies* are served to the apps at `/public/servers`; they learn new addresses by themselves. *Websites* are added to the allowed list instantly (no redeploy).
- **What it cannot do:** Neon, Render and Cloudflare are the machines the server itself runs on. The page shows the database status and a switch for the mirror and automatic switch-over, but a second Neon account's address (`DATABASE_URL_2`) and creating a new Render or Cloudflare account must still be done on those sites, because the app cannot change the database it is running on or create hosting for itself.
