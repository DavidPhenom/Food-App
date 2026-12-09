/* Where the live server is. Testers should not have to type it.
   Order: ?api=https://… in the link (remembered), then window.FV_CONFIG.api from config.js, otherwise nothing (preview mode). */
const okApi = c => /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(c) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c);
/* config.js may name several copies of the server, for example `api: 'https://a.onrender.com, https://b.onrender.com'`. They share one database; only one answers at a time. */
export function configuredApis() {
  try { const prod = !!(window.FV_CONFIG && window.FV_CONFIG.production === true); /* a production build ignores ?api= so a crafted link cannot send sign-ins to someone else's server */ const raw = (!prod && new URLSearchParams(window.location.search).get('api')) || (window.FV_CONFIG && window.FV_CONFIG.api) || ''; const list = (Array.isArray(raw) ? raw : String(raw).split(',')).map(x => String(x).trim().replace(/\/+$/, '')).filter(okApi); let extra = []; try { extra = JSON.parse(localStorage.getItem('fv.api.extra') || '[]').filter(x => typeof x === 'string').map(x => x.replace(/\/+$/, '')).filter(okApi); } catch (e) { /* none */ } return list.length ? [...new Set([...list, ...extra])] : []; } catch (e) { return []; }
}
export function configuredApi() {
  const all = configuredApis(); if (!all.length) return '';
  try { const w = sessionStorage.getItem('fv.api.live'); if (w && all.includes(w)) return w; } catch (e) { /* private window */ }
  return all[0];
}
/* addresses of extra server copies the super admin added on the Service accounts page; learned once, kept for next time */
export async function learnServers() { try { const base = configuredApi(); if (!base) return; const r = await fetch(base + '/public/servers'); if (!r.ok) return; const j = await r.json(); if (Array.isArray(j.servers)) localStorage.setItem('fv.api.extra', JSON.stringify(j.servers.slice(0, 10))); } catch (e) { /* offline: keep what we know */ } }
export function adoptApi(url) { try { sessionStorage.setItem('fv.api.live', url); sessionStorage.setItem('fv.api', url); } catch (e) { /* private window */ } }
export function seedApi() {
  const a = configuredApi(); if (!a) return '';
  try { if (!sessionStorage.getItem('fv.api')) sessionStorage.setItem('fv.api', a); } catch (e) { /* private window */ }
  try { if (!localStorage.getItem('fv.crewServer')) localStorage.setItem('fv.crewServer', a); } catch (e) { /* private window */ }
  return a;
}
/* A production build never shows demo shortcuts, sample verification or the "Live server" box. Set `production: true` in config.js. */
export function isProduction() { try { return !!(window.FV_CONFIG && window.FV_CONFIG.production === true); } catch (e) { return false; } }
/* A link from an email: ?reset=<token> or ?setup=<token>. Read once, then removed from the address bar. */
export function takeEmailToken() {
  try { const q = new URLSearchParams(window.location.search), reset = q.get('reset'), setup = q.get('setup'), t = setup || reset; if (!t || !/^[A-Za-z0-9_-]{20,80}$/.test(t)) return null;
    q.delete('reset'); q.delete('setup'); const rest = q.toString(); window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash); return { token: t, kind: setup ? 'setup' : 'reset' }; } catch (e) { return null; }
}
