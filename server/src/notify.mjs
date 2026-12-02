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

export function notifierFromEnv(env = process.env) {
  if (env.BREVO_API_KEY) return emailNotifier({ provider: 'brevo', key: env.BREVO_API_KEY, from: env.FV_ALERT_FROM });
  if (env.RESEND_API_KEY) return emailNotifier({ provider: 'resend', key: env.RESEND_API_KEY, from: env.FV_ALERT_FROM });
  return noopNotifier();
}
