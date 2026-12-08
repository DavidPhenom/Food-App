#!/usr/bin/env node
/* After you set the keys, run: node scripts/live-check.mjs https://your-api admin@email 'password' [authenticator-code]
   It signs in as the admin and reports, from the real server, which outside services are set and answering. Sends one test email if you add --mail you@x.com. */
const [base0, email, password, code] = process.argv.slice(2), base = (base0 || '').replace(/\/$/, ''); if (!base || !email || !password) { console.error("usage: node scripts/live-check.mjs https://api admin@x.com 'password' [code] [--mail me@x.com]"); process.exit(2); }
const mailTo = process.argv.includes('--mail') ? process.argv[process.argv.indexOf('--mail') + 1] : '';
const j = async (m, p, b, t) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, b: await r.json().catch(() => ({})) }; };
let bad = 0; const say = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'OK   ' : 'FIX  ') + n + (x ? ' - ' + x : '')); };
let l = await j('POST', '/auth/login', { email, password }); if (l.b.mfa) l = await j('POST', '/auth/mfa', { ticket: l.b.ticket, code }); const t = l.b.token; if (!t) { console.log('Could not sign in:', l.b.error || l.s); process.exit(1); }
const h = (await j('GET', '/health')).b; say('server up, version ' + h.version, h.ok, h.active === false ? 'this copy is standing by' : ''); say('database', !!h.storage, h.storage + (h.db ? ', primary ' + h.db.primary : ''));
const o = (await j('GET', '/admin/outside', null, t)).b; if (o && o.payments) say('payments', o.payments.ok, o.payments.note);
const m = (await j('GET', '/admin/mail', null, t)).b; say('email accounts', (m.providers || m.accounts || []).length > 0, JSON.stringify((m.providers || m.accounts || []).length) + ' set'); say('SMS (Termii)', !!m.sms, m.sms ? m.sms.accounts.length + ' account(s)' : 'set TERMII_API_KEY'); say('BVN/NIN (Dojah)', !!m.identity, m.identity ? '' : 'set DOJAH_APP_ID and DOJAH_SECRET'); say('face check (Didit)', !!m.face, m.face ? '' : 'set DIDIT_API_KEY'); say('native phone push (Firebase)', !!m.nativePush, m.nativePush ? m.nativePush.devices + ' device(s) registered' : 'set FCM_SERVICE_ACCOUNT');
if (mailTo) { const r = await j('POST', '/admin/mail/test', { to: mailTo }, t); say('test email sent to ' + mailTo, r.s === 200 && r.b.sent !== false, r.b.error || ''); }
console.log(bad ? `\n${bad} item(s) to fix.` : '\nEverything checked is set.'); process.exit(bad ? 1 : 0);
