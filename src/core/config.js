/* Where the live server is. Testers should not have to type it.
   Order: ?api=https://… in the link (remembered), then window.FV_CONFIG.api from config.js, otherwise nothing (preview mode). */
export function configuredApi() {
  try {
    const q = new URLSearchParams(window.location.search).get('api');
    const c = (q || (window.FV_CONFIG && window.FV_CONFIG.api) || '').trim().replace(/\/+$/, '');
    return /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(c) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c) ? c : '';
  } catch (e) { return ''; }
}
export function seedApi() {
  const a = configuredApi(); if (!a) return '';
  try { if (!sessionStorage.getItem('fv.api')) sessionStorage.setItem('fv.api', a); } catch (e) { /* private window */ }
  try { if (!localStorage.getItem('fv.crewServer')) localStorage.setItem('fv.crewServer', a); } catch (e) { /* private window */ }
  return a;
}
