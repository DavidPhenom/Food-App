# Updating the live app without breaking it

1. Work on a branch, never on `main`. Push it. GitHub runs `checks` (builds the app and the server and runs every server test). Merge only when it is green.
2. Merging to `main` deploys by itself: Render rebuilds the server (`render.yaml`), Cloudflare Pages rebuilds the app from `deploy-site/`.
3. The app is a PWA: people get the new version the next time they open it (the old one keeps working until then). The server's `/health` shows `version` so you can confirm what is running.
4. Data is never touched by an update: it lives in Postgres. Take **Backups → Take a backup now** before a big change.
5. Two Render copies: update one, wait until `/health` shows the new version and `active`, then the other. Requests move to the other copy while one restarts.
6. If something is wrong: Render → Deploys → Rollback (server) and Cloudflare Pages → Deployments → Rollback (app). No data restore is needed.
7. Config is in environment variables only, never in code. `server/.env.example` lists every one.

To rebuild locally exactly like CI: `bash scripts/full-build.sh`.
