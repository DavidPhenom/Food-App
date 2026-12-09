/* Phone push: asks the browser for permission, registers the service worker and gives the subscription to the FoodVerse server.
   It needs three things this single-file preview does not have: a site served over HTTPS with sw.js beside it, the live server,
   and an account that is signed in on that server. When any is missing it says which, instead of pretending. */
import { liveOn } from './live';
const get = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
export const pushSupport = () => {
  if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return { ok: true };
  if (typeof window === 'undefined') return { ok: false, why: 'No browser window.' };
  if (!window.isSecureContext) return { ok: false, why: 'Push needs the app to be served over HTTPS.' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return { ok: false, why: 'This browser cannot receive push messages. On iPhone, add FoodVerse to the Home Screen first.' };
  return { ok: true };
};
/* Inside the Android/iOS store app (Capacitor) the phone's own push service is used instead of the browser's. */
const native = () => { try { return window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor.Plugins.PushNotifications : null; } catch (e) { return null; } };
async function enableNative(P) {
  if (!liveOn()) return { ok: false, why: 'Connect to the live server first, signed in as this account.' };
  const base = get('fv.api').replace(/\/$/, ''), tok = get('fv.tok');
  try { const perm = await P.requestPermissions(); if (perm.receive !== 'granted') return { ok: false, why: 'Notifications are blocked. Allow them in the phone settings.' };
    const token = await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('The phone did not give a push address.')), 15000); P.addListener('registration', x => { clearTimeout(t); res(x.value); }); P.addListener('registrationError', e => { clearTimeout(t); rej(new Error(e && e.error || 'Registration failed.')); }); P.register(); });
    const r = await fetch(base + '/push/native', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ token, platform: /iphone|ipad/i.test(navigator.userAgent) ? 'ios' : 'android' }) });
    return r.ok ? { ok: true } : { ok: false, why: ((await r.json().catch(() => ({}))).error) || 'The server did not accept this phone.' };
  } catch (e) { return { ok: false, why: 'Could not turn push on here: ' + (e && e.message || 'unknown error') }; }
}
export async function enablePush() {
  const nat = native(); if (nat) return enableNative(nat);
  const sup = pushSupport(); if (!sup.ok) return sup;
  if (!liveOn()) return { ok: false, why: 'Connect to the live server first (Live server page), signed in as this account.' };
  const base = get('fv.api').replace(/\/$/, ''), tok = get('fv.tok');
  try {
    const perm = await Notification.requestPermission(); if (perm !== 'granted') return { ok: false, why: 'Notifications are blocked. Allow them in the browser or phone settings.' };
    const reg = await navigator.serviceWorker.register(get('fv.sw') || './sw.js'); await navigator.serviceWorker.ready;
    const { publicKey } = await (await fetch(base + '/push/key')).json();
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
    const r = await fetch(base + '/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!r.ok) return { ok: false, why: ((await r.json().catch(() => ({}))).error) || 'The server did not accept this device.' };
    return { ok: true };
  } catch (e) { return { ok: false, why: 'Could not turn push on here: ' + (e && e.message ? e.message : 'unknown error') }; }
}
export async function disablePush() {
  try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) { if (liveOn()) await fetch(get('fv.api').replace(/\/$/, '') + '/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + get('fv.tok') }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); } return { ok: true }; } catch (e) { return { ok: false, why: 'Could not turn push off.' }; }
}
