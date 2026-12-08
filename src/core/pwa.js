/* Installable app: registers the service worker, tells the person when a new version is ready, remembers the "Add to home screen" prompt,
   and reports offline/online. Does nothing in the single-file preview or in tests (no service worker there). */
import { useEffect, useState, useSyncExternalStore } from 'react';

const st = { waiting: null, installEvent: null, standalone: false, online: typeof navigator === 'undefined' ? true : navigator.onLine, reg: null };
const subs = new Set(); let snap = { ...st };
const emit = () => { snap = { waiting: !!st.waiting, canInstall: !!st.installEvent, standalone: st.standalone, online: st.online, supported: supported() }; subs.forEach(f => f()); };
const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
const isStandalone = () => { try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) { return false; } };
export const isIOS = () => { try { return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream; } catch (e) { return false; } };

export function startPwa() {
  if (typeof window === 'undefined' || window.__pwaStarted) return; window.__pwaStarted = true;
  st.standalone = isStandalone();
  window.addEventListener('online', () => { st.online = true; emit(); });
  window.addEventListener('offline', () => { st.online = false; emit(); });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); st.installEvent = e; emit(); });
  window.addEventListener('appinstalled', () => { st.installEvent = null; st.standalone = true; emit(); });
  if (window.__FV_TEST__ || !supported()) { emit(); return; }
  navigator.serviceWorker.register('./sw.js').then(reg => {
    st.reg = reg;
    const watch = w => { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { st.waiting = w; emit(); } }); };
    if (reg.waiting && navigator.serviceWorker.controller) { st.waiting = reg.waiting; emit(); }
    reg.addEventListener('updatefound', () => watch(reg.installing));
    setInterval(() => { reg.update().catch(() => {}); }, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => { /* hosted without sw.js: the app still works */ });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  emit();
}
export const usePwa = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
export const applyUpdate = () => { if (st.waiting) st.waiting.postMessage('SKIP_WAITING'); };
export const promptInstall = async () => { const e = st.installEvent; if (!e) return { ok: false }; e.prompt(); const r = await e.userChoice.catch(() => ({})); st.installEvent = null; emit(); return { ok: r.outcome === 'accepted' }; };
emit();
