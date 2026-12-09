import React, { useSyncExternalStore } from 'react';
import { Ic } from './icons';

let cur = null, timer = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());
/* When an error follows a button press, take the person to the empty box that most likely caused it: the one whose label shares words with the message, else the first empty required box nearby. */
const WORDS = t => String(t || '').toLowerCase().match(/[a-z]{3,}/g) || [];
function pointToMissing(msg) {
  try {
    const btn = document.activeElement; if (!btn || btn === document.body) return; const box = btn.closest('.card,.av-modal,.sheet,.av-card,form,[role=dialog],.av-drawer,.av-stack,.col') || btn.parentElement; if (!box) return;
    const m = new Set(WORDS(msg)), all = [...box.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]),textarea,select')].filter(e => !e.disabled && e.offsetParent !== null && String(e.value || '').trim() === '' && !/optional/i.test((e.placeholder || '') + (e.getAttribute('aria-label') || '')));
    if (!all.length) return; const score = e => WORDS((e.getAttribute('aria-label') || '') + ' ' + (e.placeholder || '') + ' ' + ((e.labels && e.labels[0] && e.labels[0].innerText) || '')).filter(w => m.has(w)).length;
    const best = all.map(e => [score(e), e]).sort((a, b) => b[0] - a[0])[0][1]; best.scrollIntoView({ block: 'center', behavior: 'smooth' }); best.focus({ preventScroll: true }); best.classList.add('fv-missing'); setTimeout(() => best.classList.remove('fv-missing'), 3500);
  } catch (e) { /* pointing is a help only */ }
}
export const toast = (text, kind = 'ok') => { if (kind === 'error') setTimeout(() => pointToMissing(text), 0); cur = { text, kind, id: Math.random() }; emit(); clearTimeout(timer); timer = setTimeout(() => { cur = null; emit(); }, 2800); };
const sub = f => { subs.add(f); return () => subs.delete(f); };
export function ToastHost() {
  const t = useSyncExternalStore(sub, () => cur);
  if (!t) return null;
  return <div className="toast" role={t.kind === 'error' ? 'alert' : 'status'} key={t.id} style={t.kind === 'error' ? { background: 'var(--danger)', color: '#fff' } : undefined}><Ic n={t.kind === 'error' ? 'alert' : 'check'} s={18} />{t.text}</div>;
}
