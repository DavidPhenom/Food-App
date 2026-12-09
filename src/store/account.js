import { S, set, pw as pwHash } from './core';
import { A } from './actions';
import { rawReq, req, tokenOf, srvOn, SV, setSV, svSave, extraSync } from './server';
import { configuredApi, learnServers } from '../core/config';

/* One account, made on the server. When this build has a server address (config.js), sign-up, sign-in, forgot / reset / change password and
   partner applications go to the server first; the phone keeps only a copy of what it needs to show screens. The person never types a server address.
   With no server address (preview), everything below returns { off: true } and the old on-device behaviour runs. */
const base = () => configuredApi() || '';
const on = () => !!base();
const say = e => (e && e.message) || 'Something went wrong. Try again.';
const net = e => /Cannot reach|Failed to fetch|NetworkError|Load failed/i.test(say(e));
const lc = x => String(x || '').trim().toLowerCase();

/* make sure the phone knows this server account, with the same password, so the screens that read local accounts work */
function mirror(user, password) {
  const email = lc(user.email), role = user.role, pid = user.providerId || '';
  set(s => { const has = s.accounts.find(a => a.email === email); const rec = { email, role, name: user.name, pw: pwHash(password), pwSet: true, server: true,
      ...(role === 'restaurant' && pid ? { rid: pid } : {}), ...((role === 'chef' || role === 'caterer') && pid ? { cid: pid } : {}) };
    return { ...s, accounts: has ? s.accounts.map(a => (a.email === email ? { ...a, ...rec, setup: undefined } : a)) : [...s.accounts, rec] }; });
}

export function install_account() {
  A.acct = {
    on, base,
    setToken: t => set(s => ({ ...s, ui: { ...s.ui, emailToken: t || undefined } })),
    /* create the account on the server, sign in, then let the phone set up its own screens */
    async signUp({ name, email, password, phone, extra }) {
      if (!on()) return { off: true };
      try { await rawReq(base(), 'POST', '/auth/register', { name, email: lc(email), password }, null); } catch (e) { return { error: /already has an account/i.test(say(e)) ? 'An account with this email already exists. Log in instead.' : say(e) }; }
      const r = await A.srv.connect(base(), lc(email), password); if (r.error) return r;
      const l = A.signup({ name, email, password, phone, extra }); if (l.error) { mirror({ email, role: 'customer', name }, password); return A.login(email, password); } return l;
    },
    /* sign in with whatever the server says the account is; returns { ok, role } | { error } | { off } | { crew } */
    async signIn(email, password, code) {
      if (!on()) return { off: true };
      let j; try { j = await rawReq(base(), 'POST', '/auth/login', { email: lc(email), password }, null); } catch (e) { return net(e) ? { error: 'We could not reach FoodVerse. Check your connection and try again.' } : (/not exist|incorrect/i.test(say(e)) ? { error: 'The email or password is not right.' } : { error: say(e) }); }
      if (j.mfa) return { error: 'Staff sign in on the staff page: add /admin to the address.' };
      const u = j.user; if (!u) return { error: 'Sign-in failed. Try again.' };
      if (u.role === 'admin') return { error: 'Staff sign in on the staff page: add /admin to the address.' };
      if (u.role === 'crew') return { crew: true };
      const k = await A.srv.connect(base(), lc(email), password); if (k.error) return k;
      mirror(u, password); const r = A.login(email, password, code); return r.error ? r : { ok: true, role: u.role };
    },
    async forgot(email) { if (!on()) return { off: true }; try { await rawReq(base(), 'POST', '/auth/forgot', { email: lc(email) }, null); return { ok: true }; } catch (e) { return { error: say(e) }; } },
    async reset(token, password) { if (!on()) return { off: true }; try { const j = await rawReq(base(), 'POST', '/auth/reset', { token, password }, null); return { ok: true, email: j.email }; } catch (e) { return { error: say(e) }; } },
    async changePassword(current, password) {
      if (!on() || !srvOn()) return { off: true }; const role = S.session && S.session.role, t = tokenOf(role); if (!t) return { off: true };
      try { const j = await rawReq(base(), 'POST', '/auth/change-password', { current, password }, t); const user = S.accounts.find(a => a.email === S.session.email); if (user) mirror(user, password); if (SV && j.token) { setSV({ ...SV, tokens: { ...SV.tokens, [role]: j.token } }); svSave(SV); } return { ok: true }; } catch (e) { return { error: say(e) }; }
    },
    /* the staff sign-in page: password, then the two-step code; becomes an admin session backed by the server (never a demo account) */
    async adminSignIn(email, password, step) {
      if (!on()) return { error: 'This copy of the app is not connected to a server. Ask the owner to set the server address.' };
      let j; try {
        if (step && step.ticket) j = await rawReq(base(), 'POST', '/auth/mfa', { ticket: step.ticket, code: String(step.code || '').trim() }, null);
        else { j = await rawReq(base(), 'POST', '/auth/login', { email: lc(email), password }, null); if (j.mfa) return { mfa: true, ticket: j.ticket }; }
      } catch (e) { return net(e) ? { error: 'We could not reach the server. Check your connection and try again.' } : { error: say(e), restart: !!(step && /sign-in again/i.test(say(e))) }; }
      const u = j.user; if (!u || u.role !== 'admin') return { error: 'That account is not a staff account.' };
      mirror({ ...u, role: 'admin' }, 'x' + Math.random()); set(s => ({ ...s, accounts: s.accounts.map(a => (a.email === lc(u.email) ? { ...a, role: 'admin', adminRole: u.adminRole || 'super', name: u.name, server: true } : a)) }));
      setSV({ url: base(), tokens: { admin: j.token } }); svSave(SV); try { sessionStorage.setItem('fv.api', base()); sessionStorage.setItem('fv.tok', j.token); } catch (e) { /* the console asks again */ }
      set(s => ({ ...s, srv: { on: true, url: base(), at: Date.now(), rests: (s.srv && s.srv.rests) || ['royal'], admin: u.email }, session: { role: 'admin', email: lc(u.email) } }));
      try { await A.srv.sync(); } catch (e) { /* the console syncs again shortly */ } return { ok: true };
    },
    /* partner applications */
    async apply(app) { if (!on()) return { off: true };
      try { const j = await rawReq(base(), 'POST', '/partners/applications', { role: app.role, name: app.name, business: app.business, email: app.email, phone: app.phone, details: app.details || {}, ...(app.bank ? { bank: app.bank } : {}), ...(app.challenge ? { challenge: app.challenge } : {}), ...(app.phoneProof ? { phoneProof: app.phoneProof } : {}), ...(app.identity ? { identity: app.identity } : {}) }, null); return { ok: true, ref: j.ref }; } catch (e) { return { error: say(e) }; } },
    async challenge() { if (!on()) return null; try { return await rawReq(base(), 'GET', '/partners/challenge', undefined, null); } catch (e) { return null; } },
    async phoneSend(phone) { if (!on()) return { off: true }; try { await rawReq(base(), 'POST', '/auth/phone/send', { phone }, null); return { ok: true }; } catch (e) { return { error: say(e), unavailable: /not set up/i.test(say(e)) }; } },
    async phoneVerify(phone, code) { if (!on()) return { off: true }; try { const j = await rawReq(base(), 'POST', '/auth/phone/verify', { phone, code }, null); return { ok: true, proof: j.proof }; } catch (e) { return { error: say(e) }; } },
    async resolveBank(bank, account, name) { if (!on()) return { off: true }; try { return await rawReq(base(), 'POST', '/bank/resolve', { bank, account, name }, null); } catch (e) { return { error: say(e) }; } },
    async uploadFile(ref, email, key, d) { if (!on()) return { off: true }; try { await rawReq(base(), 'POST', `/partners/applications/${encodeURIComponent(ref)}/files`, { email: lc(email), key, name: d.name || d.n || key, url: d.data }, null); return { ok: true }; } catch (e) { return { error: say(e) }; } },
    async status(ref, email) { if (!on()) return { off: true }; try { return { ok: true, ...(await rawReq(base(), 'GET', `/partners/applications/${encodeURIComponent(ref)}?email=${encodeURIComponent(email)}`, undefined, null)) }; } catch (e) { return { error: say(e) }; } },
  };

  /* admin: the queue lives on the server, so every admin on any device sees the same applications */
  const slug = ref => ref.toLowerCase().replace(/[^a-z0-9]/g, '');
  const isSrvApp = ref => /^PA-[0-9A-F]{8}$/.test(String(ref));
  const fromServer = a => ({ identity: a.identity || null, phoneVerified: !!a.phoneVerified, face: a.face || null, srvFiles: a.files || [], bank: a.bank || null, challenge: a.challenge || null, ref: a.ref, role: a.role, business: a.business || '', name: a.name, email: a.email, phone: a.phone, ts: a.ts, status: a.status, server: true, docs: [], ...(a.details || {}), ...(a.note && a.status === 'info' ? { ask: a.note } : {}), ...(a.note && a.status === 'rejected' ? { reason: a.note } : {}) });
  const appsPull = async role => { if (role !== 'admin' || !on() || !tokenOf('admin')) return;
    try { const r = await req('GET', '/admin/partners/applications', undefined, 'admin'); const list = (r && r.list) || [];
      set(s => { const keep = s.applications.filter(a => !a.server); const known = Object.fromEntries(s.applications.filter(a => a.server).map(a => [a.ref, a])); return { ...s, applications: [...list.map(a => ({ ...(known[a.ref] || {}), ...fromServer(a) })), ...keep] }; }); } catch (e) { /* the next refresh tries again */ } };
  const sv = async (m, p, b) => { try { return await req(m, p, b, 'admin'); } catch (e) { return { error: say(e) }; } };
  A.acct.svc = { list: () => sv('GET', '/admin/accounts'), add: (service, label, fields, activate) => sv('POST', '/admin/accounts', { service, label, fields, activate }), set: (id, patch) => sv('POST', '/admin/accounts/' + id, patch), remove: id => sv('POST', '/admin/accounts/' + id + '/delete', {}), group: (g, on) => sv('POST', '/admin/service-groups/' + g, { on }), testMail: to => sv('POST', '/admin/mail/test', { to }), testSms: to => sv('POST', '/admin/sms/test', { to }) };
  try { if (typeof window !== 'undefined') setTimeout(() => { learnServers(); }, 4000); } catch (e) { /* no window */ }
  A.acct.viewFile = async (ref, key) => { try { return await req('GET', `/admin/partners/applications/${ref}/files/${key}`, undefined, 'admin'); } catch (e) { return { error: say(e) }; } };
  A.acct.pullApplications = appsPull; extraSync.push(appsPull);
  const decide = async (ref, decision, note, providerId, override) => { try { return await req('POST', `/admin/partners/applications/${ref}/decide`, { decision, note, ...(providerId ? { providerId } : {}), ...(override ? { override } : {}) }, 'admin'); } catch (e) { return { error: say(e) }; } };
  const adm = A.adm, oApprove = adm.approve, oReject = adm.reject, oInfo = adm.requestInfo;
  adm.approve = (ref, checks, override) => { if (!isSrvApp(ref)) return oApprove(ref, checks); return srvApprove(ref, checks, override); };
  const srvApprove = async (ref, checks, override) => { const a = S.applications.find(x => x.ref === ref); if (!a) return { error: 'Application not found.' };
    const pid = a.role === 'restaurant' ? 'r-' + slug(ref) : a.role === 'chef' ? 'ch-' + slug(ref) : a.role === 'caterer' ? 'ind:' + slug(ref) : '';
    const r = await decide(ref, 'approve', checks ? 'Checked: ' + checks.join(', ') : '', pid, override); if (r.error) return r; await appsPull('admin'); return { ok: true, server: true, mailed: r.mailed }; };
  adm.reject = (ref, reason) => (isSrvApp(ref) ? srvReject(ref, reason) : oReject(ref, reason));
  const srvReject = async (ref, reason) => { const r = await decide(ref, 'reject', reason); if (!r.error) await appsPull('admin'); return r; };
  adm.requestInfo = (ref, text) => (isSrvApp(ref) ? srvInfo(ref, text) : oInfo(ref, text));
  const srvInfo = async (ref, text) => { const r = await decide(ref, 'info', text); if (!r.error) await appsPull('admin'); return r; };
}
