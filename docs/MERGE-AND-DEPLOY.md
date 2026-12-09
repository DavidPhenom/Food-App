# Merge the new files and put them live (plain steps)

**What "merge" means here.** Each delivery is one zip, `foodverse-app.zip`. Inside is one folder called `app`. Everything you need is in it, already built. "Merging" is only: **replace the old files in your GitHub repository with the new ones, then let the two hosts pick them up.** Your passwords and keys are never in the zip, and your data lives in Neon, so nothing of yours is overwritten.

| What | Where it lives | How it updates |
|---|---|---|
| The server (API) | Render | Automatically, when the repository changes |
| The app (screens) | Cloudflare Pages | You upload the `deploy-site` folder again (2 minutes) |
| Data, keys, admin login | Neon and Render's Environment page | Untouched by an update |

Pick **Way A** if you have never used Git commands. Pick **Way B** if you have Git on your computer.

---
## Way A. No commands (browser only, about 10 minutes)

1. Unzip `foodverse-app.zip`. You get a folder named **app**. Open it. **The files inside `app` are what go into the repository**, not the `app` folder itself. You should see `render.yaml`, `server`, `deploy-site`, `src`, `docs` side by side.
2. Open your repository on github.com. If this is the first time, make a new private repository called `foodverse` first.
3. Click **Add file → Upload files**. Drag in everything inside `app` (select all, drag). Include the `server` and `deploy-site` folders.
4. Type a short note such as `update 9 Dec` and click **Commit changes**. Files with the same name are replaced. Nothing else is touched.
5. **Render** notices the change and redeploys by itself (about 2 minutes). Open `https://<your-api>.onrender.com/health`: you should see `"ok":true`.
6. **Cloudflare Pages:** Workers & Pages → your project → **Create new deployment** (Upload assets) → drag the **`deploy-site`** folder from the unzipped files → **Deploy**.
7. Open the app on your phone, close it fully, and open it again. The first open fetches the new version; the second shows it.

If GitHub says a folder is too large for the browser upload, upload `server` and `deploy-site` in two separate batches.

## Way B. With Git (3 minutes)

Open a terminal in the folder where you keep the repository.

```
git pull
```
1. Unzip `foodverse-app.zip` to a temporary place.
2. Copy the **contents** of the unzipped `app` folder over your repository folder, and say yes to replace. (Windows: copy, paste, "Replace the files". Mac/Linux: `cp -R /path/to/unzipped/app/. .`)
3. Check what changed, then save it and send it:
```
git status
git add -A
git commit -m "update 9 Dec"
git push
```
4. Render redeploys by itself. Then upload `deploy-site` to Cloudflare Pages as in Way A, step 6.

**Merge conflict?** You only get one if you edited the same file by hand. Keep the new file: `git checkout --theirs <file>` and commit. If you have your own edits to keep, send me the file and I will merge it.

---
## Things you set once and never again
* `deploy-site/config.js` holds your Render address. The zip contains the default. **After each update, check it still has your address** (`window.FV_CONFIG = { api: 'https://<your-api>.onrender.com' };`) before uploading to Cloudflare. Easiest: keep your own copy and paste it over.
* Keys and passwords (Neon string, admin login, Paystack key, mail key) are on Render → your service → **Environment**. They are not in the zip and are not lost on update.
* The server needs `FV_APP_URL` set to your app address for fingerprint or face payment and email links.

## Check it worked (2 minutes)
1. `/health` shows `"ok":true` and `"storage":"postgres"`.
2. Admin console → **Outside services → Check now** shows green.
3. In the app, open Settings → **Quick tour**. If it opens, you have the newest app.

## If something goes wrong
* **Render:** your service → **Events** → the last good deploy → **Rollback**.
* **Cloudflare Pages:** your project → **Deployments** → pick the last good one → **Rollback**.
* **GitHub:** every upload is saved. Open the commit and click **Revert**.
* A phone still showing the old screens: close the app fully and open it twice.

## First time only (no repository yet)
Follow `SETUP-FREE-TESTING.md` from Step 1. It uses the same zip and the same folders.
