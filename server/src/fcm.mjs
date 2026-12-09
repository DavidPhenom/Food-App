/* Push to the phone apps from the stores (Android and iOS through Firebase Cloud Messaging, HTTP v1).
   Needs FCM_SERVICE_ACCOUNT = the service-account JSON from Firebase (Project settings -> Service accounts), pasted as one line. Web push keeps using VAPID. */
import crypto from 'node:crypto';
const b64u = b => Buffer.from(b).toString('base64url');
export function fcmFromEnv(env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now()) {
  let sa; try { sa = env.FCM_SERVICE_ACCOUNT ? JSON.parse(env.FCM_SERVICE_ACCOUNT) : null; } catch { console.error('FCM_SERVICE_ACCOUNT is not valid JSON; native push is off.'); return null; }
  if (!sa || !sa.private_key || !sa.client_email || !sa.project_id) return null; let tok = null, exp = 0;
  async function token() { if (tok && exp > now() + 60e3) return tok; const iat = Math.floor(now() / 1000);
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), claim = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
    const sig = crypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(sa.private_key).toString('base64url');
    const r = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error('Firebase did not give a token.'); tok = j.access_token; exp = now() + (j.expires_in || 3600) * 1000; return tok; }
  return { name: 'fcm', project: sa.project_id,
    async send(deviceToken, p) { try { const r = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token: deviceToken, notification: { title: String(p.title).slice(0, 80), body: String(p.body).slice(0, 300) }, data: { url: String(p.url || '/') }, android: { priority: 'HIGH' } } }) });
      if (r.ok) return { ok: true }; const j = await r.json().catch(() => ({})); const code = ((j.error || {}).details || []).map(x => x.errorCode).join(' ') + ' ' + (j.error || {}).status; return { ok: false, gone: r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(code) }; } catch (e) { return { ok: false }; } } };
}
