/* Optional link to the real FoodVerse server. When an admin has connected on the "Live server" page, urgent alerts and admin
   messages are also sent there, so they are kept (and emailed, if the server has an email provider) outside this browser.
   It is best effort and silent: if the server is off or the token has expired, the app carries on exactly as before. */
const get = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
export const liveOn = () => !!(get('fv.api') && get('fv.tok'));
export function mirror(path, body) {
  const base = get('fv.api'), tok = get('fv.tok'); if (!base || !tok || typeof fetch === 'undefined') return;
  try { fetch(base.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }).catch(() => {}); } catch (e) { /* offline */ }
}

/* Signs this person in on the live server (or creates their account there) and keeps the token for this browser tab.
   Used so a customer can receive phone push. Passwords go only to the server the person typed, never anywhere else. */
export async function connectAccount({ url, email, password, name, create }) {
  const base = String(url || '').trim().replace(/\/$/, ''); if (!/^https?:\/\//.test(base)) return { ok: false, why: 'Enter the server address, starting with https://' };
  try {
    const r = await fetch(base + (create ? '/auth/register' : '/auth/login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(create ? { name, email, password } : { email, password }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) return { ok: false, why: j.error || 'The server said no.' };
    try { sessionStorage.setItem('fv.api', base); sessionStorage.setItem('fv.tok', j.token); } catch (e) { return { ok: false, why: 'This browser will not keep the sign-in.' }; }
    return { ok: true, role: j.user && j.user.role };
  } catch (e) { return { ok: false, why: 'Could not reach the server. Check the address and that it is running.' }; }
}
export const disconnectAccount = () => { try { sessionStorage.removeItem('fv.api'); sessionStorage.removeItem('fv.tok'); } catch (e) { /* */ } };
