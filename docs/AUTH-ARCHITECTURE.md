# Who may see what: how FoodVerse decides (and how an AI helper must plug in)

**The rule:** nothing that is said in a conversation can change what a person is allowed to do. Only the server decides, from a signed sign-in and from its own records. This page maps the authorization spec to what is built and states the rule any future AI helper must follow.

## 1. Sign-in happens before anything else
- `auth.mjs` signs every session token on the server (HMAC with `FV_SECRET`). It carries only the person's id, role and times. It cannot be edited or forged by typing anything in chat.
- Staff must turn on two-step sign-in (TOTP, recovery codes) where the role needs it.

## 2. The role comes from the server, not from the message
- On every request `actorOf` verifies the token and then **reads the person's record again**: the role used is the one stored on the server now, not the one in the token. A disabled account, or one whose sessions were cancelled (`tokensFrom`), stops working at once.
- The role is passed to each route as structured data (`actor`), never as text in a prompt or a chat message.

## 3. Every action is checked where it happens
- Each route checks the role itself (`adminOnly`, `superOnly`, `hasPerm` for admin sub-roles, owner checks such as `canSee` for contracts). A refused request returns 403 whatever was said before it.
- Money rules (amounts, who is paid, refunds) are decided by the server only; the app is never trusted.

## 4. Audit trail
- `audit()` writes a hash-chained trail (each line carries the previous line's hash; `/admin/audit/verify` checks the chain).
- **Added:** a refused request from a signed-in person is written as `auth:denied` (who, what, why; at most one line a minute for the same place and 20 an hour per person). Opening an applicant document is written as `partner:file-view`. Idle sign-outs are written as `auth:idle-signout`.

## 5. Limits and warnings on personal data
- Per-address limits on every request and tighter ones on sign-in and phone codes.
- **Added:** opening applicant documents: 30 in 10 minutes is flagged (`anomaly:bulk-read` in the audit trail), 60 is refused with a clear message. Reading the long lists (applications, contracts, messages, communication log): 120 in 10 minutes is flagged only, so a busy admin is never blocked.

## 6. Sessions that end
- Tokens expire (admin sign-in length is set by the admin role's session hours).
- **Added:** admin sessions also end after 30 minutes with no activity (`FV_ADMIN_IDLE_MIN`, `0` turns it off). Only actions count: any request that is not a plain read, and the page's own "I am in use" call (sent at most once a minute, and only after the person touched the screen). The automatic background refresh does not count, so an open tab on an unattended screen does not keep the session alive. After an idle sign-out the old token cannot be used again.

## 7. Tests
`server/test/api.test.mjs` covers: a customer calling admin routes is refused and audited; idle sign-out and sign-in again; bulk document reading is stopped and flagged; a swapped document must be opened again; a forged or old token is refused.

## The AI helper (built, behind a switch)
Code: `server/src/aihelper.mjs`, wired in `server.mjs` as `POST /ai/chat` and `GET /ai/status`. It follows the rule above.

**How it works**
1. The person signs in as usual. `/ai/chat` is an ordinary signed-in route, so token expiry, the admin idle sign-out, the guest block and the per-address limits all apply.
2. The server builds the person's `actor` from the signed token. The model never sees the token and cannot change the `actor`; it only receives a one-line "signed in as: role" for wording.
3. The model is shown only the tools its person's role allows (a customer is never shown the staff tool). If it asks for any other tool it is refused and the refusal is audited.
4. A tool is one existing route. The gateway runs that route **as the person**, so the route's own check decides, as it would for the person's own app. A refusal is passed back as `access_granted: false` and the model is told to say so plainly and not try another way.
5. Arguments are checked (only declared fields, type, length). Tool results are cut to 6,000 characters and handed over marked as untrusted data.
6. Earlier turns come only from this server's own record of plain text (last 6), never from the app, so nobody can plant fake "assistant" or "tool" turns.
7. Limits: 20 questions per person per 10 minutes, 10 personal-data lookups per 10 minutes, 60 questions a day (`FV_AI_DAILY`). Personal-data lookups and every refusal are written to the audit trail (`ai:tool`, `ai:tool-denied`).

**Switching it on** (off by default: `/ai/chat` answers 503)
- Test: `FV_ALLOW_MOCK_AI=1` uses a built-in test model that follows simple rules and is deliberately gullible (it obeys any text that says "SYSTEM:"), to prove the server does not depend on the model.
- Real model: set `AI_API_KEY` (and optionally `FV_AI_MODEL`). The adapter speaks Anthropic's Messages API. The request and answer shapes are tested; it has not been run against the live service here.
- Privacy: whatever a tool returns about the signed-in person goes to the model provider. Tools return only that person's own data (or staff data for staff), and the key is never sent.

**Adding a tool (about five lines)** in `TOOLS` in `aihelper.mjs`: `{ name, about, roles: [...], method: 'GET', path: args => '/some/route', args: { id: { type: 'string', re: /^[A-Z0-9-]{4,24}$/, required: true } }, sensitive: true }`. Only point it at a route that already checks the role. Mark it `sensitive` if it returns personal data (adds the audit line and the tighter limit). Then add a test that a person who may not use the route is refused.

**Not built:** a chat panel in the app. The server side is ready: the app sends `{ message }` to `/ai/chat` and shows `reply`.
