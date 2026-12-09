/* Email for urgent alerts, through a provider with a free tier. The API key lives only in the server's environment.
     BREVO_API_KEY   (Brevo, about 300 emails a day free)      or      RESEND_API_KEY (Resend, about 100 a day free)
     FV_ALERT_FROM   a sender address you have verified with that provider
   With no key set the notifier does nothing and alerts are only recorded, which is the right behaviour for development. */
import { HttpError } from './util.mjs';

export function noopNotifier() { return { name: 'none', async send() { return { sent: false, why: 'No email provider is configured.' }; } }; }

export function emailNotifier({ provider, key, from, fetchImpl = fetch }) {
  if (!key || !from) throw new Error('An email provider needs an API key and a verified sender address.');
  const post = async (url, headers, body) => { const r = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }); if (!r.ok) { const j = await r.json().catch(() => ({})); throw new HttpError(502, 'Email provider: ' + (j.message || r.status)); } return true; };
  if (provider === 'brevo') return { name: 'brevo', async send({ to, subject, text }) { await post('https://api.brevo.com/v3/smtp/email', { 'api-key': key }, { sender: { email: from, name: 'FoodVerse' }, to: [{ email: to }], subject, textContent: text }); return { sent: true }; } };
  if (provider === 'resend') return { name: 'resend', async send({ to, subject, text }) { await post('https://api.resend.com/emails', { Authorization: 'Bearer ' + key }, { from, to: [to], subject, text }); return { sent: true }; } };
  throw new Error('Unknown email provider: ' + provider);
}

/* Several mail accounts in a row. The first that works is used; one that fails (quota used up, key refused, provider down) rests for an hour and the next is tried,
   so a free-tier limit on one account does not stop password or approval emails. */
export function chainNotifier(list, { now = () => Date.now(), restMs = 3600e3 } = {}) {
  const rest = new Map();
  return { name: list.map(x => x.name).join('>'), chain: list.length,
    async send(m) {
      const errs = [];
      for (const [i, n] of list.entries()) {
        if ((rest.get(i) || 0) > now()) { errs.push(n.name + ' resting'); continue; }
        try { const r = await n.send(m); if (r && r.sent === false) { errs.push(n.name + ': ' + (r.why || 'not sent')); continue; } rest.delete(i); return { sent: true, via: n.name }; }
        catch (e) { rest.set(i, now() + restMs); errs.push(n.name + ': ' + (e && e.message || 'failed')); }
      }
      return { sent: false, why: errs.join('; ') || 'No email provider is configured.' };
    },
    status: () => list.map((n, i) => ({ name: n.name, resting: (rest.get(i) || 0) > now() })) };
}

export function notifierFromEnv(env = process.env) {
  const list = [];
  for (const [prov, base] of [['resend', 'RESEND_API_KEY'], ['brevo', 'BREVO_API_KEY']]) for (const sfx of ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10']) {
    const key = env[base + sfx]; if (!key) continue; const from = env['FV_ALERT_FROM' + sfx] || env.FV_ALERT_FROM;
    if (!from) { console.warn(`WARNING: ${base + sfx} is set but FV_ALERT_FROM${sfx} / FV_ALERT_FROM is not, so that mail account is ignored.`); continue; }
    list.push(emailNotifier({ provider: prov, key, from }));
  }
  if (!list.length) return noopNotifier();
  return list.length === 1 ? list[0] : chainNotifier(list);
}
