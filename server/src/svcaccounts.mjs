/* Service accounts the super admin manages from the app: paste a key, switch it on or off, remove it, no redeploy.
   Secrets are encrypted at rest (AES-256-GCM, key derived from FV_SECRET) and never sent back to any browser: only a masked tail is shown.
   Each service's chain is rebuilt from the environment keys plus the saved accounts. */
import crypto from 'node:crypto';
const SLOTS = ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10'];
export const SERVICES = {
  resend: { group: 'mail', label: 'Resend', what: 'Email', fields: [{ k: 'key', label: 'API key', secret: true, ph: 're_...' }, { k: 'from', label: 'From address', ph: 'FoodVerse <no-reply@yourdomain.com>' }], help: 'resend.com → API Keys. The from address must be on a domain you verified in Resend.' },
  brevo: { group: 'mail', label: 'Brevo', what: 'Email', fields: [{ k: 'key', label: 'API key', secret: true, ph: 'xkeysib-...' }, { k: 'from', label: 'From address', ph: 'no-reply@yourdomain.com' }], help: 'brevo.com → SMTP & API → API keys. The sender must be verified in Brevo.' },
  termii: { group: 'sms', label: 'Termii', what: 'Text-message codes', fields: [{ k: 'key', label: 'API key', secret: true }, { k: 'sender', label: 'Sender ID', ph: 'FoodVerse' }], help: 'termii.com → API. Ask Termii to switch on the DND route for codes.' },
  dojah: { group: 'identity', label: 'Dojah', what: 'BVN / NIN checks', fields: [{ k: 'appId', label: 'App ID' }, { k: 'secret', label: 'Secret key', secret: true }], help: 'dojah.io → your app → keys.' },
  didit: { group: 'face', label: 'Didit', what: 'Selfie liveness and face match', fields: [{ k: 'key', label: 'API key', secret: true }], help: 'business.didit.me → Developers → API keys.' },
  fcm: { group: 'push', label: 'Firebase', what: 'Push to the phone apps', fields: [{ k: 'json', label: 'Service-account JSON', secret: true, area: true, ph: '{"type":"service_account", ...}' }], help: 'Firebase → Project settings → Service accounts → Generate new private key. Paste the whole file.', single: true },
  server: { group: 'servers', label: 'Server copy', what: 'Render (or any host) address the apps may use', fields: [{ k: 'url', label: 'Address', ph: 'https://foodverse-api-2.onrender.com' }], help: 'Every copy must use the same FV_SECRET and database. The apps learn the new address by themselves.', plain: true },
  site: { group: 'sites', label: 'Website address', what: 'Cloudflare Pages (or any site) allowed to call the server', fields: [{ k: 'url', label: 'Address', ph: 'https://foodverse.pages.dev' }], help: 'Adds the address to the allowed websites, with no redeploy.', plain: true },
};
export const GROUPS = { mail: 'Email', sms: 'Text-message codes', identity: 'BVN / NIN', face: 'Face check', push: 'Phone push', servers: 'Server copies', sites: 'Websites' };
const key = secret => crypto.createHash('sha256').update('svc-accounts|' + secret).digest();
export const seal = (secret, text) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(secret), iv), ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.'); };
export const unseal = (secret, blob) => { const [iv, tag, ct] = String(blob).split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', key(secret), iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); };
export const mask = v => { const t = String(v || ''); return t.length <= 8 ? '••••' : '••••' + t.slice(-4); };
export function validate(service, f) {
  const def = SERVICES[service]; if (!def) return 'Unknown service.'; const out = {};
  for (const fd of def.fields) { const v = String((f || {})[fd.k] || '').trim(); if (!v) return fd.label + ' is required.'; if (v.length > 6000) return fd.label + ' is too long.'; out[fd.k] = v; }
  if (service === 'resend' || service === 'brevo') { if (out.key.length < 12) return 'That API key looks too short.'; if (!/@/.test(out.from)) return 'The from address must contain an @.'; }
  if (service === 'fcm') { try { const j = JSON.parse(out.json); if (!j.private_key || !j.client_email || !j.project_id) return 'That is not a Firebase service-account file.'; out.json = JSON.stringify(j); } catch { return 'That is not valid JSON.'; } }
  if (service === 'server' || service === 'site') { try { const u = new URL(out.url); if (!/^https?:$/.test(u.protocol)) throw 0; if (service === 'server' && u.protocol !== 'https:' && !/^(localhost|127\.)/.test(u.hostname)) return 'A server address must start with https://'; out.url = u.origin; } catch { return 'Enter a full address, like https://example.com'; } }
  return out;
}
/* env as the factories read it: the real environment first, then the saved accounts fill the next free slots. A group switched off loses everything, environment keys included. */
export function synthEnv(env, accounts, off, secret) {
  const e = { ...env }, byGroup = {};
  for (const a of accounts) { if (!a.enabled) continue; const def = SERVICES[a.service]; if (!def) continue; (byGroup[def.group] = byGroup[def.group] || []).push(a); }
  const val = (a, k) => (a.sec && a.sec[k] ? unseal(secret, a.sec[k]) : (a.f || {})[k]);
  const put = base => { for (const x of SLOTS.slice(1)) { if (!e[base + x]) return base + x; } return null; };
  const clear = names => { for (const n of names) for (const x of SLOTS) delete e[n + x]; };
  if (off.mail) clear(['RESEND_API_KEY', 'BREVO_API_KEY', 'FV_ALERT_FROM']); if (off.sms) clear(['TERMII_API_KEY', 'TERMII_SENDER']); if (off.identity) clear(['DOJAH_APP_ID', 'DOJAH_SECRET']); if (off.face) clear(['DIDIT_API_KEY']); if (off.push) delete e.FCM_SERVICE_ACCOUNT;
  if (!off.mail) for (const a of byGroup.mail || []) { const base = a.service === 'resend' ? 'RESEND_API_KEY' : 'BREVO_API_KEY'; const slot = put(base); if (!slot) continue; const sfx = slot.slice(base.length); e[slot] = val(a, 'key'); e['FV_ALERT_FROM' + sfx] = val(a, 'from'); }
  if (!off.sms) for (const a of byGroup.sms || []) { const slot = put('TERMII_API_KEY'); if (!slot) continue; const sfx = slot.slice('TERMII_API_KEY'.length); e[slot] = val(a, 'key'); e['TERMII_SENDER' + sfx] = val(a, 'sender'); }
  if (!off.identity) for (const a of byGroup.identity || []) { const slot = put('DOJAH_APP_ID'); if (!slot) continue; const sfx = slot.slice('DOJAH_APP_ID'.length); e[slot] = val(a, 'appId'); e['DOJAH_SECRET' + sfx] = val(a, 'secret'); }
  if (!off.face) for (const a of byGroup.face || []) { const slot = put('DIDIT_API_KEY'); if (slot) e[slot] = val(a, 'key'); }
  if (!off.push && !e.FCM_SERVICE_ACCOUNT && (byGroup.push || [])[0]) e.FCM_SERVICE_ACCOUNT = val(byGroup.push[0], 'json');
  return e;
}
